import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "declare { life }",
  description: "Infrastructure-as-code for your personal operating system",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background font-mono antialiased">
        <nav className="border-b border-border px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-green-accent font-bold text-lg tracking-tight">
              declare <span className="text-white">{"{ life }"}</span>
            </span>
            <span className="text-xs text-gray-500 border border-border px-2 py-0.5 rounded">
              v0.1.0
            </span>
          </div>
          <div className="flex items-center gap-6 text-sm text-gray-400">
            <a href="/" className="hover:text-green-accent transition-colors">
              dashboard
            </a>
            <a href="/manifest" className="hover:text-green-accent transition-colors">
              manifest
            </a>
            <a href="/audit" className="hover:text-green-accent transition-colors">
              audit trail
            </a>
            <span className="text-gray-600">|</span>
            <span className="text-xs text-gray-600">demo@declarelife.io</span>
          </div>
        </nav>
        <main className="flex-1">{children}</main>
        <Toaster
          theme="dark"
          position="top-right"
          toastOptions={{
            style: {
              background: "#111111",
              border: "1px solid #1F1F1F",
              color: "#E5E5E5",
              fontFamily: "JetBrains Mono, monospace",
              fontSize: "13px",
            },
          }}
        />
      </body>
    </html>
  );
}
