import type { Metadata } from "next";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import AppShell from "@/components/AppShell";
<<<<<<< HEAD
import AuthGuard from "@/components/AuthGuard";
import { ThemeProvider } from "@/lib/ThemeContext";
import { AuthProvider } from "@/lib/AuthContext";
=======
import { ThemeProvider } from "@/lib/ThemeContext";
import { AuthProvider } from "@/lib/AuthContext";
import AuthGuard from "@/components/AuthGuard";
>>>>>>> 5ef177be3b90c76d6823fe1754fed1bc1082fd1d
import { Toaster } from "sonner";
import NotificationPermissionBanner from "@/components/NotificationPermissionBanner";

export const metadata: Metadata = {
  title: "declare { life }",
  description: "Infrastructure-as-code for your personal operating system",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#0f1117" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="declareLife" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
      </head>
      <body className="min-h-screen bg-background antialiased overflow-x-hidden">
        <ThemeProvider>
          <AuthProvider>
            <AuthGuard>
              <Sidebar />
              <AppShell>
                {children}
              </AppShell>
              <Toaster
                position="top-right"
                toastOptions={{
                  style: {
                    background: "var(--surface-container-lowest)",
                    border: "1px solid rgb(var(--outline-variant-rgb) / 0.3)",
                    color: "var(--on-background)",
                    fontFamily: "Inter, system-ui, sans-serif",
                    fontSize: "13px",
                    borderRadius: "12px",
                    boxShadow: "0 20px 50px rgba(21, 28, 39, 0.08)",
                  },
                }}
              />
              <NotificationPermissionBanner />
            </AuthGuard>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
