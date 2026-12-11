import type { Metadata } from "next";
import "./globals.css";

const appName = process.env.NEXT_PUBLIC_APP_NAME || "Inbox Agent";

export const metadata: Metadata = {
  title: `${appName} — AI inbox triage for HubSpot`,
  description:
    "Claude sorts inbound emails, drafts replies and updates HubSpot contacts. A person approves before anything is sent.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
