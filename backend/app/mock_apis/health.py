"""
Mock Health API — sleep and activity data
"""
from fastapi import APIRouter

router = APIRouter(prefix="/mock/health", tags=["mock-health"])

# In-memory health store
_sleep_records: list[dict] = []
_activity_records: list[dict] = []


@router.get("/sleep")
def get_sleep(days: int = 7):
    return {"records": _sleep_records[-days:]}


@router.get("/activity")
def get_activity(days: int = 7):
    return {"records": _activity_records[-days:]}


def seed_health(sleep: list[dict], activity: list[dict]):
    global _sleep_records, _activity_records
    _sleep_records = sleep
    _activity_records = activity


def get_sleep_data() -> list[dict]:
    return _sleep_records


def get_activity_data() -> list[dict]:
    return _activity_records
