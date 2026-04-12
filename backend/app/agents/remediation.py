"""
RemediationAgent — given violations, generates a Plan using Gemini tool-calling.
Does NOT execute actions — that happens in apply().
"""
import json
import re
from datetime import date, timedelta
from app.schemas.models import Violation, Plan, ProposedAction, AuditEntry
from app.services import gemini
from app.services.firebase import get_db
from app.mock_apis import calendar, tasks

_DAY_NAMES = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


def _resolve_date(raw: str) -> str:
    """
    Normalize a date value from Gemini (which may send "Monday", "next tuesday",
    "2026-04-14", etc.) to a YYYY-MM-DD string for the Google Calendar API.
    Falls back to tomorrow if the value can't be parsed.
    """
    if not raw:
        return str(date.today() + timedelta(days=1))

    # Already a YYYY-MM-DD string
    if re.match(r"^\d{4}-\d{2}-\d{2}$", raw.strip()):
        return raw.strip()

    # Day name like "Monday", "tuesday", "next Wednesday"
    lower = raw.lower().strip()
    for i, day in enumerate(_DAY_NAMES):
        if day in lower:
            today = date.today()
            days_ahead = (i - today.weekday()) % 7
            if days_ahead == 0:
                days_ahead = 7  # always pick the *next* occurrence, not today
            return str(today + timedelta(days=days_ahead))

    # Fallback: tomorrow
    return str(date.today() + timedelta(days=1))


# ─── Tool definitions for Gemini ─────────────────────────────────────────────

TOOL_DEFINITIONS = [
    {
        "name": "reschedule_event",
        "description": "Reschedule a calendar event to a new time that complies with the manifest",
        "parameters": {
            "type": "object",
            "properties": {
                "event_id": {"type": "string"},
                "new_start_time": {"type": "string", "description": "HH:MM format"},
                "new_end_time": {"type": "string"},
                "reason": {"type": "string"},
            },
            "required": ["event_id", "new_start_time", "new_end_time", "reason"],
        },
    },
    {
        "name": "decline_event",
        "description": "Decline or cancel a calendar event that violates the manifest",
        "parameters": {
            "type": "object",
            "properties": {
                "event_id": {"type": "string"},
                "reason": {"type": "string"},
                "suggest_alternative": {"type": "string"},
            },
            "required": ["event_id", "reason"],
        },
    },
    {
        "name": "create_calendar_block",
        "description": "Create a new calendar block (gym, deep work, etc.)",
        "parameters": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "start_time": {"type": "string"},
                "end_time": {"type": "string"},
                "date": {"type": "string"},
                "block_type": {"type": "string", "enum": ["gym", "deep_work", "focus", "sleep"]},
            },
            "required": ["title", "start_time", "end_time", "date", "block_type"],
        },
    },
    {
        "name": "create_task",
        "description": "Create a reminder or follow-up task",
        "parameters": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "due_date": {"type": "string"},
                "priority": {"type": "string", "enum": ["high", "medium", "low"]},
            },
            "required": ["title", "due_date", "priority"],
        },
    },
]


async def plan(violations: list[Violation], user_id: str) -> Plan:
    """Ask Gemini to propose remediation actions for each violation."""
    violations_text = "\n".join(
        f"- [{v.severity}] {v.description} (constraint: {v.constraint})"
        for v in violations
    )

    prompt = f"""You are a life infrastructure remediation agent.
The user has declared a desired state in their life manifest, and the following violations have been detected:

{violations_text}

For each violation, propose the most appropriate remediation action using the available tools.
Be specific about times and parameters. For early meetings, reschedule them to 10:30am or later.
For missing gym sessions, create blocks on tuesday, thursday, and saturday at 6:00am.
For missing deep work, create 2-hour blocks starting at 10:00am on weekdays.
Return your reasoning with each action."""

    response = await gemini.generate_with_tools(prompt, TOOL_DEFINITIONS)

    proposed_actions: list[ProposedAction] = []

    for candidate in response.candidates or []:
        for part in candidate.content.parts or []:
            if part.function_call:
                fc = part.function_call
                # Map violation to action (simple matching by constraint keyword)
                matching_violation = _match_violation(fc.name, violations)
                action = ProposedAction(
                    violation_id=matching_violation.id if matching_violation else "",
                    tool_called=fc.name,
                    description=_describe_action(fc.name, dict(fc.args or {})),
                    confidence=0.85,
                    impact="high" if fc.name in ("decline_event", "reschedule_event") else "low",
                    tool_params=dict(fc.args or {}),
                )
                proposed_actions.append(action)

    # Fallback: if Gemini didn't return tool calls, generate defaults
    if not proposed_actions:
        proposed_actions = _default_actions(violations)

    return Plan(
        user_id=user_id,
        violations=violations,
        proposed_actions=proposed_actions,
    )


async def apply(plan_obj: Plan, user_id: str) -> list[AuditEntry]:
    """Execute approved plan actions and log to Firestore audit trail."""
    db = get_db()
    audit_entries: list[AuditEntry] = []

    # Resolve Google credentials once for real users
    real_creds = None
    if user_id != "demo_user":
        from app.services import google_oauth
        real_creds = google_oauth.get_credentials(user_id)

    for action in plan_obj.proposed_actions:
        result = await _execute_tool(action.tool_called, action.tool_params, creds=real_creds)

        # Generate Gemini reasoning for this specific action
        reasoning = await gemini.generate(
            f"Explain in one sentence why you {action.description} to fix the life manifest violation."
        )

        entry = AuditEntry(
            user_id=user_id,
            agent="remediation",
            action=action.tool_called,
            description=action.description,
            reasoning=reasoning,
            confidence=action.confidence,
            status="executed",
            tool_called=action.tool_called,
            tool_params=action.tool_params,
            tool_result=result,
        )

        db.collection("audit_trail").document(entry.id).set({
            "userId": user_id,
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

        audit_entries.append(entry)

    return audit_entries


async def _execute_tool(tool_name: str, params: dict, creds=None) -> dict:
    """
    Execute a single tool action.
    creds=None → mock APIs (demo_user)
    creds=Credentials → real Google Calendar API (user_1)
    """
    if tool_name == "reschedule_event":
        event_id = params.get("event_id", "")
        if creds:
            from app.services import google_calendar
            # Try to find event by ID first, fall back to title search
            if not event_id or event_id == "unknown":
                title = params.get("event_title", "")
                event_id = google_calendar.find_event_by_title(creds, title) or event_id
            return google_calendar.patch_event(
                creds,
                event_id,
                new_start_time=params.get("new_start_time", "10:30"),
                day_of_week=params.get("day_of_week", "monday"),
            )
        else:
            events = calendar.get_all_events()
            match = next((e for e in events if e["id"] == event_id), None)
            if match:
                match["start_time"] = params.get("new_start_time", "10:30")
                match["end_time"] = params.get("new_end_time", "11:30")
            return {"status": "rescheduled", "event_id": event_id}

    elif tool_name == "decline_event":
        event_id = params.get("event_id", "")
        if creds:
            from app.services import google_calendar
            if not event_id or event_id == "unknown":
                title = params.get("event_title", "")
                event_id = google_calendar.find_event_by_title(creds, title) or event_id
            return google_calendar.delete_event(creds, event_id)
        else:
            calendar.delete_event(event_id)
            return {"status": "declined", "event_id": event_id}

    elif tool_name == "create_calendar_block":
        if creds:
            from app.services import google_calendar
            from datetime import date, timedelta
            raw_date = params.get("date", "")
            resolved_date = _resolve_date(raw_date)
            return google_calendar.create_event(
                creds,
                title=params.get("title", "Block"),
                start_time=params.get("start_time", "10:00"),
                end_time=params.get("end_time", "12:00"),
                date=resolved_date,
            )
        else:
            from app.mock_apis.tasks import FocusBlockCreate
            result = tasks.create_focus_block(FocusBlockCreate(
                title=params.get("title", "Block"),
                start_time=params.get("start_time", "10:00"),
                end_time=params.get("end_time", "12:00"),
                date=params.get("date", "2026-04-12"),
            ))
            return result

    elif tool_name == "accept_event":
        title = params.get("title", "Meeting")
        start_time = params.get("start_time", "10:00")
        end_time = params.get("end_time") or f"{int(start_time.split(':')[0]) + 1:02d}:{start_time.split(':')[1]}"
        date = params.get("date", str(__import__("datetime").date.today()))
        if creds:
            from app.services import google_calendar
            return google_calendar.create_event(creds, title=title, start_time=start_time, end_time=end_time, date=date)
        else:
            from app.mock_apis import calendar as _cal
            import uuid
            event = {"id": str(uuid.uuid4()), "title": title, "start_time": start_time, "end_time": end_time, "date": date, "day_of_week": "monday", "is_own": True}
            _cal._events.append(event)
            return {"status": "created", "event_id": event["id"]}

    elif tool_name == "create_task":
        from app.mock_apis.tasks import TaskCreate
        result = tasks.create_task(TaskCreate(
            title=params.get("title", "Task"),
            due_date=params.get("due_date", "2026-04-12"),
            priority=params.get("priority", "medium"),
        ))
        return result

    return {"status": "unknown_tool"}


def _match_violation(tool_name: str, violations: list[Violation]) -> Violation | None:
    mapping = {
        "reschedule_event": "schedule.no_meetings_before",
        "decline_event": "schedule.no_meetings_before",
        "create_calendar_block": "fitness.gym_sessions_per_week",
        "create_task": "sleep.minimum_hours",
    }
    target = mapping.get(tool_name)
    return next((v for v in violations if v.constraint == target), None)


def _describe_action(tool_name: str, params: dict) -> str:
    if tool_name == "reschedule_event":
        return f"Reschedule event to {params.get('new_start_time', '10:30')}"
    if tool_name == "decline_event":
        return f"Decline event: {params.get('reason', 'violates manifest')}"
    if tool_name == "create_calendar_block":
        return f"Create {params.get('block_type', 'block')}: {params.get('title')} at {params.get('start_time')}"
    if tool_name == "create_task":
        return f"Create task: {params.get('title')}"
    return tool_name


def _default_actions(violations: list[Violation]) -> list[ProposedAction]:
    """Hardcoded fallback plan when Gemini doesn't return tool calls."""
    actions = []
    events = calendar.get_all_events()
    early = [e for e in events if int(e.get("start_time", "12:00").split(":")[0]) < 10]

    for v in violations:
        if v.constraint == "schedule.no_meetings_before" and early:
            ev = early[0]
            actions.append(ProposedAction(
                violation_id=v.id,
                tool_called="reschedule_event",
                description=f'Reschedule "{ev["title"]}" from {ev["start_time"]} → 10:30',
                confidence=0.92,
                impact="high",
                tool_params={"event_id": ev["id"], "new_start_time": "10:30", "new_end_time": "11:30", "reason": "Violates no_meetings_before:10:00"},
            ))
        elif v.constraint == "fitness.gym_sessions_per_week":
            for day, date in [("tuesday", "2026-04-14"), ("thursday", "2026-04-16"), ("saturday", "2026-04-18")]:
                actions.append(ProposedAction(
                    violation_id=v.id,
                    tool_called="create_calendar_block",
                    description=f"Book gym session on {day} at 6:00am",
                    confidence=0.88,
                    impact="low",
                    tool_params={"title": "Gym", "start_time": "06:00", "end_time": "07:00", "date": date, "block_type": "gym"},
                ))
        elif v.constraint == "schedule.deep_work_hours":
            for day, date in [("monday", "2026-04-13"), ("tuesday", "2026-04-14"), ("wednesday", "2026-04-15")]:
                actions.append(ProposedAction(
                    violation_id=v.id,
                    tool_called="create_calendar_block",
                    description=f"Block 2h deep work on {day} morning",
                    confidence=0.90,
                    impact="low",
                    tool_params={"title": "Deep Work", "start_time": "10:00", "end_time": "12:00", "date": date, "block_type": "deep_work"},
                ))
        elif v.constraint == "sleep.minimum_hours":
            actions.append(ProposedAction(
                violation_id=v.id,
                tool_called="create_task",
                description="Set sleep reminder for 22:30 to hit 7h target",
                confidence=0.75,
                impact="low",
                tool_params={"title": "Sleep by 22:30 tonight", "due_date": "2026-04-11", "priority": "high"},
            ))

    return actions
