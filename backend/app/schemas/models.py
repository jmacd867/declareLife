from pydantic import BaseModel, Field
from typing import Literal, Any
from datetime import datetime
import uuid


# ─── Manifest ────────────────────────────────────────────────────────────────

class SleepConfig(BaseModel):
    minimum_hours: float = 7.0
    bedtime: str = "23:00"

class WeekdaySchedule(BaseModel):
    no_meetings_before: str = "10:00"
    max_meetings_per_day: int = 4

class WeekendSchedule(BaseModel):
    no_meetings_before: str = "12:00"  # later default for weekends
    max_meetings_per_day: int = 2
    no_meetings: bool = False  # if True, decline all meetings on weekends

class ScheduleConfig(BaseModel):
    no_meetings_before: str = "10:00"  # fallback if weekday/weekend not set
    max_meetings_per_day: int = 4
    deep_work_hours: float = 2.0
    deep_work_preference: str = "morning"
    weekday: WeekdaySchedule = WeekdaySchedule()
    weekend: WeekendSchedule = WeekendSchedule()
    auto_respond: bool = False  # if True, agent sends replies without human approval

class FitnessConfig(BaseModel):
    gym_sessions_per_week: int = 3
    preferred_days: list[str] = ["tuesday", "thursday", "saturday"]
    gym_keywords: list[str] = ["gym", "lift", "legs", "upper", "lower", "push", "pull", "workout", "weights", "crossfit", "strength", "cardio"]

class FocusConfig(BaseModel):
    notification_blackout: bool = True
    pomodoro_blocks: bool = True

class LifeConfig(BaseModel):
    sleep: SleepConfig = SleepConfig()
    schedule: ScheduleConfig = ScheduleConfig()
    fitness: FitnessConfig = FitnessConfig()
    focus: FocusConfig = FocusConfig()

class Manifest(BaseModel):
    life: LifeConfig = LifeConfig()


# ─── Current State ────────────────────────────────────────────────────────────

class CalendarEvent(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    start_time: str
    end_time: str
    day_of_week: str
    is_own: bool = True

class SleepRecord(BaseModel):
    date: str
    hours: float

class ActivityRecord(BaseModel):
    date: str
    steps: int
    gym: bool

class CurrentState(BaseModel):
    user_id: str
    calendar_events: list[CalendarEvent] = []
    sleep_records: list[SleepRecord] = []
    activity_records: list[ActivityRecord] = []
    avg_sleep_hours: float = 0.0
    gym_sessions_this_week: int = 0
    deep_work_blocks_today: float = 0.0
    max_meetings_today: int = 0
    early_meetings: list[CalendarEvent] = []


# ─── Violations ──────────────────────────────────────────────────────────────

ViolationSeverity = Literal["P1", "P2", "P3", "P4"]
ViolationStatus = Literal["open", "remediated", "ignored"]

class Violation(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    constraint: str
    desired: str
    actual: str
    severity: ViolationSeverity
    description: str
    status: ViolationStatus = "open"


# ─── Plans ───────────────────────────────────────────────────────────────────

class ProposedAction(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    violation_id: str
    tool_called: str
    description: str
    confidence: float = Field(ge=0.0, le=1.0)
    impact: Literal["high", "medium", "low"]
    tool_params: dict[str, Any] = {}

PlanStatus = Literal["pending_approval", "approved", "applied", "rejected"]

class Plan(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    status: PlanStatus = "pending_approval"
    violations: list[Violation] = []
    proposed_actions: list[ProposedAction] = []
    created_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


# ─── Audit Trail ─────────────────────────────────────────────────────────────

AuditStatus = Literal["pending", "approved", "executed", "rejected"]
AgentName = Literal["monitoring", "drift", "remediation", "orchestrator"]

class AuditEntry(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    agent: AgentName
    action: str
    description: str
    reasoning: str = ""
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    status: AuditStatus = "executed"
    tool_called: str = ""
    tool_params: dict[str, Any] = {}
    tool_result: dict[str, Any] = {}


# ─── API Request/Response ─────────────────────────────────────────────────────

class ManifestSaveRequest(BaseModel):
    user_id: str
    manifest_yaml: str

class ApplyPlanRequest(BaseModel):
    user_id: str
    approve_all: bool = True

class ActionDecisionRequest(BaseModel):
    decision: Literal["approve", "reject"]

class IncomingInviteRequest(BaseModel):
    user_id: str
    title: str
    start_time: str           # HH:MM
    end_time: str | None = None  # HH:MM — defaults to 1 hour after start_time
    date: str | None = None   # YYYY-MM-DD — defaults to today if not provided
    organizer: str

class MorningBriefingResponse(BaseModel):
    text: str
    audio_url: str | None = None
