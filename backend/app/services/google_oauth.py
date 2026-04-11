"""
google_oauth.py — OAuth2 token storage and refresh for Google APIs.

Setup (run once before demo):
    GET /api/auth/google/start?user_id=user_1
    → redirects to Google consent screen
    → callback stores tokens in Firestore users/{user_id}/google_tokens
"""
import os
from datetime import datetime, timezone

from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from google_auth_oauthlib.flow import Flow

from app.services.firebase import get_db

SCOPES = [
    "https://www.googleapis.com/auth/calendar",
]

REDIRECT_URI = os.getenv("GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback")


def _client_config() -> dict:
    return {
        "web": {
            "client_id": os.getenv("GOOGLE_CLIENT_ID"),
            "client_secret": os.getenv("GOOGLE_CLIENT_SECRET"),
            "redirect_uris": [REDIRECT_URI],
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
        }
    }


def get_auth_url(user_id: str) -> str:
    """Generate the Google OAuth consent URL. Pass user_id as state."""
    flow = Flow.from_client_config(_client_config(), scopes=SCOPES, redirect_uri=REDIRECT_URI)
    auth_url, _ = flow.authorization_url(
        access_type="offline",
        include_granted_scopes="true",
        prompt="consent",
        state=user_id,
    )
    return auth_url


def exchange_code(code: str, user_id: str) -> Credentials:
    """Exchange auth code for credentials and store in Firestore."""
    flow = Flow.from_client_config(_client_config(), scopes=SCOPES, redirect_uri=REDIRECT_URI, state=user_id)
    flow.fetch_token(code=code)
    creds = flow.credentials
    store_tokens(user_id, creds)
    return creds


def store_tokens(user_id: str, creds: Credentials):
    """Persist credentials to Firestore users/{user_id}/google_tokens."""
    db = get_db()
    db.collection("users").document(user_id).collection("google_tokens").document("primary").set({
        "access_token": creds.token,
        "refresh_token": creds.refresh_token,
        "expiry": creds.expiry.isoformat() if creds.expiry else None,
        "token_uri": creds.token_uri,
        "client_id": creds.client_id,
        "client_secret": creds.client_secret,
        "scopes": list(creds.scopes or SCOPES),
    })


def get_credentials(user_id: str) -> Credentials | None:
    """
    Load credentials from Firestore. Refresh if expired.
    Returns None if no tokens stored for this user.
    """
    db = get_db()
    doc = db.collection("users").document(user_id).collection("google_tokens").document("primary").get()
    if not doc.exists:
        return None

    data = doc.to_dict()
    expiry = datetime.fromisoformat(data["expiry"]) if data.get("expiry") else None

    creds = Credentials(
        token=data["access_token"],
        refresh_token=data["refresh_token"],
        token_uri=data["token_uri"],
        client_id=data["client_id"],
        client_secret=data["client_secret"],
        scopes=data.get("scopes", SCOPES),
        expiry=expiry,
    )

    if creds.expired and creds.refresh_token:
        creds.refresh(Request())
        store_tokens(user_id, creds)

    return creds


def has_valid_tokens(user_id: str) -> bool:
    """Check if user has stored (and refreshable) tokens."""
    try:
        creds = get_credentials(user_id)
        return creds is not None
    except Exception:
        return False
