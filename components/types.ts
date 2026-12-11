export type ListItem = {
  id: string;
  source: "SAMPLE" | "SIMULATED" | "GMAIL";
  fromName: string;
  fromEmail: string;
  subject: string;
  preview: string;
  receivedAt: string;
  status: string;
  category: string | null;
  priority: string | null;
};

export type Status = {
  appName: string;
  businessName: string;
  isOperator: boolean;
  operatorLogin: boolean;
  services: {
    ai: boolean;
    hubspot: boolean;
    email: boolean;
    gmailConfigured: boolean;
    gmailConnected: string | null;
  };
  counts: Record<string, number>;
};

export type EmailDetail = {
  id: string;
  source: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  body: string;
  receivedAt: string;
  status: string;
  category: string | null;
  priority: string | null;
  sentiment: string | null;
  summary: string | null;
  reasoning: string | null;
  needsReply: boolean;
  proposedContact: Record<string, string> | null;
  currentContact: Record<string, string> | null;
  hubspotContactId: string | null;
  draftSubject: string | null;
  draftBody: string | null;
  finalSubject: string | null;
  finalBody: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  sentAt: string | null;
  deliveryNote: string | null;
  error: string | null;
};

export type Plan = { mode: "gmail" | "resend" | "log_only" | "blocked"; to: string; note: string } | null;

export type Activity = {
  id: string;
  kind: string;
  message: string;
  createdAt: string;
  email?: { id: string; subject: string; fromName: string } | null;
};

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

export function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}
