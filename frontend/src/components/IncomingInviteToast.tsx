"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { IncomingInvite } from "@/lib/types";

interface Props {
  invite: IncomingInvite | null;
  onDismiss: () => void;
}

export default function IncomingInviteToast({ invite, onDismiss }: Props) {
  const [agentStatus, setAgentStatus] = useState<"evaluating" | "declined" | null>(null);

  useEffect(() => {
    if (!invite) {
      setAgentStatus(null);
      return;
    }
    const t1 = setTimeout(() => setAgentStatus("evaluating"), 500);
    const t2 = setTimeout(() => setAgentStatus("declined"), 2500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [invite]);

  if (!invite) return null;

  return (
    <div className="fixed top-4 right-4 z-50 w-96 animate-slide-up">
      <div className="bg-surface border border-amber-accent/30 rounded-xl p-4 shadow-2xl">
        <div className="flex items-start justify-between mb-2">
          <div className="text-xs text-amber-accent font-bold uppercase tracking-widest">
            incoming invite
          </div>
          <button onClick={onDismiss} className="text-gray-500 hover:text-white text-sm">
            ✕
          </button>
        </div>
        <div className="text-sm font-semibold text-white mb-1">{invite.title}</div>
        <div className="text-xs text-gray-400 mb-3">
          {invite.start_time} · from {invite.organizer}
        </div>

        <div className="border-t border-border pt-3">
          {agentStatus === "evaluating" && (
            <div className="flex items-center gap-2 text-xs text-amber-accent">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-accent status-pulse" />
              agent evaluating against manifest...
            </div>
          )}
          {agentStatus === "declined" && (
            <div
              className={cn(
                "bg-red-accent/10 border border-red-accent/30 rounded-lg p-3"
              )}
            >
              <div className="text-xs text-red-accent font-bold mb-1">
                ✕ auto-declined by agent
              </div>
              <div className="text-xs text-gray-400">
                Your life infrastructure policy requires no meetings before 10:00am.
                Next available slot: <span className="text-white">10:00am same day</span>.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
