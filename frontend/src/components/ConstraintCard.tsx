"use client";

import { cn } from "@/lib/utils";
import type { ConstraintCard } from "@/lib/types";

const statusConfig = {
  healthy: {
    border: "border-green-accent/30",
    badge: "bg-green-accent/10 text-green-accent border-green-accent/30",
    dot: "bg-green-accent",
    label: "HEALTHY",
    glow: "shadow-[0_0_15px_rgba(0,255,136,0.08)]",
  },
  warning: {
    border: "border-amber-accent/30",
    badge: "bg-amber-accent/10 text-amber-accent border-amber-accent/30",
    dot: "bg-amber-accent",
    label: "WARNING",
    glow: "shadow-[0_0_15px_rgba(255,184,0,0.08)]",
  },
  violation: {
    border: "border-red-accent/30",
    badge: "bg-red-accent/10 text-red-accent border-red-accent/30",
    dot: "bg-red-accent",
    label: "VIOLATION",
    glow: "shadow-[0_0_15px_rgba(255,59,59,0.08)]",
  },
};

interface Props {
  card: ConstraintCard;
  animating?: boolean;
}

export default function ConstraintCard({ card, animating }: Props) {
  const cfg = statusConfig[card.status];

  return (
    <div
      className={cn(
        "bg-surface border rounded-lg p-4 transition-all duration-700",
        cfg.border,
        cfg.glow,
        animating && "scale-[1.02]"
      )}
    >
      <div className="flex items-start justify-between mb-3">
        <span className="text-xs text-gray-500 uppercase tracking-widest">
          {card.key}
        </span>
        <span
          className={cn(
            "text-[10px] font-bold border px-2 py-0.5 rounded flex items-center gap-1.5",
            cfg.badge
          )}
        >
          <span
            className={cn(
              "w-1.5 h-1.5 rounded-full",
              cfg.dot,
              card.status !== "healthy" && "status-pulse"
            )}
          />
          {cfg.label}
        </span>
      </div>

      <div className="space-y-2">
        <div className="text-base font-semibold text-white">{card.label}</div>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <div className="bg-background rounded p-2">
            <div className="text-[10px] text-gray-500 mb-1">DESIRED</div>
            <div className="text-sm text-green-accent font-mono">{card.desired}</div>
          </div>
          <div className="bg-background rounded p-2">
            <div className="text-[10px] text-gray-500 mb-1">ACTUAL</div>
            <div
              className={cn(
                "text-sm font-mono",
                card.status === "healthy"
                  ? "text-green-accent"
                  : card.status === "warning"
                  ? "text-amber-accent"
                  : "text-red-accent"
              )}
            >
              {card.actual}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
