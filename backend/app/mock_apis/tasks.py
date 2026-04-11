"""
Mock Productivity / Tasks API
"""
from fastapi import APIRouter
from pydantic import BaseModel
import uuid

router = APIRouter(prefix="/mock/tasks", tags=["mock-tasks"])

_tasks: list[dict] = []
_focus_blocks: list[dict] = []


class TaskCreate(BaseModel):
    title: str
    due_date: str
    priority: str = "medium"


class FocusBlockCreate(BaseModel):
    title: str
    start_time: str
    end_time: str
    date: str


@router.get("")
def get_tasks(status: str | None = None):
    if status:
        return {"tasks": [t for t in _tasks if t.get("status") == status]}
    return {"tasks": _tasks}


@router.post("")
def create_task(body: TaskCreate):
    task = {"id": str(uuid.uuid4()), "status": "pending", **body.model_dump()}
    _tasks.append(task)
    return {"task": task}


@router.post("/focus_block")
def create_focus_block(body: FocusBlockCreate):
    block = {"id": str(uuid.uuid4()), **body.model_dump()}
    _focus_blocks.append(block)
    return {"block": block}


@router.get("/focus_blocks")
def get_focus_blocks():
    return {"blocks": _focus_blocks}


def seed_tasks(tasks: list[dict], focus_blocks: list[dict] | None = None):
    global _tasks, _focus_blocks
    _tasks = tasks
    _focus_blocks = focus_blocks or []


def get_all_tasks() -> list[dict]:
    return _tasks


def get_all_focus_blocks() -> list[dict]:
    return _focus_blocks
