import os
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sse_starlette.sse import EventSourceResponse

from app.mock_apis import calendar, health, tasks
from app.agents import orchestrator
from app.schemas.models import (
    ManifestSaveRequest,
    ApplyPlanRequest,
    ActionDecisionRequest,
    IncomingInviteRequest,
)
from app.services.firebase import get_db
from app.services import gemini
from app.services import google_oauth

import yaml
import httpx
import json

app = FastAPI(title="declare { life } API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount mock API routers
app.include_router(calendar.router)
app.include_router(health.router)
app.include_router(tasks.router)


# ─── Health ──────────────────────────────────────────────────────────────────

@app.get("/health")
def health_check():
    return {"status": "ok", "service": "declare-life-api"}


# ─── Manifest ────────────────────────────────────────────────────────────────

@app.post("/api/manifest")
async def save_manifest(body: ManifestSaveRequest):
    """Save user manifest to Firestore."""
    try:
        parsed = yaml.safe_load(body.manifest_yaml)
    except yaml.YAMLError as e:
        raise HTTPException(status_code=400, detail=f"Invalid YAML: {e}")

    db = get_db()
    db.collection("manifests").document(body.user_id).set({
        "yaml": body.manifest_yaml,
        "parsed": parsed,
        "updated_at": __import__("datetime").datetime.utcnow().isoformat(),
    })
    return {"status": "saved"}


@app.get("/api/manifest")
def get_manifest(user_id: str = "demo_user"):
    db = get_db()
    doc = db.collection("manifests").document(user_id).get()
    if not doc.exists:
        return {"manifest_yaml": None}
    return {"manifest_yaml": doc.to_dict().get("yaml")}


# ─── Agent Cycle (SSE) ────────────────────────────────────────────────────────

@app.get("/api/run-cycle")
async def run_cycle(user_id: str = "demo_user"):
    """Trigger monitoring → drift detection → plan cycle. Streams SSE events."""
    async def event_generator():
        async for event in orchestrator.run_cycle(user_id):
            yield event

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# ─── Plan Apply ───────────────────────────────────────────────────────────────

@app.post("/api/apply-plan/{plan_id}")
async def apply_plan(plan_id: str, body: ApplyPlanRequest):
    """Apply all actions in an approved plan."""
    entries = await orchestrator.apply_plan(plan_id, body.user_id)
    return {"status": "applied", "actions_executed": len(entries)}


@app.post("/api/apply-plan/{plan_id}/action/{action_id}")
async def decide_action(plan_id: str, action_id: str, body: ActionDecisionRequest):
    """Approve or reject a single action."""
    db = get_db()
    doc = db.collection("plans").document(plan_id).get()
    if not doc.exists:
        raise HTTPException(status_code=404, detail="Plan not found")

    data = doc.to_dict()
    actions = data.get("proposed_actions", [])
    for a in actions:
        if a["id"] == action_id:
            a["status"] = body.decision
            break

    db.collection("plans").document(plan_id).update({"proposed_actions": actions})
    return {"status": body.decision, "action_id": action_id}


# ─── Incoming Invite (Demo wow moment) ───────────────────────────────────────

@app.post("/api/incoming-invite")
async def handle_incoming_invite(body: IncomingInviteRequest):
    """
    Aleks calls this during the demo to trigger an incoming invite.
    The agent automatically evaluates it against the manifest.
    """
    from datetime import datetime
    db = get_db()

    invite_data = {
        "userId": body.user_id,
        "title": body.title,
        "start_time": body.start_time,
        "organizer": body.organizer,
        "received_at": datetime.utcnow().isoformat(),
        "status": "pending",
    }

    # Write to Firestore → triggers onSnapshot on frontend
    doc_ref = db.collection("incoming_invites").document()
    doc_ref.set(invite_data)

    # Agent evaluates: does it violate the manifest?
    doc = db.collection("manifests").document(body.user_id).get()
    manifest_data = doc.to_dict() if doc.exists else {}
    no_before = manifest_data.get("parsed", {}).get("life", {}).get("schedule", {}).get("no_meetings_before", "10:00")

    try:
        invite_hour = int(body.start_time.split(":")[0])
        limit_hour = int(no_before.split(":")[0])
        violates = invite_hour < limit_hour
    except (ValueError, IndexError):
        violates = False

    if violates:
        reasoning = await gemini.generate(
            f'Write a polite one-sentence decline message for a meeting at {body.start_time}. '
            f'Reason: life manifest requires no meetings before {no_before}. '
            f'Suggest the earliest slot: {no_before} same day.'
        )
        doc_ref.update({"status": "declined", "decline_reason": reasoning})

        from app.schemas.models import AuditEntry
        entry = AuditEntry(
            user_id=body.user_id,
            agent="orchestrator",
            action="declined_incoming_invite",
            description=f'Auto-declined "{body.title}" at {body.start_time} — violates no_meetings_before:{no_before}',
            reasoning=reasoning,
            confidence=0.97,
            status="executed",
            tool_called="decline_event",
            tool_params={"title": body.title, "start_time": body.start_time},
            tool_result={"declined": True, "message": reasoning},
        )
        db.collection("audit_trail").document(entry.id).set({
            "userId": body.user_id,
            "timestamp": entry.timestamp,
            "agent": entry.agent,
            "action": entry.action,
            "description": entry.description,
            "reasoning": entry.reasoning,
            "confidence": entry.confidence,
            "status": entry.status,
            "tool_called": entry.tool_called,
            "tool_params": entry.tool_params,
            "tool_result": entry.tool_result,
        })

        return {"status": "declined", "reason": reasoning}

    return {"status": "accepted", "message": "Invite complies with manifest"}


# ─── Morning Briefing (ElevenLabs) ───────────────────────────────────────────

@app.get("/api/morning-briefing")
async def morning_briefing(user_id: str = "demo_user"):
    """Generate a voice morning briefing via Gemini + ElevenLabs."""
    db = get_db()

    # Get current state summary
    from app.agents import monitoring
    from app.agents import drift
    from app.schemas.models import Manifest

    doc = db.collection("manifests").document(user_id).get()
    manifest = Manifest(**(doc.to_dict().get("parsed", {}) if doc.exists else {}))
    state = await monitoring.collect(user_id)
    violations = drift.detect(manifest, state)

    slo_count = 5
    met_count = slo_count - len(violations)

    briefing_text = await gemini.generate(
        f"""Write a 30-second morning briefing for a life infrastructure system.
        Stats: {met_count} of {slo_count} SLOs met.
        Sleep: {state.avg_sleep_hours}h average (target: {manifest.life.sleep.minimum_hours}h).
        Gym sessions this week: {state.gym_sessions_this_week} (target: {manifest.life.fitness.gym_sessions_per_week}).
        Violations: {len(violations)} detected.

        Start with "Good morning." Be concise, professional, and use infrastructure metaphors.
        """
    )

    audio_url = None
    elevenlabs_key = os.getenv("ELEVENLABS_API_KEY")
    if elevenlabs_key:
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                "https://api.elevenlabs.io/v1/text-to-speech/21m00Tcm4TlvDq8ikWAM",
                headers={
                    "xi-api-key": elevenlabs_key,
                    "Content-Type": "application/json",
                },
                json={
                    "text": briefing_text,
                    "model_id": "eleven_turbo_v2_5",
                    "voice_settings": {"stability": 0.5, "similarity_boost": 0.75},
                },
            )
            if resp.status_code == 200:
                # In production, upload audio to Firebase Storage and return URL
                # For demo, return base64 or serve directly
                audio_url = None  # TODO: Aleks wires Firebase Storage

    return {"text": briefing_text, "audio_url": audio_url}


# ─── Google OAuth ─────────────────────────────────────────────────────────────

@app.get("/api/auth/google/start")
def google_auth_start(user_id: str = "user_1"):
    """Redirect to Google OAuth consent screen. Visit in browser to authorize."""
    from fastapi.responses import RedirectResponse
    url = google_oauth.get_auth_url(user_id)
    return RedirectResponse(url)


@app.get("/api/auth/google/callback")
def google_auth_callback(code: str, state: str = "user_1"):
    """Google redirects here after consent. Exchanges code and stores tokens."""
    from fastapi.responses import HTMLResponse
    try:
        google_oauth.exchange_code(code, user_id=state)
        return HTMLResponse(
            f"<h2>Connected!</h2><p>Google Calendar authorized for <b>{state}</b>. "
            "You can close this tab and return to the app.</p>"
        )
    except Exception as e:
        return HTMLResponse(f"<h2>Error</h2><p>{e}</p>", status_code=500)


@app.get("/api/auth/status/{user_id}")
def auth_status(user_id: str):
    """Check if a user has valid Google OAuth tokens."""
    connected = google_oauth.has_valid_tokens(user_id)
    return {"user_id": user_id, "google_connected": connected}


# ─── Seed Reset Endpoint ──────────────────────────────────────────────────────

@app.post("/api/seed-reset")
def seed_reset():
    """Aleks calls this to reset demo data between rehearsals."""
    from app.seed_demo_data import seed_all
    seed_all()
    return {"status": "seeded"}
