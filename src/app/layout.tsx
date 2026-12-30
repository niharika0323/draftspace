import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DraftSpace — Collaborative Document Workspace",
  description:
    "A lightweight collaborative document workspace for teams to draft, import, share, and review rich-text documents.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
