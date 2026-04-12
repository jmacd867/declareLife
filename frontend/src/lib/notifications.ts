import { doc, setDoc } from "firebase/firestore";
import { db, getFirebaseMessaging } from "@/lib/firebase";

const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY!;

/**
 * Request notification permission, get FCM token, and save it to Firestore.
 * Returns the token string, or null if permission was denied or unsupported.
 */
export async function registerForPushNotifications(userId: string): Promise<string | null> {
  if (typeof window === "undefined") return null;

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return null;

  const messaging = await getFirebaseMessaging();
  if (!messaging) return null;

  const { getToken } = await import("firebase/messaging");
  const token = await getToken(messaging, { vapidKey: VAPID_KEY });
  if (!token) return null;

  await setDoc(doc(db, "fcm_tokens", userId), {
    token,
    userId,
    updatedAt: new Date().toISOString(),
    platform: navigator.userAgent,
  });

  return token;
}

/**
 * Returns whether the user has already granted notification permission.
 */
export function notificationPermissionStatus(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}
