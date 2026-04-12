"use client";

import { usePathname } from "next/navigation";

const NO_SIDEBAR_PATHS = ["/login"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hasSidebar = !NO_SIDEBAR_PATHS.includes(pathname);

  if (!hasSidebar) {
    return <>{children}</>;
  }

  return (
    <div className="md:ml-64 min-h-screen pb-20 md:pb-0">
      {children}
    </div>
  );
}
