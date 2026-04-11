"""
Mock Calendar API — in-memory store, reset via seed_demo_data.py
"""
from fastapi import APIRouter
from pydantic import BaseModel
import uuid
from datetime import datetime

router = APIRouter(prefix="/mock/calendar", tags=["mock-calendar"])

# In-memory calendar store (reset by seed script)
_events: list[dict] = []


class EventCreate(BaseModel):
    title: str
    start_time: str
    end_time: str
    day_of_week: str
    is_own: bool = True


class EventUpdate(BaseModel):
    start_time: str | None = None
    end_time: str | None = None
    title: str | None = None


@router.get("/events")
def get_events(start: str | None = None, end: str | None = None):
    return {"events": _events}


@router.post("/events")
def create_event(body: EventCreate):
    event = {"id": str(uuid.uuid4()), **body.model_dump()}
    _events.append(event)
    return {"event": event}


@router.put("/events/{event_id}")
def update_event(event_id: str, body: EventUpdate):
    for ev in _events:
        if ev["id"] == event_id:
            if body.start_time:
                ev["start_time"] = body.start_time
            if body.end_time:
                ev["end_time"] = body.end_time
            if body.title:
                ev["title"] = body.title
            return {"event": ev}
    return {"error": "not found"}, 404


@router.delete("/events/{event_id}")
def delete_event(event_id: str):
    global _events
    _events = [e for e in _events if e["id"] != event_id]
    return {"status": "deleted"}


@router.post("/incoming_invite")
def receive_invite(title: str, start_time: str, organizer: str):
    """Aleks triggers this during the demo to simulate an incoming meeting request."""
    return {
        "id": str(uuid.uuid4()),
        "title": title,
        "start_time": start_time,
        "organizer": organizer,
        "received_at": datetime.utcnow().isoformat(),
    }


def seed_events(events: list[dict]):
    """Called by seed_demo_data.py to reset calendar state."""
    global _events
    _events = events


def get_all_events() -> list[dict]:
    return _events
