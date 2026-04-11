"""
Integration tests for the main FastAPI endpoints (main.py).

Firestore is mocked via the `mock_db` / `client` fixtures in conftest.py.
"""
import pytest
from unittest.mock import MagicMock, patch


# ─── Health check ─────────────────────────────────────────────────────────────

def test_health_check(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "service": "declare-life-api"}


# ─── Manifest endpoints ───────────────────────────────────────────────────────

VALID_YAML = """
life:
  sleep:
    minimum_hours: 7
    bedtime: "23:00"
  schedule:
    no_meetings_before: "10:00"
    max_meetings_per_day: 4
    deep_work_hours: 2.0
  fitness:
    gym_sessions_per_week: 3
""".strip()


class TestManifestEndpoints:
    def test_save_manifest_returns_saved(self, client, mock_db):
        r = client.post("/api/manifest", json={
            "user_id": "demo_user",
            "manifest_yaml": VALID_YAML,
        })
        assert r.status_code == 200
        assert r.json() == {"status": "saved"}

    def test_save_manifest_writes_to_firestore(self, client, mock_db):
        client.post("/api/manifest", json={
            "user_id": "demo_user",
            "manifest_yaml": VALID_YAML,
        })
        mock_db.collection.assert_called_with("manifests")

    def test_save_manifest_invalid_yaml_returns_400(self, client):
        r = client.post("/api/manifest", json={
            "user_id": "demo_user",
            "manifest_yaml": "key: [unclosed bracket",
        })
        assert r.status_code == 400
        assert "Invalid YAML" in r.json()["detail"]

    def test_get_manifest_not_found_returns_null(self, client, mock_db):
        mock_doc = MagicMock()
        mock_doc.exists = False
        mock_db.collection.return_value.document.return_value.get.return_value = mock_doc

        r = client.get("/api/manifest?user_id=demo_user")
        assert r.status_code == 200
        assert r.json()["manifest_yaml"] is None

    def test_get_manifest_returns_yaml_when_exists(self, client, mock_db):
        mock_doc = MagicMock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = {"yaml": VALID_YAML}
        mock_db.collection.return_value.document.return_value.get.return_value = mock_doc

        r = client.get("/api/manifest?user_id=demo_user")
        assert r.status_code == 200
        assert r.json()["manifest_yaml"] == VALID_YAML

    def test_get_manifest_default_user_id(self, client, mock_db):
        mock_doc = MagicMock()
        mock_doc.exists = False
        mock_db.collection.return_value.document.return_value.get.return_value = mock_doc

        # Should not raise — default user_id is "demo_user"
        r = client.get("/api/manifest")
        assert r.status_code == 200


# ─── Plan endpoints ───────────────────────────────────────────────────────────

class TestPlanEndpoints:
    def test_decide_action_approve(self, client, mock_db):
        plan_id = "plan-123"
        action_id = "action-456"

        mock_doc = MagicMock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = {
            "proposed_actions": [
                {"id": action_id, "description": "reschedule meeting", "status": "pending_approval"},
            ]
        }
        mock_db.collection.return_value.document.return_value.get.return_value = mock_doc

        r = client.post(
            f"/api/apply-plan/{plan_id}/action/{action_id}",
            json={"decision": "approve"},
        )
        assert r.status_code == 200
        assert r.json()["status"] == "approve"
        assert r.json()["action_id"] == action_id

    def test_decide_action_reject(self, client, mock_db):
        plan_id = "plan-123"
        action_id = "action-789"

        mock_doc = MagicMock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = {
            "proposed_actions": [{"id": action_id, "description": "x", "status": "pending_approval"}]
        }
        mock_db.collection.return_value.document.return_value.get.return_value = mock_doc

        r = client.post(
            f"/api/apply-plan/{plan_id}/action/{action_id}",
            json={"decision": "reject"},
        )
        assert r.status_code == 200
        assert r.json()["status"] == "reject"

    def test_decide_action_plan_not_found_returns_404(self, client, mock_db):
        mock_doc = MagicMock()
        mock_doc.exists = False
        mock_db.collection.return_value.document.return_value.get.return_value = mock_doc

        r = client.post(
            "/api/apply-plan/nonexistent-plan/action/some-action",
            json={"decision": "approve"},
        )
        assert r.status_code == 404
        assert "Plan not found" in r.json()["detail"]

    def test_decide_action_invalid_decision_returns_422(self, client, mock_db):
        r = client.post(
            "/api/apply-plan/plan-1/action/action-1",
            json={"decision": "maybe"},  # not in Literal["approve", "reject"]
        )
        assert r.status_code == 422


# ─── Incoming invite endpoint ─────────────────────────────────────────────────

class TestIncomingInvite:
    def _setup_manifest(self, mock_db, no_before: str = "10:00"):
        mock_doc = MagicMock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = {
            "parsed": {"life": {"schedule": {"no_meetings_before": no_before}}}
        }
        mock_db.collection.return_value.document.return_value.get.return_value = mock_doc

    def test_invite_accepted_when_compliant(self, client, mock_db):
        self._setup_manifest(mock_db, no_before="10:00")

        r = client.post("/api/incoming-invite", json={
            "user_id": "demo_user",
            "title": "Afternoon sync",
            "start_time": "14:00",
            "organizer": "alice",
        })
        assert r.status_code == 200
        assert r.json()["status"] == "accepted"

    def test_invite_declined_when_before_limit(self, client, mock_db):
        self._setup_manifest(mock_db, no_before="10:00")

        with patch("app.services.gemini.generate", return_value="Sorry, can't meet before 10am."):
            r = client.post("/api/incoming-invite", json={
                "user_id": "demo_user",
                "title": "Early standup",
                "start_time": "08:00",
                "organizer": "bob",
            })
        assert r.status_code == 200
        assert r.json()["status"] == "declined"
        assert "reason" in r.json()

    def test_invite_accepted_when_manifest_missing(self, client, mock_db):
        # No manifest doc → defaults to 10:00 and a 14:00 invite should pass
        mock_doc = MagicMock()
        mock_doc.exists = False
        mock_db.collection.return_value.document.return_value.get.return_value = mock_doc

        r = client.post("/api/incoming-invite", json={
            "user_id": "demo_user",
            "title": "Noon call",
            "start_time": "12:00",
            "organizer": "carol",
        })
        assert r.status_code == 200
        assert r.json()["status"] == "accepted"


# ─── Seed reset endpoint ──────────────────────────────────────────────────────

def test_seed_reset_endpoint(client):
    with patch("app.seed_demo_data.seed_all") as mock_seed:
        r = client.post("/api/seed-reset")
    assert r.status_code == 200
    assert r.json() == {"status": "seeded"}
    mock_seed.assert_called_once()
