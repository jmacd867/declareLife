"use client";

import { useEffect, useRef } from "react";
import { cn, formatTimestamp } from "@/lib/utils";
import type { AuditEntry } from "@/lib/types";

const agentColors: Record<string, string> = {
  monitoring: "text-blue-accent border-blue-accent/30 bg-blue-accent/10",
  drift: "text-amber-accent border-amber-accent/30 bg-amber-accent/10",
  remediation: "text-green-accent border-green-accent/30 bg-green-accent/10",
  orchestrator: "text-purple-400 border-purple-400/30 bg-purple-400/10",
};

const statusIcons: Record<string, string> = {
  pending: "○",
  approved: "◎",
  executed: "●",
  rejected: "✕",
};

const statusColors: Record<string, string> = {
  pending: "text-gray-400",
  approved: "text-amber-accent",
  executed: "text-green-accent",
  rejected: "text-red-accent",
};

interface Props {
  entries: AuditEntry[];
  isStreaming?: boolean;
}

export default function AgentFeed({ entries, isStreaming }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [entries]);

  return (
    <div className="bg-surface border border-border rounded-lg flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border">
        <span className="text-xs text-gray-400 uppercase tracking-widest">agent feed</span>
        {isStreaming && (
          <span className="flex items-center gap-1.5 text-xs text-green-accent">
            <span className="w-1.5 h-1.5 rounded-full bg-green-accent status-pulse" />
            streaming
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1 max-h-64">
        {entries.length === 0 ? (
          <div className="text-center text-gray-600 text-xs py-8 cursor-blink">
            waiting for agent activity
          </div>
        ) : (
          entries.slice(-50).map((entry) => (
            <div
              key={entry.id}
              className="flex items-start gap-2 text-xs animate-fade-in font-mono"
            >
              <span className="text-gray-600 tabular-nums shrink-0 pt-0.5">
                {formatTimestamp(entry.timestamp)}
              </span>
              <span
                className={cn(
                  "border rounded px-1.5 py-0.5 text-[10px] font-bold uppercase shrink-0",
                  agentColors[entry.agent] ?? "text-gray-400"
                )}
              >
                {entry.agent}
              </span>
              <span className="text-gray-300 flex-1 leading-relaxed">
                {entry.description}
              </span>
              <span
                className={cn(
                  "shrink-0 font-bold",
                  statusColors[entry.status]
                )}
              >
                {statusIcons[entry.status]}
              </span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
