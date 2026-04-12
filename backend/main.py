import os
from dotenv import load_dotenv
load_dotenv(".env.local")  # primary secrets file
load_dotenv()              # fallback to .env if present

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
    """Approve or reject a single action. Rejected actions whitelist the event so the agent ignores it in future cycles."""
    db = get_db()
    doc = db.collection("plans").document(plan_id).get()
    if not doc.exists:
        raise HTTPException(status_code=404, detail="Plan not found")

    data = doc.to_dict()
    actions = data.get("proposed_actions", [])
    rejected_action = None
    for a in actions:
        if a["id"] == action_id:
            a["status"] = body.decision
            rejected_action = a
            break

    db.collection("plans").document(plan_id).update({"proposed_actions": actions})

    user_id = data.get("userId") or data.get("user_id", "demo_user")

    if body.decision == "approve" and rejected_action:
        tool = rejected_action.get("tool_called")
        params = rejected_action.get("tool_params") or {}

        if tool in ("accept_event", "decline_event") and params.get("organizer"):
            # Incoming invite — user approved (either confirming accept or overriding decline)
            # Always create the calendar event since user said yes
            from app.agents.remediation import _execute_tool
            from app.services import google_oauth
            creds = google_oauth.get_credentials(user_id) if user_id != "demo_user" else None
            result = await _execute_tool("accept_event", params, creds=creds)
            # Mark the invite doc as accepted
            invite_id = params.get("event_id")
            if invite_id:
                try:
                    db.collection("incoming_invites").document(invite_id).update({"status": "accepted"})
                except Exception:
                    pass
            db.collection("audit_trail").document().set({
                "userId": user_id,
                "timestamp": __import__("datetime").datetime.utcnow().isoformat(),
                "agent": "orchestrator",
                "action": "accepted_incoming_invite",
                "description": f'Created calendar event: "{params.get("title")}" at {params.get("start_time")} on {params.get("date")}',
                "reasoning": "User approved the invite — event added to calendar.",
                "confidence": 1.0,
                "status": "executed",
                "tool_called": "accept_event",
                "tool_params": params,
                "tool_result": result,
            })
            # Close out the invite plan so the toast doesn't reappear
            db.collection("plans").document(plan_id).update({"status": "applied"})
        elif tool == "accept_event":
            # Non-invite accept_event (regular cycle)
            from app.agents.remediation import _execute_tool
            from app.services import google_oauth
            creds = google_oauth.get_credentials(user_id) if user_id != "demo_user" else None
            result = await _execute_tool("accept_event", params, creds=creds)
            db.collection("audit_trail").document().set({
                "userId": user_id,
                "timestamp": __import__("datetime").datetime.utcnow().isoformat(),
                "agent": "orchestrator",
                "action": "accepted_incoming_invite",
                "description": f'Created calendar event: "{params.get("title")}" at {params.get("start_time")} on {params.get("date")}',
                "reasoning": "User approved the invite — event added to calendar.",
                "confidence": 1.0,
                "status": "executed",
                "tool_called": "accept_event",
                "tool_params": params,
                "tool_result": result,
            })

    # On reject: handle based on action type
    if body.decision == "reject" and rejected_action:
        tool = rejected_action.get("tool_called")
        params = rejected_action.get("tool_params") or {}
        event_id = params.get("event_id")

        if tool == "decline_event" and params.get("organizer"):
            # Incoming invite — user rejected the agent's decline proposal, meaning they want to accept it
            from app.agents.remediation import _execute_tool
            from app.services import google_oauth
            creds = google_oauth.get_credentials(user_id) if user_id != "demo_user" else None
            result = await _execute_tool("accept_event", params, creds=creds)
            if event_id:
                try:
                    db.collection("incoming_invites").document(event_id).update({"status": "accepted"})
                except Exception:
                    pass
            db.collection("audit_trail").document().set({
                "userId": user_id,
                "timestamp": __import__("datetime").datetime.utcnow().isoformat(),
                "agent": "orchestrator",
                "action": "accepted_incoming_invite",
                "description": f'User overrode agent — created calendar event: "{params.get("title")}" at {params.get("start_time")} on {params.get("date")}',
                "reasoning": "User rejected the agent's decline proposal — event added to calendar.",
                "confidence": 1.0,
                "status": "executed",
                "tool_called": "accept_event",
                "tool_params": params,
                "tool_result": result,
            })
            db.collection("plans").document(plan_id).update({"status": "applied"})
        elif event_id:
            # Regular calendar event from agent cycle — whitelist so drift skips it
            from google.cloud.firestore import ArrayUnion
            db.collection("whitelists").document(user_id).set(
                {"event_ids": ArrayUnion([event_id])},
                merge=True,
            )

    return {"status": body.decision, "action_id": action_id}


# ─── Incoming Invite (Demo wow moment) ───────────────────────────────────────

@app.post("/api/incoming-invite")
async def handle_incoming_invite(body: IncomingInviteRequest):
    """
    Aleks calls this during the demo to trigger an incoming invite.
    The agent automatically evaluates it against the manifest.
    """
    from datetime import datetime, date as _date
    db = get_db()

    # Resolve invite date — default to today if not provided
    if body.date:
        try:
            invite_date = _date.fromisoformat(body.date)
        except ValueError:
            invite_date = _date.today()
    else:
        invite_date = _date.today()

    is_weekend = invite_date.weekday() >= 5  # 5=Sat, 6=Sun
    day_label = invite_date.strftime("%A, %B %d").replace(" 0", " ")  # e.g. "Saturday, April 19"

    # Resolve end_time — default to 1 hour after start
    if body.end_time:
        end_time = body.end_time
    else:
        try:
            sh, sm = map(int, body.start_time.split(":"))
            end_time = f"{(sh + 1) % 24:02d}:{sm:02d}"
        except (ValueError, IndexError):
            end_time = body.start_time

    invite_data = {
        "userId": body.user_id,
        "title": body.title,
        "start_time": body.start_time,
        "end_time": end_time,
        "date": invite_date.isoformat(),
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
    schedule = manifest_data.get("parsed", {}).get("life", {}).get("schedule", {})

    # Pick weekday or weekend rules
    if is_weekend:
        weekend_cfg = schedule.get("weekend", {})
        # no_meetings=true means decline all weekend meetings outright
        if weekend_cfg.get("no_meetings", False):
            no_before = "23:59"  # effectively blocks everything
        else:
            no_before = weekend_cfg.get("no_meetings_before") or schedule.get("no_meetings_before", "12:00")
    else:
        weekday_cfg = schedule.get("weekday", {})
        no_before = weekday_cfg.get("no_meetings_before") or schedule.get("no_meetings_before", "10:00")

    try:
        invite_hour = int(body.start_time.split(":")[0])
        limit_hour = int(no_before.split(":")[0])
        violates = invite_hour < limit_hour
    except (ValueError, IndexError):
        violates = False

    # Fetch user's existing calendar events to find a genuinely free slot
    existing_slots: list[str] = []
    try:
        from app.agents.monitoring import collect as collect_state
        from app.schemas.models import Manifest
        manifest_obj = Manifest(**(manifest_data.get("parsed", {}) if manifest_data else {}))
        state = await collect_state(body.user_id, manifest=manifest_obj)
        existing_slots = [
            f"{ev.title} {ev.start_time}–{ev.end_time}"
            for ev in state.calendar_events
        ]
    except Exception:
        pass  # fall back to no calendar context

    from app.schemas.models import AuditEntry, Plan, ProposedAction, Violation
    from app.services.fcm import send_push

    auto_respond = schedule.get("auto_respond", False)

    calendar_context = (
        "Existing events on that day:\n" + "\n".join(f"  - {s}" for s in existing_slots)
        if existing_slots else "No existing events found."
    )

    if violates:
        # Ask Gemini to judge importance and draft a decline message in parallel context
        importance_verdict = await gemini.generate(
            f'A meeting invite has been received that violates the user\'s life manifest (no meetings before {no_before} on {"weekends" if is_weekend else "weekdays"}).\n'
            f'Meeting title: "{body.title}"\n'
            f'Organizer: "{body.organizer}"\n'
            f'Date: {day_label} ({"weekend" if is_weekend else "weekday"})\n'
            f'Start time: {body.start_time}\n\n'
            f'Is this meeting high-importance enough that the user should personally decide? '
            f'Examples of high-importance: job interviews, investor meetings, executive reviews, medical appointments, legal matters. '
            f'Reply with exactly one word: YES or NO.'
        )
        is_high_importance = importance_verdict.strip().upper().startswith("YES")

        # Always draft the proposed decline message
        decline_message = await gemini.generate(
            f'Write a polite one-sentence decline message for a meeting invite titled "{body.title}" at {body.start_time} on {day_label}.\n'
            f'Reason: life manifest requires no meetings before {no_before} on {"weekends" if is_weekend else "weekdays"}.\n'
            f'{calendar_context}\n'
            f'Suggest the earliest genuinely free slot after {no_before} that does not conflict with existing events. Be specific with the time.'
        )

        severity = "P1" if is_high_importance else "P2"
        violation = Violation(
            constraint="schedule.no_meetings_before",
            desired=f"after {no_before} ({'weekend' if is_weekend else 'weekday'})",
            actual=f"{body.start_time} — {body.title} on {day_label}",
            severity=severity,
            description=f'"{body.title}" at {body.start_time} on {day_label} from {body.organizer} violates no_meetings_before:{no_before}',
        )
        action = ProposedAction(
            violation_id=violation.id,
            tool_called="decline_event",
            description=f'Send decline: "{decline_message}"',
            confidence=0.97 if not is_high_importance else 0.70,
            impact="high",
            tool_params={
                "event_id": doc_ref.id,
                "title": body.title,
                "start_time": body.start_time,
                "date": invite_date.isoformat(),
                "organizer": body.organizer,
                "decline_message": decline_message,
            },
        )
        plan = Plan(
            user_id=body.user_id,
            violations=[violation],
            proposed_actions=[action],
        )

        if auto_respond and not is_high_importance:
            # Only path where we skip the modal — manifest explicitly opts in AND low importance
            doc_ref.update({"status": "declined", "decline_reason": decline_message})
            db.collection("audit_trail").document().set({
                "userId": body.user_id,
                "timestamp": datetime.utcnow().isoformat(),
                "agent": "orchestrator",
                "action": "declined_incoming_invite",
                "description": f'Auto-declined "{body.title}" at {body.start_time} on {day_label}',
                "reasoning": decline_message,
                "confidence": 0.97,
                "status": "executed",
                "tool_called": "decline_event",
                "tool_params": action.tool_params,
                "tool_result": {"declined": True, "message": decline_message},
            })
            send_push(
                body.user_id,
                title="Critical SLO Violation",
                body=f'"{body.title}" on {day_label} violates your manifest — auto-declined.',
                data={"type": "incoming_invite_declined", "invite_id": doc_ref.id},
            )
            return {"status": "declined", "reason": decline_message}

        # All other cases — show toast, user decides via IncomingInviteToast (not the modal)
        # Use a separate doc ID so this does NOT trigger the PlanApplyModal on the dashboard
        invite_plan_doc_id = f"{body.user_id}_invite_{doc_ref.id}"
        db.collection("plans").document(invite_plan_doc_id).set({
            "id": plan.id,
            "userId": plan.user_id,
            "status": "pending_approval",
            "violations": [v.model_dump() for v in plan.violations],
            "proposed_actions": [a.model_dump() for a in plan.proposed_actions],
            "created_at": plan.created_at,
            "invite_id": doc_ref.id,
        })
        doc_ref.update({"status": "pending_human_decision"})

        db.collection("audit_trail").document().set({
            "userId": body.user_id,
            "timestamp": datetime.utcnow().isoformat(),
            "agent": "orchestrator",
            "action": "escalated_incoming_invite",
            "description": f'"{body.title}" at {body.start_time} on {day_label} from {body.organizer} — {"high-importance, " if is_high_importance else ""}conflicts with manifest, awaiting your decision',
            "reasoning": f'Invite violates no_meetings_before:{no_before}. {"Flagged as high-importance by Gemini." if is_high_importance else "Proposed decline message drafted."} Human decision required.',
            "confidence": 0.70 if is_high_importance else 0.97,
            "status": "pending",
            "tool_called": "decline_event",
            "tool_params": action.tool_params,
            "tool_result": {},
        })
        push_title = "Critical SLO Violation"
        push_body = f'"{body.title}" on {day_label} at {body.start_time} violates your manifest — tap to decide.'
        send_push(body.user_id, title=push_title, body=push_body,
                  data={"type": "incoming_invite", "invite_id": doc_ref.id})

        return {"status": "pending_approval", "importance": "high" if is_high_importance else "low"}

    else:
        # Check for calendar conflicts against existing events on the same date
        def _to_minutes(t: str) -> int:
            h, m = map(int, t.split(":"))
            return h * 60 + m

        invite_start_min = _to_minutes(body.start_time)
        invite_end_min = _to_minutes(end_time)
        conflicts = []
        _cal_events = state.calendar_events if "state" in locals() else []
        for ev in _cal_events:
            if getattr(ev, 'day_of_week', None) != invite_date.strftime("%A").lower():
                continue
            try:
                ev_start = _to_minutes(ev.start_time)
                ev_end = _to_minutes(ev.end_time)
                if ev_start < invite_end_min and ev_end > invite_start_min:
                    conflicts.append(ev)
            except (ValueError, AttributeError):
                pass

        has_conflict = len(conflicts) > 0
        conflict_desc = ", ".join(f'"{c.title}" ({c.start_time}–{c.end_time})' for c in conflicts) if conflicts else ""

        # Invite complies with manifest — still show modal unless auto_respond is on
        action = ProposedAction(
            violation_id="",
            tool_called="accept_event",
            description=(
                f'⚠️ Schedule conflict with {conflict_desc} — accept "{body.title}" at {body.start_time} anyway?'
                if has_conflict else
                f'Accept "{body.title}" at {body.start_time} on {day_label} — complies with your manifest.'
            ),
            confidence=0.5 if has_conflict else 1.0,
            impact="high" if has_conflict else "low",
            tool_params={
                "title": body.title,
                "start_time": body.start_time,
                "end_time": end_time,
                "date": invite_date.isoformat(),
                "has_conflict": has_conflict,
                "conflict_with": conflict_desc,
            },
        )
        plan = Plan(
            user_id=body.user_id,
            violations=[],
            proposed_actions=[action],
        )

        if auto_respond:
            doc_ref.update({"status": "accepted"})
            send_push(body.user_id, title="Invite accepted",
                      body=f'"{body.title}" on {day_label} was auto-accepted — complies with your manifest.',
                      data={"type": "incoming_invite_accepted", "invite_id": doc_ref.id})
            return {"status": "accepted", "message": "Complies with manifest — auto-accepted"}

        # Default: show modal so user can confirm
        db.collection("plans").document(f"{body.user_id}_current").set({
            "id": plan.id,
            "userId": plan.user_id,
            "status": "pending_approval",
            "violations": [],
            "proposed_actions": [a.model_dump() for a in plan.proposed_actions],
            "created_at": plan.created_at,
        })
        doc_ref.update({"status": "pending_human_decision"})
        db.collection("audit_trail").document().set({
            "userId": body.user_id,
            "timestamp": datetime.utcnow().isoformat(),
            "agent": "orchestrator",
            "action": "received_incoming_invite",
            "description": f'"{body.title}" at {body.start_time} on {day_label} from {body.organizer} — complies with manifest, awaiting your confirmation',
            "reasoning": "Invite meets all manifest constraints. Presenting to user for final confirmation.",
            "confidence": 1.0,
            "status": "pending",
            "tool_called": "accept_event",
            "tool_params": action.tool_params,
            "tool_result": {},
        })
        send_push(body.user_id, title="New invite — looks good",
                  body=f'"{body.title}" on {day_label} complies with your manifest. Tap to confirm.',
                  data={"type": "incoming_invite", "invite_id": doc_ref.id})
        return {"status": "pending_approval", "message": "Complies with manifest — awaiting your confirmation"}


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
    if sent is True:
        return {"status": "sent", "user_id": user_id}
    elif sent is False:
        return {"status": "no_token", "user_id": user_id}
    else:
        return {"status": "send_failed", "error": sent, "user_id": user_id}


@app.post("/api/notify/register-token")
async def register_fcm_token(user_id: str, token: str):
    """Manually save an FCM token for a user (for testing)."""
    db = get_db()
    db.collection("fcm_tokens").document(user_id).set({
        "token": token,
        "userId": user_id,
        "updatedAt": __import__("datetime").datetime.utcnow().isoformat(),
    })
    return {"status": "saved", "user_id": user_id}


@app.get("/api/notify/check-token")
async def check_fcm_token(user_id: str):
    """Check whether an FCM token exists for a user (for debugging)."""
    db = get_db()
    doc = db.collection("fcm_tokens").document(user_id).get()
    if not doc.exists:
        return {"has_token": False, "user_id": user_id}
    data = doc.to_dict()
    token = data.get("token", "")
    return {"has_token": bool(token), "user_id": user_id, "token_prefix": token[:20] + "…" if token else ""}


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
