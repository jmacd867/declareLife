"use client";

import { useTheme } from "@/lib/ThemeContext";
import { useAuth } from "@/lib/AuthContext";
import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";
import { registerForPushNotifications, notificationPermissionStatus } from "@/lib/notifications";

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const isDark = theme === "dark";

  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">("default");
  const [notifRegistering, setNotifRegistering] = useState(false);
  const [notifResult, setNotifResult] = useState<"success" | "failed" | null>(null);

  useEffect(() => {
    setNotifPermission(notificationPermissionStatus());
  }, []);

  const handleEnableNotifications = async () => {
    setNotifRegistering(true);
    setNotifResult(null);
    const userId = user?.uid ?? "demo_user";
    const token = await registerForPushNotifications(userId);
    setNotifPermission(notificationPermissionStatus());
    setNotifResult(token ? "success" : "failed");
    setNotifRegistering(false);
  };

  return (
    <main className="pt-8 pb-16 px-4 md:px-12 min-h-screen">
      {/* Page header */}
      <div className="mb-10">
        <span className="text-xs font-bold uppercase tracking-widest text-primary mb-3 block">
          Preferences
        </span>
        <h1 className="text-4xl font-extrabold tracking-tighter text-on-surface leading-none mb-2">
          Settings
        </h1>
        <p className="text-base text-on-surface-variant">
          Configure your declare &#123; life &#125; experience.
        </p>
      </div>

      <div className="max-w-2xl space-y-6">
        {/* Account card */}
        <div className="bg-surface-container-lowest rounded-3xl border border-outline-variant/20 shadow-ambient overflow-hidden">
          <div className="px-5 md:px-8 py-5 border-b border-surface-container">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
              Account
            </p>
          </div>

          <div className="px-5 md:px-8 py-6 flex items-center gap-4">
            {user?.photoURL ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.photoURL}
                alt={user.displayName ?? "User"}
                className="w-12 h-12 rounded-full shrink-0 object-cover"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-primary-fixed flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-on-primary-fixed" style={{ fontSize: "22px" }}>
                  person
                </span>
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-on-surface truncate">
                {user?.displayName ?? "Demo Session"}
              </p>
              <p className="text-xs text-on-surface-variant truncate">
                {user?.email ?? "demo@declarelife.io"}
              </p>
            </div>
            <button
              onClick={() => signOut(auth)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-sm font-medium text-on-surface-variant hover:text-on-surface transition-all shrink-0"
            >
              <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>logout</span>
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>

        {/* Appearance card */}
        <div className="bg-surface-container-lowest rounded-3xl border border-outline-variant/20 shadow-ambient overflow-hidden">
          <div className="px-5 md:px-8 py-5 border-b border-surface-container">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
              Appearance
            </p>
          </div>

          {/* Dark mode row */}
          <div className="px-5 md:px-8 py-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center">
                <span
                  className="material-symbols-outlined text-on-surface-variant"
                  style={{ fontSize: "20px" }}
                >
                  {isDark ? "dark_mode" : "light_mode"}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-on-surface">Dark Mode</p>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  {isDark ? "Currently using dark theme" : "Currently using light theme"}
                </p>
              </div>
            </div>

          </div>

          {/* Theme preview */}
          <div className="px-5 md:px-8 pb-6">
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => !isDark || toggleTheme()}
                className={cn(
                  "rounded-2xl p-4 border-2 text-left transition-all",
                  !isDark
                    ? "border-primary bg-primary-fixed/30"
                    : "border-outline-variant/20 bg-surface-container hover:border-outline-variant/40"
                )}
              >
                <div className="w-full h-12 rounded-lg bg-white border border-outline-variant/30 mb-3 flex items-end p-2">
                  <div className="w-3/4 h-1.5 bg-surface-container-high rounded-full" />
                </div>
                <p className={cn("text-xs font-semibold", !isDark ? "text-primary" : "text-on-surface-variant")}>
                  Light
                </p>
              </button>

              <button
                onClick={() => isDark || toggleTheme()}
                className={cn(
                  "rounded-2xl p-4 border-2 text-left transition-all",
                  isDark
                    ? "border-primary bg-primary-fixed/30"
                    : "border-outline-variant/20 bg-surface-container hover:border-outline-variant/40"
                )}
              >
                <div
                  className="w-full h-12 rounded-lg mb-3 flex items-end p-2"
                  style={{ backgroundColor: "#1c2333", border: "1px solid #2e3a50" }}
                >
                  <div className="w-3/4 h-1.5 rounded-full" style={{ backgroundColor: "#2c3450" }} />
                </div>
                <p className={cn("text-xs font-semibold", isDark ? "text-primary" : "text-on-surface-variant")}>
                  Dark
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* Notifications card */}
        <div className="bg-surface-container-lowest rounded-3xl border border-outline-variant/20 shadow-ambient overflow-hidden">
          <div className="px-5 md:px-8 py-5 border-b border-surface-container">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
              Notifications
            </p>
          </div>

          <div className="px-5 md:px-8 py-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: "20px" }}>
                  notifications
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-on-surface">Push Notifications</p>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  {notifPermission === "granted"
                    ? "Permission granted"
                    : notifPermission === "denied"
                    ? "Blocked by browser — update site settings to allow"
                    : notifPermission === "unsupported"
                    ? "Not supported in this browser"
                    : "Not yet enabled"}
                </p>
                {notifResult === "success" && (
                  <p className="text-xs text-status-healthy-text mt-1 font-semibold">Token registered successfully</p>
                )}
                {notifResult === "failed" && (
                  <p className="text-xs text-error mt-1 font-semibold">Registration failed — check browser permission</p>
                )}
              </div>
            </div>

            {notifPermission !== "denied" && notifPermission !== "unsupported" && (
              <button
                onClick={handleEnableNotifications}
                disabled={notifRegistering}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all shrink-0",
                  notifPermission === "granted"
                    ? "bg-surface-container hover:bg-surface-container-high text-on-surface-variant"
                    : "bg-primary text-on-primary hover:opacity-90",
                  notifRegistering && "opacity-50 cursor-default"
                )}
              >
                {notifRegistering ? (
                  <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" strokeDasharray="14 42" />
                  </svg>
                ) : (
                  <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>
                    {notifPermission === "granted" ? "refresh" : "notifications_active"}
                  </span>
                )}
                {notifPermission === "granted" ? "Re-register" : "Enable"}
              </button>
            )}
          </div>
        </div>

        {/* System info card */}
        <div className="bg-surface-container-lowest rounded-3xl border border-outline-variant/20 shadow-ambient overflow-hidden">
          <div className="px-5 md:px-8 py-5 border-b border-surface-container">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
              System
            </p>
          </div>

          <div className="px-5 md:px-8 py-6 space-y-4">
            {[
              { label: "Version", value: "v0.1.0" },
              { label: "Environment", value: "demo" },
              { label: "Backend API", value: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000" },
              { label: "Theme", value: isDark ? "Dark" : "Light" },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-center justify-between py-1">
                <span className="text-sm text-on-surface-variant">{label}</span>
                <span className="text-sm font-mono font-semibold text-on-surface">{value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* About card */}
        <div className="bg-primary rounded-3xl p-8 relative overflow-hidden shadow-primary-glow">
          <div className="relative z-10">
            <p className="text-[10px] uppercase tracking-widest font-bold text-on-primary/60 mb-2">
              About
            </p>
            <h3 className="text-lg font-bold text-on-primary mb-2">declare &#123; life &#125;</h3>
            <p className="text-sm text-on-primary/80 leading-relaxed max-w-sm">
              Infrastructure-as-code for your personal operating system. Declare desired state,
              let agents enforce it.
            </p>
          </div>
          <div className="absolute -right-8 -bottom-8 w-40 h-40 bg-white/10 rounded-full blur-3xl" />
        </div>
      </div>
    </main>
  );
}
