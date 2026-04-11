import type { Metadata } from "next";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "declare { life }",
  description: "Infrastructure-as-code for your personal operating system",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-background antialiased">
        <Sidebar />
        <div className="ml-64 min-h-screen">
          {children}
        </div>
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: "#ffffff",
              border: "1px solid #c2c6d6",
              color: "#151c27",
              fontFamily: "Inter, system-ui, sans-serif",
              fontSize: "13px",
              borderRadius: "12px",
              boxShadow: "0 20px 50px rgba(21, 28, 39, 0.08)",
            },
          }}
        />
      </body>
    </html>
  );
}
