"""
seed_demo_data.py — Aleks runs this before every rehearsal and the real demo.
Resets all mock data to the "perfect violation" scenario described in idea.md.

Usage:
    python -m app.seed_demo_data          # seeds in-memory stores + Firestore
    POST /api/seed-reset                  # same, via HTTP
"""
import uuid
from datetime import datetime, timezone
from dotenv import load_dotenv
load_dotenv()
from app.mock_apis import calendar, health, tasks

DEMO_EVENTS = [
    # VIOLATION: early meetings
    {
        "id": str(uuid.uuid4()),
        "title": "CS Study Group",
        "start_time": "08:30",
        "end_time": "09:30",
        "day_of_week": "tuesday",
        "is_own": True,
    },
    {
        "id": str(uuid.uuid4()),
        "title": "Professor Office Hours",
        "start_time": "08:00",
        "end_time": "09:00",
        "day_of_week": "wednesday",
        "is_own": True,
    },
    # Thursday overloaded — 5 meetings
    {
        "id": str(uuid.uuid4()),
        "title": "Team Standup",
        "start_time": "10:00",
        "end_time": "10:30",
        "day_of_week": "thursday",
        "is_own": True,
    },
    {
        "id": str(uuid.uuid4()),
        "title": "Design Review",
        "start_time": "11:00",
        "end_time": "12:00",
        "day_of_week": "thursday",
        "is_own": True,
    },
    {
        "id": str(uuid.uuid4()),
        "title": "Sprint Planning",
        "start_time": "13:00",
        "end_time": "14:00",
        "day_of_week": "thursday",
        "is_own": True,
    },
    {
        "id": str(uuid.uuid4()),
        "title": "1:1 with Advisor",
        "start_time": "14:30",
        "end_time": "15:30",
        "day_of_week": "thursday",
        "is_own": True,
    },
    {
        "id": str(uuid.uuid4()),
        "title": "Club Meeting",
        "start_time": "16:00",
        "end_time": "17:00",
        "day_of_week": "thursday",
        "is_own": True,
    },
]

DEMO_SLEEP = [
    {"date": "2026-04-05", "hours": 7.2},
    {"date": "2026-04-06", "hours": 6.8},
    {"date": "2026-04-07", "hours": 7.0},
    {"date": "2026-04-08", "hours": 5.8},  # VIOLATION zone starts
    {"date": "2026-04-09", "hours": 6.1},
    {"date": "2026-04-10", "hours": 5.5},
    {"date": "2026-04-11", "hours": 5.8},
]

DEMO_ACTIVITY = [
    {"date": "2026-04-05", "steps": 8200, "gym": False},
    {"date": "2026-04-06", "steps": 12000, "gym": True},   # 1 gym session
    {"date": "2026-04-07", "steps": 5000, "gym": False},
    {"date": "2026-04-08", "steps": 4500, "gym": False},
    {"date": "2026-04-09", "steps": 7800, "gym": False},
    {"date": "2026-04-10", "steps": 6200, "gym": False},
    {"date": "2026-04-11", "steps": 3100, "gym": False},
]


DEMO_MANIFEST_YAML = """\
life:
  sleep:
    minimum_hours: 7.0
    bedtime: "23:00"
  schedule:
    no_meetings_before: "10:00"
    max_meetings_per_day: 4
    deep_work_hours: 2.0
    deep_work_preference: morning
  fitness:
    gym_sessions_per_week: 3
    preferred_days: [tuesday, thursday, saturday]
  focus:
    notification_blackout: true
    pomodoro_blocks: true
"""

DEMO_MANIFEST_PARSED = {
    "life": {
        "sleep": {"minimum_hours": 7.0, "bedtime": "23:00"},
        "schedule": {
            "no_meetings_before": "10:00",
            "max_meetings_per_day": 4,
            "deep_work_hours": 2.0,
            "deep_work_preference": "morning",
        },
        "fitness": {
            "gym_sessions_per_week": 3,
            "preferred_days": ["tuesday", "thursday", "saturday"],
            "gym_keywords": ["gym", "lift", "legs", "upper", "lower", "push", "pull", "workout", "weights", "crossfit", "strength", "cardio"],
        },
        "focus": {"notification_blackout": True, "pomodoro_blocks": True},
    }
}

DEMO_CONSTRAINTS = [
    {
        "key": "sleep",
        "label": "Sleep Duration",
        "desired": "≥ 7h",
        "actual": "5.8h avg (last 3 nights)",
        "status": "violation",
    },
    {
        "key": "meetings",
        "label": "No Early Meetings",
        "desired": "after 10:00",
        "actual": "8:30am booked Tuesday",
        "status": "violation",
    },
    {
        "key": "gym",
        "label": "Gym Sessions",
        "desired": "3× / week",
        "actual": "1× this week",
        "status": "violation",
    },
    {
        "key": "deep_work",
        "label": "Deep Work Blocks",
        "desired": "2h / day",
        "actual": "0h blocked",
        "status": "violation",
    },
    {
        "key": "meetings_per_day",
        "label": "Max Meetings / Day",
        "desired": "≤ 4",
        "actual": "5 on Thursday",
        "status": "warning",
    },
]

DEMO_VIOLATIONS = [
    {
        "id": str(uuid.uuid4()),
        "constraint": "sleep.minimum_hours",
        "desired": "≥ 7.0h",
        "actual": "5.8h avg last 3 nights",
        "severity": "P1",
        "description": "Sleep averaging 5.8h over the last 3 nights — 1.2h below the 7h minimum.",
        "status": "open",
    },
    {
        "id": str(uuid.uuid4()),
        "constraint": "schedule.no_meetings_before",
        "desired": "no meetings before 10:00",
        "actual": "CS Study Group at 08:30 Tuesday, Office Hours at 08:00 Wednesday",
        "severity": "P2",
        "description": "2 meetings scheduled before 10:00 this week.",
        "status": "open",
    },
    {
        "id": str(uuid.uuid4()),
        "constraint": "fitness.gym_sessions_per_week",
        "desired": "3 sessions / week",
        "actual": "1 session this week",
        "severity": "P2",
        "description": "Only 1 gym session logged this week — 2 below target.",
        "status": "open",
    },
    {
        "id": str(uuid.uuid4()),
        "constraint": "schedule.deep_work_hours",
        "desired": "2h deep work / day",
        "actual": "0h focus blocks scheduled",
        "severity": "P3",
        "description": "No deep work blocks scheduled today.",
        "status": "open",
    },
    {
        "id": str(uuid.uuid4()),
        "constraint": "schedule.max_meetings_per_day",
        "desired": "≤ 4 meetings / day",
        "actual": "5 meetings on Thursday",
        "severity": "P2",
        "description": "Thursday is overloaded with 5 meetings — 1 over the daily limit.",
        "status": "open",
    },
]


def _ts(offset_seconds: int = 0) -> str:
    """ISO timestamp offset from now (negative = past)."""
    from datetime import timedelta
    return (datetime.now(timezone.utc) + timedelta(seconds=offset_seconds)).isoformat()


def seed_firestore():
    """Write demo state to all Firestore collections."""
    from app.services.firebase import get_db
    db = get_db()

    # 1. manifests/demo_user — preserve user-customized manifest if one exists
    existing_manifest = db.collection("manifests").document("demo_user").get()
    if not existing_manifest.exists or existing_manifest.to_dict().get("yaml", "").strip() == DEMO_MANIFEST_YAML.strip():
        db.collection("manifests").document("demo_user").set({
            "yaml": DEMO_MANIFEST_YAML,
            "parsed": DEMO_MANIFEST_PARSED,
            "updated_at": _ts(),
        })

    # 2. current_state/demo_user
    db.collection("current_state").document("demo_user").set({
        "userId": "demo_user",
        "constraints": DEMO_CONSTRAINTS,
        "updated_at": _ts(),
    })

    # 3. audit_trail — realistic history of a previous cycle
    audit_entries = [
        {
            "userId": "demo_user",
            "timestamp": _ts(-480),
            "agent": "monitoring",
            "action": "collect_state",
            "description": "Collected state: 5.8h sleep avg, 1 gym session, 2 early meetings",
            "reasoning": "Gathered all data from calendar, health, and productivity APIs",
            "confidence": 1.0,
            "status": "executed",
            "tool_called": "get_current_state",
            "tool_params": {},
            "tool_result": {"events": 7, "sleep_avg": 5.8},
        },
        {
            "userId": "demo_user",
            "timestamp": _ts(-470),
            "agent": "drift",
            "action": "detected_violation",
            "description": "Sleep averaging 5.8h over the last 3 nights — 1.2h below the 7h minimum.",
            "reasoning": "Desired: ≥ 7.0h | Actual: 5.8h avg last 3 nights",
            "confidence": 0.99,
            "status": "executed",
            "tool_called": "classify_violation",
            "tool_params": {},
            "tool_result": {"severity": "P1", "constraint": "sleep.minimum_hours"},
        },
        {
            "userId": "demo_user",
            "timestamp": _ts(-460),
            "agent": "drift",
            "action": "detected_violation",
            "description": "2 meetings scheduled before 10:00 this week.",
            "reasoning": "Desired: no meetings before 10:00 | Actual: 08:30 Tuesday, 08:00 Wednesday",
            "confidence": 0.99,
            "status": "executed",
            "tool_called": "classify_violation",
            "tool_params": {},
            "tool_result": {"severity": "P2", "constraint": "schedule.no_meetings_before"},
        },
        {
            "userId": "demo_user",
            "timestamp": _ts(-450),
            "agent": "drift",
            "action": "detected_violation",
            "description": "Only 1 gym session logged this week — 2 below target.",
            "reasoning": "Desired: 3 sessions / week | Actual: 1 session this week",
            "confidence": 0.99,
            "status": "executed",
            "tool_called": "classify_violation",
            "tool_params": {},
            "tool_result": {"severity": "P2", "constraint": "fitness.gym_sessions_per_week"},
        },
        {
            "userId": "demo_user",
            "timestamp": _ts(-440),
            "agent": "drift",
            "action": "detected_violation",
            "description": "No deep work blocks scheduled today.",
            "reasoning": "Desired: 2h deep work / day | Actual: 0h focus blocks scheduled",
            "confidence": 0.99,
            "status": "executed",
            "tool_called": "classify_violation",
            "tool_params": {},
            "tool_result": {"severity": "P3", "constraint": "schedule.deep_work_hours"},
        },
        {
            "userId": "demo_user",
            "timestamp": _ts(-430),
            "agent": "drift",
            "action": "detected_violation",
            "description": "Thursday is overloaded with 5 meetings — 1 over the daily limit.",
            "reasoning": "Desired: ≤ 4 meetings / day | Actual: 5 meetings on Thursday",
            "confidence": 0.99,
            "status": "executed",
            "tool_called": "classify_violation",
            "tool_params": {},
            "tool_result": {"severity": "P2", "constraint": "schedule.max_meetings_per_day"},
        },
        {
            "userId": "demo_user",
            "timestamp": _ts(-420),
            "agent": "remediation",
            "action": "generate_plan",
            "description": "Generated remediation plan with 5 proposed actions for 5 violations.",
            "reasoning": "Used Gemini tool-calling to propose targeted fixes for each detected drift",
            "confidence": 0.93,
            "status": "executed",
            "tool_called": "generate_with_tools",
            "tool_params": {"violation_count": 5},
            "tool_result": {"action_count": 5, "plan_status": "pending_approval"},
        },
    ]

    for entry in audit_entries:
        db.collection("audit_trail").document(str(uuid.uuid4())).set(entry)

    # 4. plans — one pending_approval plan (fixed ID so agent cycle overwrites it cleanly)
    plan_id = "demo_user_current"
    proposed_actions = [
        {
            "id": str(uuid.uuid4()),
            "violation_id": DEMO_VIOLATIONS[0]["id"],
            "tool_called": "set_bedtime_reminder",
            "description": "Set a 22:45 bedtime reminder to enforce the 23:00 lights-out target.",
            "confidence": 0.91,
            "impact": "high",
            "tool_params": {"reminder_time": "22:45", "message": "Wind down — lights out in 15 min."},
        },
        {
            "id": str(uuid.uuid4()),
            "violation_id": DEMO_VIOLATIONS[1]["id"],
            "tool_called": "reschedule_event",
            "description": "Move CS Study Group from 08:30 to 10:00 on Tuesday.",
            "confidence": 0.88,
            "impact": "high",
            "tool_params": {"event_title": "CS Study Group", "new_start_time": "10:00", "day_of_week": "tuesday"},
        },
        {
            "id": str(uuid.uuid4()),
            "violation_id": DEMO_VIOLATIONS[2]["id"],
            "tool_called": "schedule_gym_sessions",
            "description": "Block gym sessions on Thursday 07:00 and Saturday 09:00 to hit the 3× weekly target.",
            "confidence": 0.85,
            "impact": "high",
            "tool_params": {"sessions": [{"day": "thursday", "time": "07:00"}, {"day": "saturday", "time": "09:00"}]},
        },
        {
            "id": str(uuid.uuid4()),
            "violation_id": DEMO_VIOLATIONS[3]["id"],
            "tool_called": "create_focus_block",
            "description": "Create a 09:00–11:00 deep work block for today.",
            "confidence": 0.94,
            "impact": "low",
            "tool_params": {"title": "Deep Work", "start_time": "09:00", "end_time": "11:00", "date": "2026-04-11"},
        },
        {
            "id": str(uuid.uuid4()),
            "violation_id": DEMO_VIOLATIONS[4]["id"],
            "tool_called": "reschedule_event",
            "description": "Move Club Meeting from Thursday 16:00 to Friday 16:00 to bring Thursday under 4 meetings.",
            "confidence": 0.82,
            "impact": "high",
            "tool_params": {"event_title": "Club Meeting", "new_day": "friday", "new_start_time": "16:00"},
        },
    ]

    db.collection("plans").document(plan_id).set({
        "userId": "demo_user",
        "status": "pending_approval",
        "violations": DEMO_VIOLATIONS,
        "proposed_actions": proposed_actions,
        "created_at": _ts(-415),
    })

    print("Firestore seeded:")
    print("  manifests/demo_user")
    print(f"  current_state/demo_user ({len(DEMO_CONSTRAINTS)} constraints)")
    print(f"  audit_trail: {len(audit_entries)} entries")
    print(f"  plans/{plan_id} (pending_approval, {len(proposed_actions)} actions)")


def seed_all():
    """Reset all mock data stores and Firestore to demo violation scenario."""
    calendar.seed_events(DEMO_EVENTS)
    health.seed_health(DEMO_SLEEP, DEMO_ACTIVITY)
    tasks.seed_tasks([], [])
    print("Mock APIs seeded:")
    print(f"  Calendar: {len(DEMO_EVENTS)} events ({sum(1 for e in DEMO_EVENTS if int(e['start_time'].split(':')[0]) < 10)} early)")
    print(f"  Sleep: {len(DEMO_SLEEP)} nights, avg {sum(r['hours'] for r in DEMO_SLEEP[-3:]) / 3:.1f}h (last 3 nights)")
    print(f"  Gym: {sum(1 for r in DEMO_ACTIVITY if r['gym'])} sessions this week")
    seed_firestore()


if __name__ == "__main__":
    seed_all()
