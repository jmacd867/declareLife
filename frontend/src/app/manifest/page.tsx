"use client";

import { useState, useCallback } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { yaml } from "@codemirror/lang-yaml";
import { oneDark } from "@codemirror/theme-one-dark";
import { parse } from "yaml";
import { toast } from "sonner";

const API = process.env.NEXT_PUBLIC_API_URL;
const USER_ID = "demo_user";

const DEFAULT_MANIFEST = `life:
  sleep:
    minimum_hours: 7
    bedtime: "23:00"
  schedule:
    no_meetings_before: "10:00"
    max_meetings_per_day: 4
    deep_work_hours: 2
    deep_work_preference: "morning"
  fitness:
    gym_sessions_per_week: 3
    preferred_days: ["tuesday", "thursday", "saturday"]
  focus:
    notification_blackout: true
    pomodoro_blocks: true
`;

export default function ManifestPage() {
  const [code, setCode] = useState(DEFAULT_MANIFEST);
  const [saving, setSaving] = useState(false);
  const [parsed, setParsed] = useState<unknown>(() => parse(DEFAULT_MANIFEST));
  const [parseError, setParseError] = useState<string | null>(null);

  const handleChange = useCallback((value: string) => {
    setCode(value);
    try {
      setParsed(parse(value));
      setParseError(null);
    } catch (e: unknown) {
      if (e instanceof Error) setParseError(e.message);
    }
  }, []);

  const handleSave = async () => {
    if (parseError) {
      toast.error("Fix YAML errors before saving");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API}/api/manifest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: USER_ID, manifest_yaml: code }),
      });
      if (res.ok) {
        toast.success("manifest saved — agent will enforce on next cycle");
      } else {
        toast.error("failed to save manifest");
      }
    } catch {
      toast.error("connection error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-lg font-bold text-white">life.manifest</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            declare desired state — agents enforce it continuously
          </p>
        </div>
        <div className="flex items-center gap-3">
          {parseError && (
            <span className="text-xs text-red-accent border border-red-accent/30 px-2 py-1 rounded">
              ✕ yaml error
            </span>
          )}
          {!parseError && (
            <span className="text-xs text-green-accent border border-green-accent/30 px-2 py-1 rounded">
              ✓ valid yaml
            </span>
          )}
          <button
            onClick={handleSave}
            disabled={saving || !!parseError}
            className="bg-green-accent text-black text-sm font-bold px-5 py-2 rounded-lg hover:bg-green-dim transition disabled:opacity-50"
          >
            {saving ? "saving..." : "save manifest"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 h-[calc(100vh-12rem)]">
        {/* Editor */}
        <div className="flex flex-col">
          <div className="text-[10px] text-gray-500 uppercase tracking-widest mb-2">
            editor
          </div>
          <div className="flex-1 border border-border rounded-lg overflow-hidden">
            <CodeMirror
              value={code}
              height="100%"
              extensions={[yaml()]}
              theme={oneDark}
              onChange={handleChange}
              style={{ height: "100%", fontSize: "13px" }}
            />
          </div>
        </div>

        {/* Parsed visualization */}
        <div className="flex flex-col">
          <div className="text-[10px] text-gray-500 uppercase tracking-widest mb-2">
            parsed constraints
          </div>
          <div className="flex-1 border border-border rounded-lg bg-surface p-4 overflow-auto">
            {parseError ? (
              <div className="text-red-accent text-xs">{parseError}</div>
            ) : (
              <ConstraintTree obj={parsed} depth={0} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ConstraintTree({ obj, depth }: { obj: unknown; depth: number }) {
  if (typeof obj !== "object" || obj === null) {
    return (
      <span className="text-green-accent font-mono text-xs">
        {String(obj)}
      </span>
    );
  }

  return (
    <div className={depth > 0 ? "ml-4 border-l border-border pl-3" : ""}>
      {Object.entries(obj as Record<string, unknown>).map(([key, value]) => (
        <div key={key} className="py-1">
          <span className="text-amber-accent text-xs font-mono">{key}</span>
          {typeof value === "object" && value !== null ? (
            <ConstraintTree obj={value} depth={depth + 1} />
          ) : (
            <>
              <span className="text-gray-500 text-xs mx-1">:</span>
              <span className="text-green-accent text-xs font-mono">{String(value)}</span>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
