"""
google_calendar.py — Read and write real Google Calendar events.

All functions take a `google.oauth2.credentials.Credentials` object
(obtained via google_oauth.get_credentials(user_id)).
"""
from datetime import datetime, timedelta, timezone
import httplib2
import google_auth_httplib2
from googleapiclient.discovery import build
from google.oauth2.credentials import Credentials

from app.schemas.models import CalendarEvent

DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]

_TIMEOUT = 15  # seconds for all Google Calendar API calls


def _service(creds: Credentials):
    """Build Calendar service using AuthorizedHttp with a hard timeout.

    This prevents the googleapiclient auto-refresh from hanging indefinitely
    when oauth2.googleapis.com is unreachable (the default httplib2 has no timeout).
    """
    authorized_http = google_auth_httplib2.AuthorizedHttp(
        creds,
        http=httplib2.Http(timeout=_TIMEOUT),
    )
    return build("calendar", "v3", http=authorized_http, cache_discovery=False)


def get_events(
    creds: Credentials,
    time_min: datetime | None = None,
    time_max: datetime | None = None,
) -> list[CalendarEvent]:
    """
    Fetch events from the primary calendar for the given time window.
    Defaults to the next 7 days from now if no range is supplied.
    """
    service = _service(creds)

    if time_min is None:
        time_min = datetime.now(timezone.utc)
    if time_max is None:
        time_max = time_min + timedelta(days=7)

    print(f"[google_calendar] Fetching events from {time_min.isoformat()} to {time_max.isoformat()}")

    result = service.events().list(
        calendarId="primary",
        timeMin=time_min.isoformat(),
        timeMax=time_max.isoformat(),
        singleEvents=True,
        orderBy="startTime",
        maxResults=50,
    ).execute()

    raw_items = result.get("items", [])
    print(f"[google_calendar] Raw items returned: {len(raw_items)}")

    events = []
    for item in raw_items:
        start = item.get("start", {})
        end = item.get("end", {})
        title = item.get("summary", "(no title)")

        # Skip all-day events (no dateTime)
        if "dateTime" not in start:
            print(f"[google_calendar] SKIP all-day event: '{title}' start={start}")
            continue

        start_dt = datetime.fromisoformat(start["dateTime"])
        end_dt = datetime.fromisoformat(end["dateTime"])

        attendees = item.get("attendees", [])
        # is_own = user is the organizer or sole attendee
        is_own = not attendees or any(
            a.get("self") and a.get("responseStatus") != "declined"
            for a in attendees
        )

        ev = CalendarEvent(
            id=item["id"],
            title=title,
            start_time=start_dt.strftime("%H:%M"),
            end_time=end_dt.strftime("%H:%M"),
            day_of_week=DAYS[start_dt.weekday()],
            is_own=is_own,
        )
        print(f"[google_calendar] INCLUDE: '{title}' {ev.day_of_week} {ev.start_time}-{ev.end_time} is_own={is_own}")
        events.append(ev)

    print(f"[google_calendar] Total events included: {len(events)}")
    return events


def patch_event(creds: Credentials, event_id: str, new_start_time: str, day_of_week: str) -> dict:
    """
    Reschedule an event to a new start time on the same or different day.
    new_start_time: "HH:MM"
    day_of_week: "monday" .. "sunday"
    """
    service = _service(creds)

    # Fetch current event to get date and duration
    event = service.events().get(calendarId="primary", eventId=event_id).execute()
    start_dt = datetime.fromisoformat(event["start"]["dateTime"])
    end_dt = datetime.fromisoformat(event["end"]["dateTime"])
    duration = end_dt - start_dt

    # Find the next occurrence of the target day
    target_day_idx = DAYS.index(day_of_week)
    current_day_idx = start_dt.weekday()
    days_ahead = (target_day_idx - current_day_idx) % 7
    new_date = start_dt.date() + timedelta(days=days_ahead)

    hour, minute = map(int, new_start_time.split(":"))
    new_start = datetime(new_date.year, new_date.month, new_date.day, hour, minute,
                         tzinfo=start_dt.tzinfo)
    new_end = new_start + duration

    updated = service.events().patch(
        calendarId="primary",
        eventId=event_id,
        body={
            "start": {"dateTime": new_start.isoformat(), "timeZone": str(start_dt.tzinfo)},
            "end": {"dateTime": new_end.isoformat(), "timeZone": str(end_dt.tzinfo)},
        },
    ).execute()

    return {"event_id": event_id, "new_start": new_start.isoformat(), "status": "rescheduled"}


def delete_event(creds: Credentials, event_id: str) -> dict:
    """Delete an event from the primary calendar."""
    service = _service(creds)
    service.events().delete(calendarId="primary", eventId=event_id).execute()
    return {"event_id": event_id, "status": "deleted"}


def create_event(creds: Credentials, title: str, start_time: str, end_time: str, date: str) -> dict:
    """
    Create a new event on the primary calendar.
    date: "YYYY-MM-DD", start_time/end_time: "HH:MM"
    """
    service = _service(creds)

    start_iso = f"{date}T{start_time}:00Z"
    end_iso = f"{date}T{end_time}:00Z"

    event = service.events().insert(
        calendarId="primary",
        body={
            "summary": title,
            "start": {"dateTime": start_iso},
            "end": {"dateTime": end_iso},
        },
    ).execute()

    return {"event_id": event["id"], "status": "created"}


def find_event_by_title(creds: Credentials, title: str) -> str | None:
    """
    Find the first upcoming event whose summary matches title (case-insensitive).
    Returns the event ID or None.
    """
    events = get_events(creds)
    title_lower = title.lower()
    for ev in events:
        if title_lower in ev.title.lower():
            return ev.id
    return None
