"use client";

import { useState } from "react";
import { api } from "./types";
import Modal from "./Modal";

export default function OperatorModal({ enabled, onClose, onUnlocked }: { enabled: boolean; onClose: () => void; onUnlocked: () => void }) {
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/operator", { method: "POST", body: JSON.stringify({ passcode }) });
      onUnlocked();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Operator mode" onClose={onClose}>
      {enabled ? (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-slate-400">
            For the owner of this demo. Unlocks connecting a real Gmail inbox, replying from it, and sending without the demo limits.
          </p>
          <input className="input" type="password" autoFocus value={passcode} onChange={(e) => setPasscode(e.target.value)} placeholder="Passcode" />
          {error && <p className="text-sm text-rose-300">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={busy || !passcode}>
              {busy && <span className="spinner" />} Unlock
            </button>
          </div>
        </form>
      ) : (
        <p className="text-sm text-slate-400">Operator mode isn&apos;t set up. Add ADMIN_PASSCODE to the environment settings.</p>
      )}
    </Modal>
  );
}
