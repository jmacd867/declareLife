"use client";

import { useEffect, useState } from "react";
import { registerForPushNotifications, notificationPermissionStatus } from "@/lib/notifications";
import { useAuth } from "@/lib/AuthContext";

export default function NotificationPermissionBanner() {
  const [show, setShow] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    const status = notificationPermissionStatus();
    if (status === "default") {
      setShow(true);
    }
  }, []);

  const handleEnable = async () => {
    setShow(false);
    const userId = user?.uid ?? "demo_user";
    await registerForPushNotifications(userId);
  };

  if (!show) return null;

  return (
    <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-[17rem] md:right-auto md:w-[28rem] z-[55] flex items-center gap-4 px-5 py-4 rounded-2xl border border-outline-variant/40 bg-surface-container-high shadow-ambient">
      <span className="material-symbols-outlined text-primary shrink-0" style={{ fontSize: "20px" }}>
        notifications
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-on-surface">Enable push notifications</p>
        <p className="text-xs text-on-surface-variant mt-0.5">
          Get alerts for SLO violations, plan approvals, and your 8 AM briefing.
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => setShow(false)}
          className="text-xs text-on-surface-variant hover:text-on-surface transition-colors px-2 py-1"
        >
          Not now
        </button>
        <button
          onClick={handleEnable}
          className="text-xs font-semibold bg-primary text-on-primary px-3 py-1.5 rounded-lg hover:opacity-90 transition-opacity"
        >
          Enable
        </button>
      </div>
    </div>
  );
}
