"use client";

import { useState } from "react";
import { api, type ListItem } from "./types";
import { SIMULATE_PRESETS } from "@/lib/samples";
import Modal from "./Modal";

export default function SimulateModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [fromName, setFromName] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [subject, setSubject] = useState(SIMULATE_PRESETS[0].subject);
  const [body, setBody] = useState(SIMULATE_PRESETS[0].body);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ email: ListItem }>("/api/emails/simulate", {
        method: "POST",
        body: JSON.stringify({ fromName, fromEmail, subject, body }),
      });
      onCreated(r.email.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Send a test email" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-400">
          Pretend to be a customer. Use your real address and, once you approve the reply, it lands in your inbox. Only you can see your test emails.
        </p>
        <div className="flex flex-wrap gap-2">
          {SIMULATE_PRESETS.map((p) => (
            <button
              type="button"
              key={p.label}
              className={`chip cursor-pointer ${subject === p.subject ? "border-indigo-400/60 bg-indigo-500/20 text-white" : "border-ink-600 bg-ink-850 text-slate-300 hover:border-indigo-400/40"}`}
              onClick={() => {
                setSubject(p.subject);
                setBody(p.body);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Your name</label>
            <input className="input" value={fromName} onChange={(e) => setFromName(e.target.value)} placeholder="Jane Doe" required maxLength={100} />
          </div>
          <div>
            <label className="label">Your email</label>
            <input className="input" type="email" value={fromEmail} onChange={(e) => setFromEmail(e.target.value)} placeholder="jane@company.com" required maxLength={200} />
          </div>
        </div>
        <div>
          <label className="label">Subject</label>
          <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} required maxLength={200} />
        </div>
        <div>
          <label className="label">Message</label>
          <textarea className="input min-h-[160px]" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={4000} />
          <p className="mt-1 text-xs text-slate-500">Tip: add a signature with your job title, company and phone to watch the AI fill in the HubSpot contact.</p>
        </div>
        {error && <p className="text-sm text-rose-300">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy && <span className="spinner" />} Send to inbox
          </button>
        </div>
      </form>
    </Modal>
  );
}
