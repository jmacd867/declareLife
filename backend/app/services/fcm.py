"""
FCM push notification helper.
Reads the FCM token for a user from Firestore fcm_tokens/{user_id}
and sends a push via firebase-admin messaging.
"""
from __future__ import annotations
import logging
from firebase_admin import messaging
from app.services.firebase import get_db

logger = logging.getLogger(__name__)


def send_push(user_id: str, title: str, body: str, data: dict[str, str] | None = None) -> bool | str:
    """
    Send a push notification to user_id.
    Returns True if sent successfully, False if no token, or an error string if send failed.
    data values must all be strings (FCM requirement).
    """
    db = get_db()
    token_doc = db.collection("fcm_tokens").document(user_id).get()
    if not token_doc.exists:
        logger.info("No FCM token for user %s — skipping push", user_id)
        return False

    token = token_doc.to_dict().get("token")
    if not token:
        return False

    message = messaging.Message(
        notification=messaging.Notification(title=title, body=body),
        data=data or {},
        token=token,
        webpush=messaging.WebpushConfig(
            notification=messaging.WebpushNotification(
                icon="/icons/icon-192.png",
                badge="/icons/icon-192.png",
            ),
            fcm_options=messaging.WebpushFCMOptions(link="https://declarelife-production.up.railway.app/"),
        ),
    )

    try:
        messaging.send(message)
        logger.info("Push sent to %s: %s", user_id, title)
        return True
    except Exception as e:
        logger.error("FCM send failed for %s: %s", user_id, e)
        return str(e)
