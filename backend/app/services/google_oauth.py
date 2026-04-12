"""
google_oauth.py — OAuth2 token storage and refresh for Google APIs.

Setup (run once before demo):
    GET /api/auth/google/start?user_id=<firebase_uid>
    → redirects to Google consent screen
    → callback stores tokens in Firestore users/{user_id}/google_tokens
"""
import os

# Allow the OAuth token response to include extra base scopes (openid, email,
# profile) that Google appends when the user already granted them via Firebase.
# Without this, requests_oauthlib raises "Scope has changed" on exchange_code.
os.environ.setdefault("OAUTHLIB_RELAX_TOKEN_SCOPE", "1")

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
    Returns None if no tokens stored for this user or if refresh fails.
    """
    import functools
    import requests as _requests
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
        scopes=None,  # skip scope validation on refresh — stored token is already authorized
        expiry=expiry,
    )

    if creds.expired and creds.refresh_token:
        try:
            session = _requests.Session()
            # google-auth 2.x: timeout goes on the session, not Request.__init__
            session.request = functools.partial(session.request, timeout=10)
            creds.refresh(Request(session=session))
            store_tokens(user_id, creds)
        except Exception as e:
            print(f"[google_oauth] Token refresh failed for {user_id}: {type(e).__name__}: {e}")
            return None

    return creds


def has_valid_tokens(user_id: str) -> bool:
    """Check if user has stored tokens in Firestore (fast check, no refresh attempt)."""
    try:
        db = get_db()
        doc = db.collection("users").document(user_id).collection("google_tokens").document("primary").get()
        return doc.exists
    except Exception:
        return False
