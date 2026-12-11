"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type ListItem, type Status, timeAgo } from "./types";
import { CategoryBadge, PriorityDot, StatusBadge } from "./Badges";
import EmailPanel from "./EmailPanel";
import SimulateModal from "./SimulateModal";
import OperatorModal from "./OperatorModal";
import ActivityDrawer from "./ActivityDrawer";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "approval", label: "Needs approval" },
  { key: "done", label: "Handled" },
] as const;

const DONE = ["SENT", "LOGGED", "CRM_UPDATED", "DISMISSED"];

const NOTICES: Record<string, string> = {
  "gmail-connected": "Gmail connected. Click “Sync Gmail” to pull in recent emails.",
  "gmail-failed": "Gmail connection didn't complete. Please try again.",
  "gmail-not-configured": "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to connect Gmail.",
  "operator-only": "Unlock operator mode first.",
};

export default function Inbox() {
  const [status, setStatus] = useState<Status | null>(null);
  const [emails, setEmails] = useState<ListItem[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [sorting, setSorting] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showSimulate, setShowSimulate] = useState(false);
  const [showOperator, setShowOperator] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const triageQueue = useRef<Set<string>>(new Set());
  const triageFailed = useRef<Set<string>>(new Set());
  const running = useRef(false);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selected;

  const load = useCallback(async () => {
    const [s, e] = await Promise.all([api<Status>("/api/status"), api<{ emails: ListItem[] }>("/api/emails")]);
    setStatus(s);
    setEmails(e.emails);
    return e.emails;
  }, []);

  useEffect(() => {
    load().catch((err) => setToast(err.message));
    const notice = new URLSearchParams(window.location.search).get("notice");
    if (notice && NOTICES[notice]) {
      setToast(NOTICES[notice]);
      window.history.replaceState({}, "", "/");
    }
  }, [load]);

  // Claude sorts every new email one at a time, so you can watch the inbox organise itself.
  const runQueue = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      while (triageQueue.current.size) {
        const id = triageQueue.current.values().next().value as string;
        triageQueue.current.delete(id);
        setSorting(id);
        try {
          await api(`/api/emails/${id}/triage`, { method: "POST" });
        } catch (err) {
          triageFailed.current.add(id);
          setToast((err as Error).message);
          if ((err as Error).message.toLowerCase().includes("limit")) triageQueue.current.clear();
        }
        await load();
        // only reload the open email if it is the one just sorted, so edits elsewhere are kept
        if (selectedRef.current === id) setRefreshKey((k) => k + 1);
      }
    } finally {
      setSorting(null);
      running.current = false;
    }
  }, [load]);

  useEffect(() => {
    if (!status?.services.ai) return;
    const fresh = emails.filter((e) => e.status === "NEW" && !triageFailed.current.has(e.id));
    if (!fresh.length) return;
    // oldest first, like a real inbox being worked through
    [...fresh].reverse().forEach((e) => triageQueue.current.add(e.id));
    runQueue();
  }, [emails, status?.services.ai, runQueue]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const visible = useMemo(() => {
    if (filter === "approval") return emails.filter((e) => e.status === "AWAITING_APPROVAL" || e.status === "FAILED");
    if (filter === "done") return emails.filter((e) => DONE.includes(e.status));
    return emails;
  }, [emails, filter]);

  useEffect(() => {
    if (!selected && visible.length) setSelected(visible[0].id);
  }, [visible, selected]);

  const counts = status?.counts || {};
  const awaiting = (counts.AWAITING_APPROVAL || 0) + (counts.FAILED || 0);
  const sent = counts.SENT || 0;
  const saved = (counts.LOGGED || 0) + (counts.CRM_UPDATED || 0) + sent;
  const sortingCount = emails.filter((e) => e.status === "NEW").length;

  async function action(name: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(name);
    try {
      await fn();
      if (done) setToast(done);
      await load();
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setToast((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const handled = async (message: string) => {
    setToast(message);
    await load();
    setRefreshKey((k) => k + 1);
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-[1400px] flex-col px-4 pb-8 pt-5 sm:px-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-lav-400 shadow-lg shadow-indigo-500/30">
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M4 6h16v12H4z" strokeLinejoin="round" />
              <path d="m4 7 8 6 8-6" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-semibold text-white">{status?.appName || "Inbox Agent"}</h1>
            <p className="text-xs text-slate-400">AI inbox for {status?.businessName || "your business"}, connected to HubSpot</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ServicePill on={status?.services.ai} label="Claude" />
          <ServicePill on={status?.services.hubspot} label="HubSpot" />
          <ServicePill on={status?.services.email} label="Email sending" />
          {status?.isOperator && <ServicePill on={Boolean(status.services.gmailConnected)} label="Gmail" />}
          <button className="btn-ghost" onClick={() => setShowActivity(true)}>
            Activity
          </button>
          <button className="btn-ghost" onClick={() => (status?.isOperator ? action("logout", () => api("/api/operator", { method: "DELETE" }), "Operator mode off.") : setShowOperator(true))}>
            {status?.isOperator ? "Operator · Lock" : "Operator"}
          </button>
          <button className="btn-primary" onClick={() => setShowSimulate(true)}>
            + Send a test email
          </button>
        </div>
      </header>

      {/* How it works */}
      <section className="mt-5 grid gap-3 sm:grid-cols-4">
        {[
          ["1", "Email arrives", "From the sample inbox, your test email or Gmail"],
          ["2", "Claude sorts it", "Category, priority, contact details and a draft reply"],
          ["3", "A person approves", "Edit the reply and CRM changes, then approve"],
          ["4", "HubSpot and send", "Contact updated, email logged, reply delivered"],
        ].map(([n, title, text]) => (
          <div key={n} className="panel flex items-start gap-3 px-4 py-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-500/20 text-xs font-semibold text-lav-200">{n}</span>
            <div>
              <p className="text-sm font-medium text-white">{title}</p>
              <p className="text-xs text-slate-400">{text}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Stats + toolbar */}
      <section className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <Stat label="Needs approval" value={awaiting} accent="text-indigo-200" />
          <Stat label="Replies sent" value={sent} accent="text-emerald-200" />
          <Stat label="Saved to HubSpot" value={saved} accent="text-sky-200" />
          {sortingCount > 0 && (
            <div className="panel flex items-center gap-2 px-4 py-2 text-sm text-lav-200">
              <span className="spinner" /> Claude is sorting {sortingCount} email{sortingCount === 1 ? "" : "s"}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {status?.isOperator && status.services.gmailConfigured && !status.services.gmailConnected && (
            <a className="btn-ghost" href="/api/gmail/connect">
              Connect Gmail
            </a>
          )}
          {status?.isOperator && status.services.gmailConnected && (
            <>
              <button
                className="btn-ghost"
                disabled={busy === "sync"}
                onClick={() =>
                  action("sync", async () => {
                    const r = await api<{ imported: number }>("/api/gmail/sync", { method: "POST" });
                    setToast(r.imported ? `Imported ${r.imported} email${r.imported === 1 ? "" : "s"} from Gmail.` : "No new Gmail emails.");
                  })
                }
              >
                {busy === "sync" ? <span className="spinner" /> : null} Sync Gmail
              </button>
              <button
                className="btn-ghost"
                disabled={busy === "disconnect"}
                onClick={() => {
                  if (window.confirm("Disconnect Gmail and remove imported Gmail emails from this app?")) {
                    action("disconnect", () => api("/api/gmail/disconnect", { method: "POST" }), "Gmail disconnected.");
                  }
                }}
              >
                Disconnect Gmail
              </button>
            </>
          )}
          <button
            className="btn-ghost"
            disabled={busy === "reset"}
            onClick={() => {
              setSelected(null);
              triageFailed.current.clear();
              action("reset", () => api("/api/demo/reset", { method: "POST" }), "Sample inbox restored. Claude will sort it again.");
            }}
          >
            {busy === "reset" ? <span className="spinner" /> : null} Reset sample inbox
          </button>
        </div>
      </section>

      {!status?.services.ai && status && (
        <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          Claude isn&apos;t connected yet. Add <code>ANTHROPIC_API_KEY</code> to turn on sorting and drafting.
        </div>
      )}

      {/* Main */}
      <main className="mt-4 grid flex-1 gap-4 lg:grid-cols-[400px_1fr]">
        <aside className="panel flex min-h-[420px] flex-col overflow-hidden">
          <div className="flex gap-1 border-b border-ink-700/70 p-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-lg px-3 py-1.5 text-sm transition ${filter === f.key ? "bg-indigo-500/20 text-white" : "text-slate-400 hover:text-slate-200"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <ul className="flex-1 divide-y divide-ink-700/50 overflow-y-auto lg:max-h-[calc(100vh-330px)]">
            {visible.length === 0 && <li className="p-6 text-center text-sm text-slate-500">Nothing here yet.</li>}
            {visible.map((e) => (
              <li key={e.id}>
                <button
                  onClick={() => setSelected(e.id)}
                  className={`w-full px-4 py-3 text-left transition ${selected === e.id ? "bg-indigo-500/10 shadow-[inset_3px_0_0_0_#818cf8]" : "hover:bg-ink-850"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-white">{e.fromName}</span>
                    <span className="shrink-0 text-xs text-slate-500">{timeAgo(e.receivedAt)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-slate-300">{e.subject}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{e.preview}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {sorting === e.id ? (
                      <span className="chip border-lav-400/30 bg-lav-400/10 text-lav-200">
                        <span className="spinner" /> Claude is reading
                      </span>
                    ) : (
                      <StatusBadge status={e.status} />
                    )}
                    <CategoryBadge category={e.category} />
                    <PriorityDot priority={e.priority} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="panel min-h-[420px] overflow-hidden">
          {selected ? (
            <EmailPanel
              key={`${selected}-${refreshKey}`}
              id={selected}
              sorting={sorting === selected}
              aiOn={Boolean(status?.services.ai)}
              onHandled={handled}
              onRetriage={() => {
                triageFailed.current.delete(selected);
                triageQueue.current.add(selected);
                runQueue();
              }}
            />
          ) : (
            <div className="grid h-full place-items-center p-10 text-sm text-slate-500">Pick an email to review.</div>
          )}
        </section>
      </main>

      {showSimulate && (
        <SimulateModal
          onClose={() => setShowSimulate(false)}
          onCreated={async (id) => {
            setShowSimulate(false);
            setFilter("all");
            await load();
            setSelected(id);
            setToast("Test email received. Claude is sorting it now.");
          }}
        />
      )}
      {showOperator && (
        <OperatorModal
          enabled={Boolean(status?.operatorLogin)}
          onClose={() => setShowOperator(false)}
          onUnlocked={async () => {
            setShowOperator(false);
            setToast("Operator mode on.");
            await load();
          }}
        />
      )}
      {showActivity && <ActivityDrawer onClose={() => setShowActivity(false)} onOpen={(id) => { setShowActivity(false); setFilter("all"); setSelected(id); }} />}

      {toast && (
        <div className="fixed right-5 top-5 z-50 max-w-sm rounded-xl border border-ink-600 bg-ink-800 px-4 py-3 text-sm text-slate-100 shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}

function ServicePill({ on, label }: { on?: boolean; label: string }) {
  return (
    <span className={`chip ${on ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" : "border-slate-500/30 bg-slate-500/10 text-slate-400"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-emerald-300" : "bg-slate-500"}`} />
      {label}
    </span>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent: string }) {
  return (
    <div className="panel px-4 py-2">
      <span className={`text-lg font-semibold ${accent}`}>{value}</span>
      <span className="ml-2 text-sm text-slate-400">{label}</span>
    </div>
  );
}
