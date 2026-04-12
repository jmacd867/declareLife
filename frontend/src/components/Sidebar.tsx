"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "firebase/auth";
import { cn } from "@/lib/utils";
import { useTheme } from "@/lib/ThemeContext";
import { useAuth } from "@/lib/AuthContext";
<<<<<<< HEAD
import { auth } from "@/lib/firebase";
=======
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";

const HIDDEN_PATHS = ["/login"];
>>>>>>> 5ef177be3b90c76d6823fe1754fed1bc1082fd1d

const navLinks = [
  { href: "/", icon: "dashboard", label: "Dashboard" },
  { href: "/schedule", icon: "calendar_month", label: "Schedule" },
  { href: "/manifest", icon: "auto_awesome", label: "Manifest" },
  { href: "/audit", icon: "gavel", label: "Audit Trail" },
  { href: "/settings", icon: "settings", label: "Settings" },
];

const HIDDEN_PATHS = ["/login"];

export default function Sidebar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();

  if (HIDDEN_PATHS.includes(pathname)) return null;

  return (
    <>
    {/* Desktop sidebar */}
    <aside className="hidden md:flex h-full w-64 fixed left-0 top-0 bg-surface-container-lowest/80 backdrop-blur-md flex-col p-6 gap-8 border-r border-outline-variant/20 z-50">
      {/* Brand */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-primary to-primary-container flex items-center justify-center shadow-primary-glow shrink-0">
          <span className="material-symbols-outlined text-on-primary" style={{ fontSize: "20px" }}>
            auto_awesome
          </span>
        </div>
        <div>
          <h1 className="text-base font-bold tracking-tighter text-on-surface leading-tight">
            declare{" "}
            <span className="text-primary">{"{ life }"}</span>
          </h1>
          <p className="text-[10px] uppercase tracking-widest font-semibold text-primary mt-0.5">
            System Active
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 flex flex-col gap-1">
        {navLinks.map(({ href, icon, label }) => {
          const isActive = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200",
                isActive
                  ? "bg-primary-fixed text-on-primary-fixed font-semibold"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              )}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: "20px", fontVariationSettings: "'FILL' 0, 'wght' 400" }}
              >
                {icon}
              </span>
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Dark mode toggle + session info */}
      <div className="pt-4 border-t border-outline-variant/20 space-y-4">
        {/* Theme toggle */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-on-surface-variant">
            {theme === "dark" ? "Dark mode" : "Light mode"}
          </span>
          <button
            onClick={toggleTheme}
            className={cn(
              "relative w-11 h-6 rounded-full border-2 border-transparent transition-colors duration-300 focus:outline-none",
              theme === "dark" ? "bg-primary" : "bg-surface-container-high"
            )}
            aria-label="Toggle dark mode"
          >
            <span
              className={cn(
                "absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-300",
                theme === "dark" ? "translate-x-5" : "translate-x-0"
              )}
            />
          </button>
        </div>

        {/* Session info + sign out */}
        <div className="flex items-center gap-3">
          {user?.photoURL ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.photoURL}
              alt={user.displayName ?? "User"}
              className="w-8 h-8 rounded-full shrink-0 object-cover"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-primary-fixed flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-on-primary-fixed" style={{ fontSize: "16px" }}>
                person
              </span>
            </div>
          )}
          <div className="overflow-hidden flex-1 min-w-0">
            <p className="text-xs font-semibold text-on-surface truncate">
              {user?.displayName ?? "Demo Session"}
            </p>
            <p className="text-[10px] text-on-surface-variant truncate">
              {user?.email ?? "demo@declarelife.io"}
            </p>
          </div>
          <button
            onClick={() => signOut(auth)}
            title="Sign out"
            className="text-on-surface-variant hover:text-on-surface transition-colors shrink-0"
          >
            <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>
              logout
            </span>
          </button>
        </div>
      </div>
    </aside>

    {/* Mobile bottom nav */}
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-surface-container-lowest/95 backdrop-blur-md border-t border-outline-variant/20 flex items-center justify-around px-2 py-2">
      {navLinks.map(({ href, icon, label }) => {
        const isActive = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl transition-all duration-200 min-w-0",
              isActive ? "text-primary" : "text-on-surface-variant"
            )}
          >
            <span
              className="material-symbols-outlined"
              style={{
                fontSize: "22px",
                fontVariationSettings: isActive ? "'FILL' 1, 'wght' 500" : "'FILL' 0, 'wght' 400",
              }}
            >
              {icon}
            </span>
            <span className={cn("text-[10px] font-semibold tracking-wide", isActive ? "text-primary" : "text-on-surface-variant")}>
              {label}
            </span>
          </Link>
        );
      })}
    </nav>
    </>
  );
}
