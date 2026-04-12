"use client";

import { useState, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";
import dynamic from "next/dynamic";
import { yaml } from "@codemirror/lang-yaml";
import { oneDark } from "@codemirror/theme-one-dark";

const CodeMirror = dynamic(() => import("@uiw/react-codemirror"), { ssr: false });
import { parse } from "yaml";
import { toast } from "sonner";
import { useTheme } from "@/lib/ThemeContext";
import { useAuth } from "@/lib/AuthContext";

const API = process.env.NEXT_PUBLIC_API_URL;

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
  const { theme } = useTheme();
  const { user } = useAuth();
  const userId = user?.uid ?? "demo_user";
  const [code, setCode] = useState(DEFAULT_MANIFEST);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [parsed, setParsed] = useState<unknown>(() => parse(DEFAULT_MANIFEST));
  const [parseError, setParseError] = useState<string | null>(null);

  // Load saved manifest from backend on mount
  useEffect(() => {
    fetch(`${API}/api/manifest?user_id=${userId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.manifest_yaml) {
          setCode(data.manifest_yaml);
          try {
            setParsed(parse(data.manifest_yaml));
          } catch {
            // keep default parsed state if saved yaml is somehow unparseable
          }
        }
      })
      .catch(() => {
        // network error — keep defaults
      })
      .finally(() => setLoading(false));
  }, []);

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
        body: JSON.stringify({ user_id: userId, manifest_yaml: code }),
      });
      if (res.ok) {
        toast.success("Manifest saved — agent will enforce on next cycle");
      } else {
        toast.error("Failed to save manifest");
      }
    } catch {
      toast.error("Connection error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="pt-8 pb-16 px-4 md:px-12 min-h-screen">
      {/* Page header */}
      <div className="mb-8">
        <span className="text-xs font-bold uppercase tracking-widest text-primary mb-3 block">
          Declarative Configuration
        </span>
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-4xl font-extrabold tracking-tighter text-on-surface leading-none mb-2">
              life.manifest
            </h1>
            <p className="text-base text-on-surface-variant">
              Declare desired state — agents enforce it continuously.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {parseError ? (
              <span className="flex items-center gap-1.5 text-xs font-semibold text-status-violation bg-status-violation-bg border border-status-violation-border px-3 py-1.5 rounded-full">
                <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>error</span>
                YAML Error
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs font-semibold text-status-healthy bg-status-healthy-bg border border-status-healthy-border px-3 py-1.5 rounded-full">
                <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>check_circle</span>
                Valid YAML
              </span>
            )}
            <button
              onClick={handleSave}
              disabled={saving || !!parseError}
              className={cn(
                "flex items-center gap-2 text-sm font-semibold rounded-full px-5 py-2.5 transition-all duration-200 tracking-wide select-none",
                saving || !!parseError
                  ? "bg-surface-container text-on-surface-variant cursor-default"
                  : "bg-on-surface text-background hover:opacity-80 active:scale-[0.97]"
              )}
            >
              {saving ? (
                <>
                  <svg className="animate-spin h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="14 42" />
                  </svg>
                  Saving…
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>save</span>
                  Save Manifest
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Editor + parsed view */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:h-[calc(100vh-14rem)]">
        {/* Editor panel */}
        <div className="flex flex-col">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">
            Editor
          </p>
          <div className="h-72 md:flex-1 rounded-3xl overflow-hidden border border-outline-variant/15 shadow-ambient relative">
            {loading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-surface-container-lowest/80">
                <span className="text-xs text-on-surface-variant">Loading manifest...</span>
              </div>
            )}
            <CodeMirror
              value={code}
              height="100%"
              extensions={[yaml()]}
              onChange={handleChange}
              style={{ height: "100%", fontSize: "13px" }}
              theme={theme === "dark" ? oneDark : "light"}
              basicSetup={{
                lineNumbers: true,
                foldGutter: true,
                highlightActiveLine: true,
              }}
            />
          </div>
        </div>

        {/* Parsed visualization panel */}
        <div className="flex flex-col">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">
            Parsed Constraints
          </p>
          <div className="h-72 md:flex-1 rounded-3xl border border-outline-variant/15 shadow-ambient bg-surface-container-lowest p-6 overflow-auto">
            {parseError ? (
              <div className="flex items-start gap-3 text-sm text-status-violation">
                <span className="material-symbols-outlined shrink-0" style={{ fontSize: "18px" }}>error</span>
                <span className="font-mono text-xs leading-relaxed">{parseError}</span>
              </div>
            ) : (
              <ConstraintTree obj={parsed} depth={0} />
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

function ConstraintTree({ obj, depth }: { obj: unknown; depth: number }) {
  if (typeof obj !== "object" || obj === null) {
    return (
      <span className="text-status-healthy font-mono text-xs font-semibold">{String(obj)}</span>
    );
  }

  return (
    <div className={depth > 0 ? "ml-5 border-l-2 border-surface-container pl-4 mt-1" : ""}>
      {Object.entries(obj as Record<string, unknown>).map(([key, value]) => (
        <div key={key} className="py-1.5">
          <span className="text-secondary text-xs font-semibold font-mono">{key}</span>
          {typeof value === "object" && value !== null ? (
            <ConstraintTree obj={value} depth={depth + 1} />
          ) : (
            <>
              <span className="text-on-surface-variant text-xs mx-2">:</span>
              <span className="text-status-healthy text-xs font-mono font-semibold">{String(value)}</span>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
