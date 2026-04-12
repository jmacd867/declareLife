"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { getFirebaseMessaging } from "@/lib/firebase";

export default function PushNotificationListener() {
  useEffect(() => {
    let unsubscribe: (() => void) | null = null;

    getFirebaseMessaging().then(async (messaging) => {
      if (!messaging) return;
      const { onMessage } = await import("firebase/messaging");

      unsubscribe = onMessage(messaging, (payload) => {
        const title = payload.notification?.title ?? payload.data?.title ?? "declare { life }";
        const body = payload.notification?.body ?? payload.data?.body ?? "";
        const data = payload.data ?? {};

        if (data.plan_id) {
          // Plan ready — show actionable toast
          toast(title, {
            description: body,
            duration: 8000,
            icon: (
              <span
                className="material-symbols-outlined text-primary"
                style={{ fontSize: "18px" }}
              >
                bolt
              </span>
            ),
            action: {
              label: "Review",
              onClick: () => {
                // Scroll to top / focus dashboard — plan modal appears via Firestore onSnapshot
                window.scrollTo({ top: 0, behavior: "smooth" });
              },
            },
          });
        } else {
          // Generic notification
          toast(title, {
            description: body,
            duration: 6000,
            icon: (
              <span
                className="material-symbols-outlined text-primary"
                style={{ fontSize: "18px" }}
              >
                notifications
              </span>
            ),
          });
        }
      });
    });

    return () => { unsubscribe?.(); };
  }, []);

  return null;
}
