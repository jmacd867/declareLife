"use client";

import { usePathname } from "next/navigation";

const NO_SIDEBAR_PATHS = ["/login"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hasSidebar = !NO_SIDEBAR_PATHS.includes(pathname);

<<<<<<< HEAD
  if (!hasSidebar) return <>{children}</>;
=======
  if (!hasSidebar) {
    return <>{children}</>;
  }
>>>>>>> 5ef177be3b90c76d6823fe1754fed1bc1082fd1d

  return (
    <div className="md:ml-64 min-h-screen pb-20 md:pb-0">
      {children}
    </div>
  );
}
