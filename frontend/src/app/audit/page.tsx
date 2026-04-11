"use client";

import { useState, useEffect } from "react";
import { collection, onSnapshot, query, orderBy, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { cn, formatTimestamp, confidenceColor } from "@/lib/utils";
import type { AuditEntry, AgentName } from "@/lib/types";

const USER_ID = "demo_user";

const agentColors: Record<AgentName, string> = {
  monitoring: "text-blue-accent border-blue-400/30 bg-blue-400/10",
  drift: "text-amber-accent border-amber-accent/30 bg-amber-accent/10",
  remediation: "text-green-accent border-green-accent/30 bg-green-accent/10",
  orchestrator: "text-purple-400 border-purple-400/30 bg-purple-400/10",
};

const statusColors: Record<string, string> = {
  pending: "text-gray-400",
  approved: "text-amber-accent",
  executed: "text-green-accent",
  rejected: "text-red-accent",
};

export default function AuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [filterAgent, setFilterAgent] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  useEffect(() => {
    const q = query(
      collection(db, "audit_trail"),
      where("userId", "==", USER_ID),
      orderBy("timestamp", "desc")
    );
    const unsub = onSnapshot(q, (snap) => {
      setEntries(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditEntry)));
    });
    return unsub;
  }, []);

  const filtered = entries.filter((e) => {
    if (filterAgent !== "all" && e.agent !== filterAgent) return false;
    if (filterStatus !== "all" && e.status !== filterStatus) return false;
    return true;
  });

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-lg font-bold text-white">audit trail</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            {filtered.length} entries — every agent action logged with full reasoning
          </p>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3">
          <select
            value={filterAgent}
            onChange={(e) => setFilterAgent(e.target.value)}
            className="bg-surface border border-border text-xs text-gray-300 rounded px-2 py-1.5 focus:outline-none focus:border-green-accent/40"
          >
            <option value="all">all agents</option>
            <option value="monitoring">monitoring</option>
            <option value="drift">drift</option>
            <option value="remediation">remediation</option>
            <option value="orchestrator">orchestrator</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-surface border border-border text-xs text-gray-300 rounded px-2 py-1.5 focus:outline-none focus:border-green-accent/40"
          >
            <option value="all">all statuses</option>
            <option value="pending">pending</option>
            <option value="approved">approved</option>
            <option value="executed">executed</option>
            <option value="rejected">rejected</option>
          </select>
        </div>
      </div>

      <div className="space-y-2">
        {filtered.length === 0 && (
          <div className="text-center text-gray-600 text-xs py-16 border border-border rounded-lg">
            no audit entries yet — run the agent to generate activity
          </div>
        )}
        {filtered.map((entry) => (
          <div
            key={entry.id}
            className="border border-border bg-surface rounded-lg overflow-hidden"
          >
            <div
              className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-background transition"
              onClick={() => toggleExpand(entry.id)}
            >
              <span className="text-xs text-gray-500 tabular-nums w-24 shrink-0">
                {formatTimestamp(entry.timestamp)}
              </span>
              <span
                className={cn(
                  "text-[10px] font-bold border px-2 py-0.5 rounded shrink-0",
                  agentColors[entry.agent]
                )}
              >
                {entry.agent}
              </span>
              <span className="text-xs text-gray-300 flex-1">{entry.description}</span>
              <span className="text-xs text-amber-accent font-mono shrink-0">
                {entry.tool_called}()
              </span>
              <span className={cn("text-xs font-bold shrink-0", statusColors[entry.status])}>
                {entry.status}
              </span>
              <span className={cn("text-xs shrink-0", confidenceColor(entry.confidence))}>
                {Math.round(entry.confidence * 100)}%
              </span>
              <span className="text-gray-600 text-xs">
                {expanded.has(entry.id) ? "▲" : "▼"}
              </span>
            </div>

            {expanded.has(entry.id) && (
              <div className="px-4 pb-4 border-t border-border space-y-3 animate-fade-in">
                <div>
                  <div className="text-[10px] text-gray-500 uppercase tracking-widest mb-1 mt-3">
                    gemini reasoning
                  </div>
                  <div className="bg-background rounded p-3 text-xs text-gray-300 leading-relaxed">
                    {entry.reasoning || "No reasoning captured."}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[10px] text-gray-500 uppercase tracking-widest mb-1">
                      tool params
                    </div>
                    <pre className="bg-background rounded p-2 text-xs text-amber-accent overflow-auto">
                      {JSON.stringify(entry.tool_params, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <div className="text-[10px] text-gray-500 uppercase tracking-widest mb-1">
                      tool result
                    </div>
                    <pre className="bg-background rounded p-2 text-xs text-green-accent overflow-auto">
                      {JSON.stringify(entry.tool_result, null, 2)}
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
