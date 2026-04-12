"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { signInWithPopup } from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";

export default function LoginPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/");
    }
  }, [user, loading, router]);

  async function handleGoogleSignIn() {
    setSigningIn(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      router.replace("/");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Sign-in failed. Please try again.";
      setError(message);
      setSigningIn(false);
    }
  }

  if (loading || user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <span className="material-symbols-outlined text-primary animate-spin" style={{ fontSize: "32px" }}>
          progress_activity
        </span>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4">
      {/* Card */}
      <div className="w-full max-w-sm rounded-2xl bg-surface-container-lowest border border-outline-variant/20 shadow-2xl p-8 flex flex-col items-center gap-6">
        {/* Logo */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-b from-primary to-primary-container flex items-center justify-center shadow-primary-glow">
            <span className="material-symbols-outlined text-on-primary" style={{ fontSize: "28px" }}>
              auto_awesome
            </span>
          </div>
          <div className="text-center">
            <h1 className="text-xl font-bold tracking-tight text-on-surface">
              declare{" "}
              <span className="text-primary">{"{ life }"}</span>
            </h1>
            <p className="text-xs text-on-surface-variant mt-1">
              Infrastructure-as-code for your personal OS
            </p>
          </div>
        </div>

        <div className="w-full h-px bg-outline-variant/20" />

        {/* Sign-in section */}
        <div className="w-full flex flex-col gap-3">
          <p className="text-sm font-medium text-on-surface text-center">
            Sign in to continue
          </p>

          <button
            onClick={handleGoogleSignIn}
            disabled={signingIn}
            className={cn(
              "w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl border border-outline-variant/40 bg-surface-container-low",
              "text-sm font-semibold text-on-surface transition-all duration-200",
              "hover:bg-surface-container hover:border-primary/40 hover:shadow-md",
              "disabled:opacity-50 disabled:cursor-not-allowed"
            )}
          >
            {signingIn ? (
              <span className="material-symbols-outlined animate-spin text-primary" style={{ fontSize: "20px" }}>
                progress_activity
              </span>
            ) : (
              <GoogleIcon />
            )}
            {signingIn ? "Signing in…" : "Continue with Google"}
          </button>
        </div>

        {error && (
          <p className="text-xs text-error text-center">{error}</p>
        )}

        <p className="text-[11px] text-on-surface-variant text-center leading-relaxed">
          By signing in you agree to use this app responsibly.
          <br />
          Your data is stored securely in Firebase.
        </p>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}
