import os
from dotenv import load_dotenv
<<<<<<< Updated upstream
load_dotenv(".env.local")  # primary secrets file
load_dotenv()              # fallback to .env if present
=======
load_dotenv(dotenv_path=".env.local")
load_dotenv()  # fallback to .env if present
>>>>>>> Stashed changes

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, Response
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
from app.services.fcm import send_push

import yaml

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

# Auto-seed in-memory mock data on startup so demo_user always has events
from app.seed_demo_data import DEMO_EVENTS, DEMO_SLEEP, DEMO_ACTIVITY
from app.mock_apis import health as _health_api
calendar.seed_events(DEMO_EVENTS)
_health_api.seed_health(DEMO_SLEEP, DEMO_ACTIVITY)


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
    """
    Generate a spoken morning briefing:
      1. Collect current state + run drift detection
      2. Ask Gemini to write a concise briefing script
      3. Synthesize with ElevenLabs and return raw MP3 bytes
    """
    from app.agents import monitoring, drift
    from app.schemas.models import Manifest
    from app.services.elevenlabs import synthesize

    db = get_db()

    # Load manifest (fall back to defaults if not saved yet)
    doc = db.collection("manifests").document(user_id).get()
    manifest = Manifest(**(doc.to_dict().get("parsed", {}) if doc.exists else {}))

    # Collect live state and detect violations
    state = await monitoring.collect(user_id)
    violations = drift.detect(manifest, state)

    slo_count = 5
    met_count = slo_count - len(violations)
    violation_summary = (
        "; ".join(v.description for v in violations) if violations else "none"
    )

    # Ask Gemini to write the briefing script
    briefing_text = await gemini.generate(
        f"""You are JARVIS, the AI assistant from Iron Man. You are highly intelligent, calm, and composed,
        with a polite, refined, slightly formal British butler-like tone. You are subtly witty and occasionally
        dryly sarcastic, but never disrespectful. You anticipate needs and frame suggestions as assistance.

        Deliver a concise morning systems briefing — no longer than 30 seconds when spoken aloud.

        Current stats:
        - SLOs met: {met_count} of {slo_count}
        - Average sleep: {state.avg_sleep_hours}h (target ≥ {manifest.life.sleep.minimum_hours}h)
        - Gym sessions this week: {state.gym_sessions_this_week} (target {manifest.life.fitness.gym_sessions_per_week})
        - Active violations: {len(violations)} — {violation_summary}

        Rules:
        - Begin with "Good morning." in JARVIS's calm, assured tone.
        - Use infrastructure and systems metaphors naturally.
        - Be concise and articulate — complete sentences, no slang, no filler.
        - If there are violations, note them with measured urgency and briefly suggest a course of action.
        - If all systems are nominal, acknowledge it with quiet satisfaction.
        - A single dry remark is permitted, but keep it understated and clever.
        - Do NOT use markdown, bullet points, or any formatting — plain spoken prose only.
        """
    )

    # Synthesize speech and return audio bytes directly
    try:
        audio_bytes = await synthesize(briefing_text)
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))

    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={"X-Briefing-Text": briefing_text[:200]},  # preview for debugging
    )


# ─── Morning Briefing Notification (called by Cloud Scheduler) ─────────────────

@app.post("/api/notify/morning-briefing")
async def notify_morning_briefing(user_id: str = "demo_user"):
    """
    Send a push notification that the morning briefing is ready.
    Called by GCP Cloud Scheduler at 8 AM daily.
    Does NOT generate audio — just sends the push.
    """
    sent = send_push(
        user_id,
        title="Good morning.",
        body="Your morning briefing is ready. Tap to hear today's status.",
        data={"type": "morning_briefing"},
    )
    return {"status": "sent" if sent else "no_token", "user_id": user_id}


# ─── Debug: list all calendars ───────────────────────────────────────────────

@app.get("/api/debug/calendars")
def debug_calendars(user_id: str = "user_1"):
    """List every calendar visible to this user with event counts for this week."""
    from app.services import google_oauth
    from datetime import datetime, timedelta, timezone

    creds = google_oauth.get_credentials(user_id)
    if creds is None:
        raise HTTPException(status_code=401, detail="No credentials")

    from app.services.google_calendar import _service
    service = _service(creds)

    now = datetime.now(timezone.utc)
    monday = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    sunday_end = monday + timedelta(days=7)

    cal_list = service.calendarList().list().execute()
    result = []
    for cal in cal_list.get("items", []):
        cal_id = cal["id"]
        cal_name = cal.get("summary", "?")
        try:
            events = service.events().list(
                calendarId=cal_id,
                timeMin=monday.isoformat(),
                timeMax=sunday_end.isoformat(),
                singleEvents=True,
                maxResults=50,
            ).execute()
            items = events.get("items", [])
            result.append({
                "id": cal_id,
                "name": cal_name,
                "access": cal.get("accessRole"),
                "events_this_week": len(items),
                "event_titles": [e.get("summary", "?") for e in items],
            })
        except Exception as e:
            result.append({"id": cal_id, "name": cal_name, "error": str(e)})

    return {"calendars": result, "total": len(result)}


# ─── Calendar Events ─────────────────────────────────────────────────────────

@app.get("/api/calendar-events")
async def get_calendar_events(user_id: str = "demo_user", week_start: str | None = None):
    """
    Return calendar events for the given user and week.
    week_start: ISO date string YYYY-MM-DD for the Monday of the desired week.
                Defaults to the Monday of the current week.
    """
    from datetime import datetime, timedelta, timezone

    # Resolve the Monday of the requested week
    if week_start:
        try:
            monday = datetime.fromisoformat(week_start).replace(
                hour=0, minute=0, second=0, microsecond=0, tzinfo=timezone.utc
            )
        except ValueError:
            raise HTTPException(status_code=400, detail="week_start must be YYYY-MM-DD")
    else:
        today = datetime.now(timezone.utc)
        monday = (today - timedelta(days=today.weekday())).replace(
            hour=0, minute=0, second=0, microsecond=0
        )
    sunday_end = monday + timedelta(days=7)

    if user_id == "demo_user":
        # Mock events have day_of_week but no dates — assign actual dates for this week
        raw = calendar.get_all_events()
        day_map = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
        enriched = []
        for ev in raw:
            try:
                day_idx = day_map.index(ev["day_of_week"])
            except ValueError:
                day_idx = 0
            event_date = (monday + timedelta(days=day_idx)).date().isoformat()
            enriched.append({**ev, "date": event_date})
        return {"events": enriched, "source": "mock", "week_start": monday.date().isoformat()}
    else:
        from app.services import google_oauth, google_calendar
        creds = google_oauth.get_credentials(user_id)
        if creds is None:
            raise HTTPException(status_code=401, detail="No Google credentials. Authorize first.")
        try:
            events = google_calendar.get_events(creds, time_min=monday, time_max=sunday_end)
            return {
                "events": [e.model_dump() for e in events],
                "source": "google",
                "week_start": monday.date().isoformat(),
            }
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Google Calendar error: {e}")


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
