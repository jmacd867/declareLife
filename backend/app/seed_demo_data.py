"""
seed_demo_data.py — Aleks runs this before every rehearsal and the real demo.
Resets all mock data to the "perfect violation" scenario described in idea.md.

Usage:
    python -m app.seed_demo_data          # seeds in-memory stores
    POST /api/seed-reset                  # same, via HTTP
"""
import uuid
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


def seed_all():
    """Reset all mock data stores to demo violation scenario."""
    calendar.seed_events(DEMO_EVENTS)
    health.seed_health(DEMO_SLEEP, DEMO_ACTIVITY)
    tasks.seed_tasks([], [])
    print("✓ Demo data seeded:")
    print(f"  Calendar: {len(DEMO_EVENTS)} events ({sum(1 for e in DEMO_EVENTS if int(e['start_time'].split(':')[0]) < 10)} early)")
    print(f"  Sleep: {len(DEMO_SLEEP)} nights, avg {sum(r['hours'] for r in DEMO_SLEEP[-3:]) / 3:.1f}h (last 3 nights)")
    print(f"  Gym: {sum(1 for r in DEMO_ACTIVITY if r['gym'])} sessions this week")


if __name__ == "__main__":
    seed_all()
