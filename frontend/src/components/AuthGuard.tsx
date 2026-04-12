"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";

const PUBLIC_PATHS = ["/login"];

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
<<<<<<< HEAD
    if (!user && !PUBLIC_PATHS.includes(pathname)) {
=======
    const isPublic = PUBLIC_PATHS.includes(pathname);
    if (!user && !isPublic) {
>>>>>>> 5ef177be3b90c76d6823fe1754fed1bc1082fd1d
      router.replace("/login");
    }
  }, [user, loading, pathname, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <span className="material-symbols-outlined text-primary animate-spin" style={{ fontSize: "32px" }}>
          progress_activity
        </span>
      </div>
    );
  }

  return <>{children}</>;
}
