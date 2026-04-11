"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const navLinks = [
  { href: "/", icon: "dashboard", label: "Dashboard" },
  { href: "/manifest", icon: "auto_awesome", label: "Manifest" },
  { href: "/audit", icon: "gavel", label: "Audit Trail" },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="h-full w-64 fixed left-0 top-0 bg-white/80 backdrop-blur-md flex flex-col p-6 gap-8 border-r border-outline-variant/30 z-50">
      {/* Brand */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-primary to-primary-container flex items-center justify-center shadow-primary-glow shrink-0">
          <span className="material-symbols-outlined text-white" style={{ fontSize: "20px" }}>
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
                  ? "bg-primary-fixed text-primary font-semibold"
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

      {/* Session info */}
      <div className="pt-4 border-t border-outline-variant/30">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-primary-fixed flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-primary" style={{ fontSize: "16px" }}>
              person
            </span>
          </div>
          <div className="overflow-hidden">
            <p className="text-xs font-semibold text-on-surface truncate">Demo Session</p>
            <p className="text-[10px] text-on-surface-variant truncate">demo@declarelife.io</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
