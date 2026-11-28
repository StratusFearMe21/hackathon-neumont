import type { Metadata } from "next";
import type { ReactNode } from "react";
import "visuals/style.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Teaching Diagram Builder",
  description: "Turn keywords into an interactive teaching diagram.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="light">
      <body>{children}</body>
    </html>
  );
}
