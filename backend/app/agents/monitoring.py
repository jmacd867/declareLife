"""
MonitoringAgent — collects current state from mock APIs
"""
from app.schemas.models import CurrentState, CalendarEvent, SleepRecord, ActivityRecord
from app.mock_apis import calendar, health, tasks
from datetime import datetime


async def collect(user_id: str) -> CurrentState:
    """Gather all current state from mock data sources."""
    events_raw = calendar.get_all_events()
    sleep_raw = health.get_sleep_data()
    activity_raw = health.get_activity_data()

    cal_events = [CalendarEvent(**e) for e in events_raw]
    sleep_records = [SleepRecord(**r) for r in sleep_raw]
    activity_records = [ActivityRecord(**r) for r in activity_raw]

    # Compute derived metrics
    avg_sleep = (
        sum(r.hours for r in sleep_records[-7:]) / len(sleep_records[-7:])
        if sleep_records else 0.0
    )

    gym_this_week = sum(1 for r in activity_records[-7:] if r.gym)

    # Count early meetings (before 10:00)
    early = []
    for ev in cal_events:
        try:
            hour = int(ev.start_time.split(":")[0])
            if hour < 10:
                early.append(ev)
        except (ValueError, IndexError):
            pass

    # Max meetings in a single day
    from collections import Counter
    day_counts = Counter(ev.day_of_week for ev in cal_events)
    max_meetings = max(day_counts.values()) if day_counts else 0

    return CurrentState(
        user_id=user_id,
        calendar_events=cal_events,
        sleep_records=sleep_records,
        activity_records=activity_records,
        avg_sleep_hours=round(avg_sleep, 1),
        gym_sessions_this_week=gym_this_week,
        deep_work_blocks_today=0.0,  # TODO: derive from focus blocks
        max_meetings_today=max_meetings,
        early_meetings=early,
    )
