"""
Unit tests for DriftDetectionAgent (app/agents/drift.py).

All tests are pure — no I/O, no mocks needed.
"""
import pytest
from app.agents.drift import detect
from app.schemas.models import (
    Manifest, CurrentState, CalendarEvent,
    LifeConfig, SleepConfig, ScheduleConfig, FitnessConfig, FocusConfig,
)


# ─── Helpers ─────────────────────────────────────────────────────────────────

def make_manifest(
    min_sleep: float = 7.0,
    no_before: str = "10:00",
    max_meetings: int = 4,
    deep_work: float = 2.0,
    gym_per_week: int = 3,
) -> Manifest:
    return Manifest(life=LifeConfig(
        sleep=SleepConfig(minimum_hours=min_sleep),
        schedule=ScheduleConfig(
            no_meetings_before=no_before,
            max_meetings_per_day=max_meetings,
            deep_work_hours=deep_work,
        ),
        fitness=FitnessConfig(gym_sessions_per_week=gym_per_week),
        focus=FocusConfig(),
    ))


def make_state(
    avg_sleep: float = 7.0,
    gym: int = 3,
    deep_work: float = 2.0,
    max_meetings: int = 4,
    early_meetings: list[CalendarEvent] | None = None,
) -> CurrentState:
    return CurrentState(
        user_id="demo_user",
        avg_sleep_hours=avg_sleep,
        gym_sessions_this_week=gym,
        deep_work_blocks_today=deep_work,
        max_meetings_today=max_meetings,
        early_meetings=early_meetings or [],
    )


def early_event(title: str = "Standup", start: str = "09:00") -> CalendarEvent:
    return CalendarEvent(title=title, start_time=start, end_time="09:30", day_of_week="monday")


# ─── No violations (happy path) ───────────────────────────────────────────────

def test_no_violations_when_all_slos_met():
    violations = detect(make_manifest(), make_state())
    assert violations == []


# ─── Sleep checks ────────────────────────────────────────────────────────────

def test_sleep_p2_when_deficit_under_1_5h():
    # deficit = 0.6h → P2
    violations = detect(make_manifest(min_sleep=7.0), make_state(avg_sleep=6.4))
    assert len(violations) == 1
    v = violations[0]
    assert v.constraint == "sleep.minimum_hours"
    assert v.severity == "P2"
    assert "6.4h" in v.actual
    assert "7.0h" in v.desired


def test_sleep_p1_when_deficit_1_5h_or_more():
    # deficit = 1.5h → P1
    violations = detect(make_manifest(min_sleep=7.0), make_state(avg_sleep=5.5))
    assert len(violations) == 1
    assert violations[0].severity == "P1"


def test_sleep_no_violation_when_exactly_at_target():
    violations = detect(make_manifest(min_sleep=7.0), make_state(avg_sleep=7.0))
    sleep_violations = [v for v in violations if v.constraint == "sleep.minimum_hours"]
    assert sleep_violations == []


def test_sleep_no_violation_when_above_target():
    violations = detect(make_manifest(min_sleep=7.0), make_state(avg_sleep=8.5))
    sleep_violations = [v for v in violations if v.constraint == "sleep.minimum_hours"]
    assert sleep_violations == []


# ─── Early meetings checks ────────────────────────────────────────────────────

def test_early_meeting_violation():
    ev = early_event("9am sync", "09:00")
    violations = detect(make_manifest(no_before="10:00"), make_state(early_meetings=[ev]))
    meeting_violations = [v for v in violations if v.constraint == "schedule.no_meetings_before"]
    assert len(meeting_violations) == 1
    assert meeting_violations[0].severity == "P1"
    assert "9am sync" in meeting_violations[0].actual


def test_multiple_early_meetings_each_produce_violation():
    evs = [early_event("A", "08:00"), early_event("B", "09:30")]
    violations = detect(make_manifest(), make_state(early_meetings=evs))
    meeting_violations = [v for v in violations if v.constraint == "schedule.no_meetings_before"]
    assert len(meeting_violations) == 2


def test_no_early_meeting_violation_when_list_empty():
    violations = detect(make_manifest(), make_state(early_meetings=[]))
    meeting_violations = [v for v in violations if v.constraint == "schedule.no_meetings_before"]
    assert meeting_violations == []


# ─── Gym checks ──────────────────────────────────────────────────────────────

def test_gym_violation_when_below_target():
    violations = detect(make_manifest(gym_per_week=3), make_state(gym=1))
    gym_violations = [v for v in violations if v.constraint == "fitness.gym_sessions_per_week"]
    assert len(gym_violations) == 1
    assert gym_violations[0].severity == "P2"
    assert "1×" in gym_violations[0].actual
    assert "3×" in gym_violations[0].desired


def test_no_gym_violation_when_exactly_at_target():
    violations = detect(make_manifest(gym_per_week=3), make_state(gym=3))
    gym_violations = [v for v in violations if v.constraint == "fitness.gym_sessions_per_week"]
    assert gym_violations == []


def test_no_gym_violation_when_above_target():
    violations = detect(make_manifest(gym_per_week=3), make_state(gym=5))
    gym_violations = [v for v in violations if v.constraint == "fitness.gym_sessions_per_week"]
    assert gym_violations == []


# ─── Deep work checks ────────────────────────────────────────────────────────

def test_deep_work_violation_when_below_target():
    violations = detect(make_manifest(deep_work=2.0), make_state(deep_work=0.0))
    dw_violations = [v for v in violations if v.constraint == "schedule.deep_work_hours"]
    assert len(dw_violations) == 1
    assert dw_violations[0].severity == "P3"


def test_no_deep_work_violation_when_met():
    violations = detect(make_manifest(deep_work=2.0), make_state(deep_work=2.0))
    dw_violations = [v for v in violations if v.constraint == "schedule.deep_work_hours"]
    assert dw_violations == []


# ─── Max meetings per day checks ──────────────────────────────────────────────

def test_max_meetings_violation_when_exceeded():
    violations = detect(make_manifest(max_meetings=4), make_state(max_meetings=6))
    mm_violations = [v for v in violations if v.constraint == "schedule.max_meetings_per_day"]
    assert len(mm_violations) == 1
    assert mm_violations[0].severity == "P2"
    assert "6" in mm_violations[0].actual
    assert "4" in mm_violations[0].desired


def test_no_max_meetings_violation_when_exactly_at_limit():
    violations = detect(make_manifest(max_meetings=4), make_state(max_meetings=4))
    mm_violations = [v for v in violations if v.constraint == "schedule.max_meetings_per_day"]
    assert mm_violations == []


def test_no_max_meetings_violation_when_below_limit():
    violations = detect(make_manifest(max_meetings=4), make_state(max_meetings=2))
    mm_violations = [v for v in violations if v.constraint == "schedule.max_meetings_per_day"]
    assert mm_violations == []


# ─── Multiple simultaneous violations ─────────────────────────────────────────

def test_multiple_violations_returned_together():
    violations = detect(
        make_manifest(min_sleep=8.0, gym_per_week=5, max_meetings=2),
        make_state(avg_sleep=6.0, gym=1, max_meetings=5),
    )
    constraints = {v.constraint for v in violations}
    assert "sleep.minimum_hours" in constraints
    assert "fitness.gym_sessions_per_week" in constraints
    assert "schedule.max_meetings_per_day" in constraints


# ─── Violation model integrity ────────────────────────────────────────────────

def test_violation_has_unique_ids():
    violations = detect(
        make_manifest(min_sleep=8.0, gym_per_week=5),
        make_state(avg_sleep=5.0, gym=0, early_meetings=[early_event()]),
    )
    ids = [v.id for v in violations]
    assert len(ids) == len(set(ids)), "Violation IDs must be unique"


def test_violation_status_defaults_to_open():
    violations = detect(make_manifest(min_sleep=8.0), make_state(avg_sleep=5.0))
    assert all(v.status == "open" for v in violations)
