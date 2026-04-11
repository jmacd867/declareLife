"""
Shared fixtures and test configuration.
"""
import pytest
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient

from app.mock_apis import calendar, health, tasks


@pytest.fixture(autouse=True)
def reset_mock_stores():
    """Reset all in-memory mock API stores before each test."""
    calendar.seed_events([])
    health.seed_health([], [])
    tasks.seed_tasks([], [])
    yield


@pytest.fixture
def mock_db():
    """Return a MagicMock Firestore client and patch get_db() globally."""
    db = MagicMock()
    with patch("main.get_db", return_value=db):
        yield db


@pytest.fixture
def client(mock_db):
    """FastAPI TestClient with Firestore patched out."""
    from main import app
    with TestClient(app) as c:
        yield c
