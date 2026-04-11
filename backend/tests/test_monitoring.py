"""
Unit tests for MonitoringAgent (app/agents/monitoring.py).

Focused on the derived-metric logic: avg_sleep, gym_count, early_meetings,
max_meetings_today. The mock APIs are seeded directly (no HTTP calls needed).
"""
import pytest
import asyncio
from app.agents.monitoring import collect
from app.mock_apis import calendar, health


# ─── Helpers ─────────────────────────────────────────────────────────────────

def sleep_record(date: str, hours: float) -> dict:
    return {"date": date, "hours": hours}


def activity_record(date: str, steps: int, gym: bool) -> dict:
    return {"date": date, "steps": steps, "gym": gym}


def cal_event(title: str, start: str, end: str, day: str, is_own: bool = True) -> dict:
    import uuid
    return {"id": str(uuid.uuid4()), "title": title, "start_time": start, "end_time": end,
            "day_of_week": day, "is_own": is_own}


# ─── avg_sleep_hours ─────────────────────────────────────────────────────────

def test_avg_sleep_empty_records():
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert state.avg_sleep_hours == 0.0


def test_avg_sleep_uses_last_7_records():
    # 8 records: first is 4h (should be excluded), last 7 average to 7.0h
    records = [sleep_record(f"2024-01-0{i}", 4.0) for i in range(1, 2)]  # outlier
    records += [sleep_record(f"2024-01-{10+i}", 7.0) for i in range(7)]
    health.seed_health(records, [])

    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert state.avg_sleep_hours == 7.0


def test_avg_sleep_rounds_to_1_decimal():
    # 7 records with varying hours that sum to a non-clean average
    records = [
        sleep_record("2024-01-01", 6.0),
        sleep_record("2024-01-02", 6.5),
        sleep_record("2024-01-03", 7.0),
        sleep_record("2024-01-04", 7.5),
        sleep_record("2024-01-05", 8.0),
        sleep_record("2024-01-06", 6.3),
        sleep_record("2024-01-07", 7.2),
    ]
    health.seed_health(records, [])
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    expected = round(sum(r["hours"] for r in records) / 7, 1)
    assert state.avg_sleep_hours == expected


# ─── gym_sessions_this_week ──────────────────────────────────────────────────

def test_gym_sessions_zero_when_no_activity():
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert state.gym_sessions_this_week == 0


def test_gym_sessions_counts_gym_true_records():
    records = [
        activity_record("2024-01-01", 8000, gym=True),
        activity_record("2024-01-02", 5000, gym=False),
        activity_record("2024-01-03", 9000, gym=True),
    ]
    health.seed_health([], records)
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert state.gym_sessions_this_week == 2


def test_gym_sessions_uses_last_7_activity_records():
    # 9 records: first 2 are gym=True but outside the 7-record window
    old = [activity_record(f"2024-01-0{i}", 5000, gym=True) for i in range(1, 3)]
    recent = [activity_record(f"2024-01-{10+i}", 5000, gym=False) for i in range(7)]
    health.seed_health([], old + recent)
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert state.gym_sessions_this_week == 0


# ─── early_meetings ──────────────────────────────────────────────────────────

def test_no_early_meetings_when_none_before_10():
    events = [
        cal_event("Planning", "10:00", "11:00", "monday"),
        cal_event("Review", "14:00", "15:00", "tuesday"),
    ]
    calendar.seed_events(events)
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert state.early_meetings == []


def test_early_meetings_detected_before_10():
    events = [
        cal_event("Standup", "09:00", "09:30", "monday"),
        cal_event("Sync", "08:30", "09:00", "tuesday"),
        cal_event("Lunch", "12:00", "13:00", "wednesday"),
    ]
    calendar.seed_events(events)
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert len(state.early_meetings) == 2
    titles = {ev.title for ev in state.early_meetings}
    assert "Standup" in titles
    assert "Sync" in titles


def test_event_at_exactly_10_is_not_early():
    events = [cal_event("10am Meeting", "10:00", "11:00", "monday")]
    calendar.seed_events(events)
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert state.early_meetings == []


# ─── max_meetings_today (actually max meetings in any single day) ─────────────

def test_max_meetings_zero_when_no_events():
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert state.max_meetings_today == 0


def test_max_meetings_finds_busiest_day():
    events = [
        cal_event("A", "10:00", "11:00", "monday"),
        cal_event("B", "11:00", "12:00", "monday"),
        cal_event("C", "13:00", "14:00", "monday"),
        cal_event("D", "10:00", "11:00", "tuesday"),
        cal_event("E", "14:00", "15:00", "tuesday"),
    ]
    calendar.seed_events(events)
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert state.max_meetings_today == 3  # Monday has 3


def test_max_meetings_single_event():
    events = [cal_event("Solo", "10:00", "11:00", "friday")]
    calendar.seed_events(events)
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert state.max_meetings_today == 1


# ─── state structure ─────────────────────────────────────────────────────────

def test_collect_returns_correct_user_id():
    state = asyncio.get_event_loop().run_until_complete(collect("test_user"))
    assert state.user_id == "test_user"


def test_collect_populates_calendar_events():
    events = [cal_event("Meeting", "10:00", "11:00", "monday")]
    calendar.seed_events(events)
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert len(state.calendar_events) == 1
    assert state.calendar_events[0].title == "Meeting"


def test_collect_populates_sleep_records():
    records = [sleep_record("2024-01-01", 7.5)]
    health.seed_health(records, [])
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert len(state.sleep_records) == 1
    assert state.sleep_records[0].hours == 7.5


def test_collect_populates_activity_records():
    records = [activity_record("2024-01-01", 8000, gym=True)]
    health.seed_health([], records)
    state = asyncio.get_event_loop().run_until_complete(collect("demo_user"))
    assert len(state.activity_records) == 1
    assert state.activity_records[0].gym is True
