"use client";

import { useEffect, useState } from "react";
import { api, type Activity, timeAgo } from "./types";

const KIND_LABEL: Record<string, string> = {
  AI: "Claude",
  CRM: "HubSpot",
  SEND: "Email",
  HUMAN: "Person",
  SYSTEM: "System",
  ERROR: "Error",
};

const KIND_STYLE: Record<string, string> = {
  AI: "text-lav-300",
  CRM: "text-sky-300",
  SEND: "text-emerald-300",
  HUMAN: "text-indigo-300",
  SYSTEM: "text-slate-400",
  ERROR: "text-rose-300",
};

export default function ActivityDrawer({ onClose, onOpen }: { onClose: () => void; onOpen: (emailId: string) => void }) {
  const [items, setItems] = useState<Activity[] | null>(null);

  useEffect(() => {
    api<{ activity: Activity[] }>("/api/activity").then((r) => setItems(r.activity)).catch(() => setItems([]));
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-sm" onMouseDown={onClose}>
      <aside className="h-full w-full max-w-md overflow-y-auto border-l border-ink-700 bg-ink-900 p-6" onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">Activity log</h3>
          <button className="text-slate-400 hover:text-white" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <p className="mb-4 text-sm text-slate-400">Every step Claude, HubSpot, the mailer and people took, newest first.</p>
        {!items && <span className="spinner" />}
        {items?.length === 0 && <p className="text-sm text-slate-500">No activity yet.</p>}
        <ul className="space-y-3">
          {items?.map((a) => (
            <li key={a.id} className="rounded-xl border border-ink-700/70 bg-ink-950/40 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${KIND_STYLE[a.kind] || "text-slate-400"}`}>{KIND_LABEL[a.kind] || a.kind}</span>
                <span className="text-slate-500">{timeAgo(a.createdAt)}</span>
              </div>
              <p className="mt-1 text-sm text-slate-200">{a.message}</p>
              {a.email && (
                <button className="mt-1 truncate text-left text-xs text-indigo-300 hover:underline" onClick={() => onOpen(a.email!.id)}>
                  {a.email.fromName}: {a.email.subject}
                </button>
              )}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
