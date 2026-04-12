"""
MonitoringAgent — collects current state.

demo_user → in-memory mock APIs
any other user_id → real Google Calendar API (tokens from Firestore) + mock health data
"""
from app.schemas.models import CurrentState, CalendarEvent, SleepRecord, ActivityRecord
from app.mock_apis import calendar, health, tasks
from datetime import datetime


async def collect(user_id: str, manifest=None) -> CurrentState:
    """Gather all current state. Routes to real or mock sources by user_id."""

    if user_id == "demo_user":
        events_raw = calendar.get_all_events()
        cal_events = [CalendarEvent(**e) for e in events_raw]
    else:
        from app.services import google_oauth, google_calendar
        creds = google_oauth.get_credentials(user_id)
        if creds is None:
            raise ValueError(f"No Google credentials found for {user_id}. Visit /api/auth/google/start?user_id={user_id}")
        cal_events = google_calendar.get_events(creds)

    sleep_raw = health.get_sleep_data()
    activity_raw = health.get_activity_data()

    # Health data is mock for all users (Apple Health has no public API)

    sleep_records = [SleepRecord(**r) for r in sleep_raw]
    activity_records = [ActivityRecord(**r) for r in activity_raw]

    # Compute derived metrics
    avg_sleep = (
        sum(r.hours for r in sleep_records[-7:]) / len(sleep_records[-7:])
        if sleep_records else 0.0
    )

    # Gym sessions: for real users, count from calendar events using manifest keywords
    if user_id != "demo_user" and cal_events:
        keywords = ["gym", "lift", "legs", "upper", "lower", "push", "pull",
                    "workout", "weights", "crossfit", "strength", "cardio"]
        if manifest and hasattr(manifest, "life"):
            keywords = manifest.life.fitness.gym_keywords
        gym_this_week = sum(
            1 for e in cal_events
            if any(kw in e.title.lower() for kw in keywords)
        )
    else:
        gym_this_week = sum(1 for r in activity_records[-7:] if r.gym)

    # Count early MEETINGS (before 10:00) — exclude personal blocks so gym/deep
    # work sessions at 05:00 don't falsely trigger the no_meetings_before SLO.
    _personal = {"gym", "lift", "workout", "deep work", "focus", "flow",
                 "pomodoro", "sleep", "rest", "run", "cardio", "legs",
                 "upper", "lower", "push", "pull", "weights", "crossfit"}
    early = []
    for ev in cal_events:
        title_lower = ev.title.lower()
        if any(kw in title_lower for kw in _personal):
            continue  # personal block, not a meeting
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

    # Deep work hours today — count events whose title contains deep-work keywords
    from datetime import date as _date
    today_name = ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"][_date.today().weekday()]
    deep_work_keywords = ["deep work", "focus", "flow", "pomodoro"]
    deep_work_today = 0.0
    for ev in cal_events:
        if ev.day_of_week == today_name and any(kw in ev.title.lower() for kw in deep_work_keywords):
            try:
                sh, sm = map(int, ev.start_time.split(":"))
                eh, em = map(int, ev.end_time.split(":"))
                deep_work_today += (eh * 60 + em - sh * 60 - sm) / 60
            except (ValueError, IndexError):
                pass

    return CurrentState(
        user_id=user_id,
        calendar_events=cal_events,
        sleep_records=sleep_records,
        activity_records=activity_records,
        avg_sleep_hours=round(avg_sleep, 1),
        gym_sessions_this_week=gym_this_week,
        deep_work_blocks_today=round(deep_work_today, 1),
        max_meetings_today=max_meetings,
        early_meetings=early,
    )
