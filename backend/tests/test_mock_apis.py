"""
Tests for the in-memory mock API endpoints (calendar, health, tasks).

Uses FastAPI TestClient; Firestore is patched out via the conftest fixture.
"""
import pytest


# ─── Calendar ────────────────────────────────────────────────────────────────

class TestCalendarEvents:
    def test_get_events_empty(self, client):
        r = client.get("/mock/calendar/events")
        assert r.status_code == 200
        assert r.json()["events"] == []

    def test_create_event(self, client):
        body = {
            "title": "Team Sync",
            "start_time": "10:00",
            "end_time": "11:00",
            "day_of_week": "monday",
        }
        r = client.post("/mock/calendar/events", json=body)
        assert r.status_code == 200
        event = r.json()["event"]
        assert event["title"] == "Team Sync"
        assert "id" in event

    def test_created_event_appears_in_list(self, client):
        client.post("/mock/calendar/events", json={
            "title": "Planning", "start_time": "10:00",
            "end_time": "11:00", "day_of_week": "tuesday",
        })
        r = client.get("/mock/calendar/events")
        assert len(r.json()["events"]) == 1

    def test_update_event(self, client):
        create = client.post("/mock/calendar/events", json={
            "title": "Old Title", "start_time": "09:00",
            "end_time": "10:00", "day_of_week": "wednesday",
        })
        event_id = create.json()["event"]["id"]

        r = client.put(f"/mock/calendar/events/{event_id}", json={"title": "New Title"})
        assert r.status_code == 200
        assert r.json()["event"]["title"] == "New Title"
        assert r.json()["event"]["start_time"] == "09:00"  # unchanged

    def test_update_start_time(self, client):
        create = client.post("/mock/calendar/events", json={
            "title": "Meeting", "start_time": "09:00",
            "end_time": "10:00", "day_of_week": "thursday",
        })
        event_id = create.json()["event"]["id"]

        r = client.put(f"/mock/calendar/events/{event_id}", json={"start_time": "10:00"})
        assert r.json()["event"]["start_time"] == "10:00"

    def test_delete_event(self, client):
        create = client.post("/mock/calendar/events", json={
            "title": "Doomed", "start_time": "14:00",
            "end_time": "15:00", "day_of_week": "friday",
        })
        event_id = create.json()["event"]["id"]

        r = client.delete(f"/mock/calendar/events/{event_id}")
        assert r.status_code == 200
        assert r.json()["status"] == "deleted"

        events = client.get("/mock/calendar/events").json()["events"]
        assert all(e["id"] != event_id for e in events)

    def test_multiple_events_stored_independently(self, client):
        for i in range(3):
            client.post("/mock/calendar/events", json={
                "title": f"Event {i}", "start_time": "10:00",
                "end_time": "11:00", "day_of_week": "monday",
            })
        events = client.get("/mock/calendar/events").json()["events"]
        assert len(events) == 3

    def test_store_resets_between_tests(self, client):
        # Because autouse fixture resets between tests, this should be empty
        events = client.get("/mock/calendar/events").json()["events"]
        assert events == []

    def test_incoming_invite_endpoint(self, client):
        r = client.post(
            "/mock/calendar/incoming_invite",
            params={"title": "Surprise", "start_time": "09:00", "organizer": "alice"},
        )
        assert r.status_code == 200
        data = r.json()
        assert data["title"] == "Surprise"
        assert "id" in data
        assert "received_at" in data


# ─── Health ──────────────────────────────────────────────────────────────────

class TestHealthAPI:
    def test_get_sleep_empty(self, client):
        r = client.get("/mock/health/sleep")
        assert r.status_code == 200
        assert r.json()["records"] == []

    def test_get_activity_empty(self, client):
        r = client.get("/mock/health/activity")
        assert r.status_code == 200
        assert r.json()["records"] == []

    def test_get_sleep_returns_seeded_records(self, client):
        from app.mock_apis import health as health_api
        health_api.seed_health(
            [{"date": "2024-01-01", "hours": 7.5}],
            [],
        )
        r = client.get("/mock/health/sleep")
        assert len(r.json()["records"]) == 1
        assert r.json()["records"][0]["hours"] == 7.5

    def test_get_sleep_respects_days_param(self, client):
        from app.mock_apis import health as health_api
        records = [{"date": f"2024-01-{i:02d}", "hours": 7.0} for i in range(1, 11)]
        health_api.seed_health(records, [])

        r = client.get("/mock/health/sleep?days=3")
        assert len(r.json()["records"]) == 3

    def test_get_activity_returns_seeded_records(self, client):
        from app.mock_apis import health as health_api
        health_api.seed_health([], [{"date": "2024-01-01", "steps": 8000, "gym": True}])
        r = client.get("/mock/health/activity")
        assert r.json()["records"][0]["gym"] is True


# ─── Tasks ───────────────────────────────────────────────────────────────────

class TestTasksAPI:
    def test_get_tasks_empty(self, client):
        r = client.get("/mock/tasks")
        assert r.status_code == 200
        assert r.json()["tasks"] == []

    def test_create_task(self, client):
        r = client.post("/mock/tasks", json={
            "title": "Finish report",
            "due_date": "2024-01-15",
            "priority": "high",
        })
        assert r.status_code == 200
        task = r.json()["task"]
        assert task["title"] == "Finish report"
        assert task["status"] == "pending"
        assert "id" in task

    def test_create_task_default_priority(self, client):
        r = client.post("/mock/tasks", json={"title": "Default", "due_date": "2024-01-15"})
        assert r.json()["task"]["priority"] == "medium"

    def test_get_tasks_filter_by_status(self, client):
        client.post("/mock/tasks", json={"title": "Task A", "due_date": "2024-01-15"})
        client.post("/mock/tasks", json={"title": "Task B", "due_date": "2024-01-16"})

        r = client.get("/mock/tasks?status=pending")
        assert len(r.json()["tasks"]) == 2

        r2 = client.get("/mock/tasks?status=done")
        assert r2.json()["tasks"] == []

    def test_create_focus_block(self, client):
        r = client.post("/mock/tasks/focus_block", json={
            "title": "Deep Work",
            "start_time": "09:00",
            "end_time": "11:00",
            "date": "2024-01-15",
        })
        assert r.status_code == 200
        block = r.json()["block"]
        assert block["title"] == "Deep Work"
        assert "id" in block

    def test_get_focus_blocks_empty(self, client):
        r = client.get("/mock/tasks/focus_blocks")
        assert r.status_code == 200
        assert r.json()["blocks"] == []

    def test_get_focus_blocks_returns_created(self, client):
        client.post("/mock/tasks/focus_block", json={
            "title": "Focus", "start_time": "09:00",
            "end_time": "11:00", "date": "2024-01-15",
        })
        r = client.get("/mock/tasks/focus_blocks")
        assert len(r.json()["blocks"]) == 1

    def test_multiple_tasks_stored(self, client):
        for i in range(4):
            client.post("/mock/tasks", json={"title": f"Task {i}", "due_date": "2024-01-15"})
        r = client.get("/mock/tasks")
        assert len(r.json()["tasks"]) == 4
