"use client";

import { cn } from "@/lib/utils";
import type { ConstraintCard } from "@/lib/types";

const statusConfig = {
  healthy: {
    dotClass: "bg-status-healthy",
    badgeClass: "bg-status-healthy-bg text-status-healthy-text border border-status-healthy-border",
    cardBorderClass: "border-outline-variant/20",
    label: "Healthy",
    pulse: false,
  },
  warning: {
    dotClass: "bg-status-warning status-pulse",
    badgeClass: "bg-status-warning-bg text-status-warning-text border border-status-warning-border",
    cardBorderClass: "border-status-warning-border",
    label: "Warning",
    pulse: true,
  },
  violation: {
    dotClass: "bg-status-violation status-pulse",
    badgeClass: "bg-status-violation-bg text-status-violation-text border border-status-violation-border",
    cardBorderClass: "border-status-violation-border",
    label: "Violation",
    pulse: true,
  },
};

interface Props {
  card: ConstraintCard;
  animating?: boolean;
}

export default function ConstraintCard({ card, animating }: Props) {
  const cfg = statusConfig[card.status] ?? statusConfig.healthy;

  return (
    <div
      className={cn(
        "bg-surface-container-lowest rounded-2xl p-5 border shadow-ambient-sm transition-all duration-700",
        cfg.cardBorderClass,
        animating && "scale-[1.02]"
      )}
    >
      {/* Header row */}
      <div className="flex items-start justify-between mb-4">
        <span className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
          {card.key}
        </span>
        <span className={cn("flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full", cfg.badgeClass)}>
          <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", cfg.dotClass)} />
          {cfg.label}
        </span>
      </div>

      {/* Label */}
      <p className="text-sm font-semibold text-on-surface mb-4 leading-snug">{card.label}</p>

      {/* Desired vs Actual */}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-surface-container-low rounded-lg p-3">
          <p className="text-[9px] font-bold uppercase tracking-widest text-on-surface-variant mb-1">
            Desired
          </p>
          <p className="text-xs font-semibold text-status-healthy font-mono">{card.desired}</p>
        </div>
        <div className="bg-surface-container-low rounded-lg p-3">
          <p className="text-[9px] font-bold uppercase tracking-widest text-on-surface-variant mb-1">
            Actual
          </p>
          <p
            className={cn(
              "text-xs font-semibold font-mono",
              card.status === "healthy"
                ? "text-status-healthy"
                : card.status === "warning"
                ? "text-status-warning"
                : "text-status-violation"
            )}
          >
            {card.actual}
          </p>
        </div>
      </div>
    </div>
  );
}
