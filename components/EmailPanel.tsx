"use client";

import { useEffect, useMemo, useState } from "react";
import { api, type Activity, type EmailDetail, type Plan, timeAgo } from "./types";
import { CategoryBadge, PriorityDot, SourceBadge, StatusBadge } from "./Badges";
import { CONTACT_FIELDS, LEAD_STATUS_OPTIONS, LIFECYCLE_OPTIONS, optionLabel } from "@/lib/fields";

type Detail = { email: EmailDetail; activities: Activity[]; plan: Plan; hubspotUrl: string | null };

type Row = { property: string; label: string; current: string; value: string; checked: boolean };

export default function EmailPanel({
  id,
  sorting,
  aiOn,
  onHandled,
  onRetriage,
}: {
  id: string;
  sorting: boolean;
  aiOn: boolean;
  onHandled: (message: string) => void;
  onRetriage: () => void;
}) {
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [sendReply, setSendReply] = useState(true);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api<Detail>(`/api/emails/${id}`)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        const e = d.email;
        const current = e.currentContact || {};
        const proposed = e.proposedContact || {};
        setRows(
          CONTACT_FIELDS.filter((f) => proposed[f.property] || current[f.property]).map((f) => {
            const cur = current[f.property] || "";
            const val = proposed[f.property] || cur;
            // fill empty fields automatically; changing an existing value needs a deliberate tick
            return { property: f.property, label: f.label, current: cur, value: val, checked: Boolean(proposed[f.property]) && (!cur || f.property === "hs_lead_status" || f.property === "lifecyclestage") && val !== cur };
          }),
        );
        setSendReply(e.needsReply && Boolean(e.draftBody));
        setSubject(e.draftSubject || `Re: ${e.subject}`);
        setBody(e.draftBody || "");
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const changes = useMemo(() => rows.filter((r) => r.checked && r.value.trim() && r.value !== r.current), [rows]);

  if (error) return <div className="p-8 text-sm text-rose-300">{error}</div>;
  if (!data) return <div className="grid h-full place-items-center p-10"><span className="spinner" /></div>;

  const { email, activities, plan, hubspotUrl } = data;
  const reviewable = email.status === "AWAITING_APPROVAL" || email.status === "FAILED";
  const done = ["SENT", "LOGGED", "CRM_UPDATED", "DISMISSED"].includes(email.status);
  const isNewContact = !email.hubspotContactId;
  const isSpam = email.category === "spam";

  async function approve() {
    setBusy("approve");
    try {
      await api(`/api/emails/${id}/approve`, {
        method: "POST",
        body: JSON.stringify({
          subject,
          body,
          sendReply,
          contact: Object.fromEntries(changes.map((c) => [c.property, c.value.trim()])),
        }),
      });
      onHandled(sendReply ? (plan?.mode === "log_only" ? "Approved. HubSpot updated and reply saved." : "Approved. HubSpot updated and reply sent.") : "Approved. HubSpot updated.");
    } catch (err) {
      onHandled((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function dismiss() {
    setBusy("dismiss");
    try {
      await api(`/api/emails/${id}/dismiss`, { method: "POST" });
      onHandled(email.category === "spam" ? "Marked as spam. Nothing was sent or saved." : "Dismissed. Nothing was sent or saved.");
    } catch (err) {
      onHandled((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex h-full flex-col lg:max-h-[calc(100vh-280px)]">
      {/* Email header */}
      <div className="border-b border-ink-700/70 px-6 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={email.status} />
          <SourceBadge source={email.source} />
          <CategoryBadge category={email.category} />
          <PriorityDot priority={email.priority} />
        </div>
        <h2 className="mt-2 text-lg font-semibold text-white">{email.subject}</h2>
        <p className="text-sm text-slate-400">
          {email.fromName} &lt;{email.fromEmail}&gt; · {timeAgo(email.receivedAt)}
        </p>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
        {/* Original email */}
        <div>
          <button className="text-xs font-medium uppercase tracking-wide text-slate-400 hover:text-slate-200" onClick={() => setShowOriginal((v) => !v)}>
            {showOriginal ? "▾" : "▸"} Original email
          </button>
          {showOriginal && (
            <pre className="mt-2 whitespace-pre-wrap rounded-xl border border-ink-700/70 bg-ink-950/60 p-4 font-sans text-sm leading-relaxed text-slate-300">{email.body}</pre>
          )}
        </div>

        {email.status === "NEW" && (
          <div className="rounded-xl border border-lav-400/20 bg-lav-400/5 p-5 text-sm text-lav-200">
            {sorting ? (
              <span className="flex items-center gap-2"><span className="spinner" /> Claude is reading this email, checking HubSpot and drafting a reply…</span>
            ) : aiOn ? (
              <div className="flex items-center justify-between gap-3">
                <span>Waiting for Claude to sort this email.</span>
                <button className="btn-ghost" onClick={onRetriage}>Sort now</button>
              </div>
            ) : (
              <span>Claude isn&apos;t connected, so this email can&apos;t be sorted yet.</span>
            )}
          </div>
        )}

        {email.summary && (
          <div className="rounded-xl border border-indigo-400/20 bg-indigo-500/5 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-lav-300">Claude&apos;s read</p>
            <p className="mt-1.5 text-sm text-white">{email.summary}</p>
            {email.reasoning && <p className="mt-1.5 text-sm text-slate-400">{email.reasoning}</p>}
            <p className="mt-2 text-xs text-slate-500">Sentiment: {email.sentiment}</p>
          </div>
        )}

        {email.status === "FAILED" && email.error && (
          <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-100">
            Last attempt failed: {email.error}. Approving again picks up where it stopped. Nothing is sent twice.
          </div>
        )}

        {reviewable && (
          <>
            {/* CRM changes */}
            <div>
              <div className="flex items-center justify-between">
                <p className="label">HubSpot contact changes</p>
                <span className="text-xs text-slate-500">{isNewContact ? "New contact will be created" : "Existing contact"}</span>
              </div>
              <div className="overflow-hidden rounded-xl border border-ink-700/70">
                <table className="w-full text-sm">
                  <thead className="bg-ink-850 text-left text-xs text-slate-400">
                    <tr>
                      <th className="w-10 px-3 py-2" />
                      <th className="px-3 py-2 font-medium">Field</th>
                      <th className="px-3 py-2 font-medium">In HubSpot now</th>
                      <th className="px-3 py-2 font-medium">Proposed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-700/50">
                    <tr>
                      <td className="px-3 py-2 text-center text-slate-500">✓</td>
                      <td className="px-3 py-2 text-slate-300">Email</td>
                      <td className="px-3 py-2 text-slate-500">{isNewContact ? "—" : email.fromEmail}</td>
                      <td className="px-3 py-2 text-slate-200">{email.fromEmail}</td>
                    </tr>
                    {rows.map((r, i) => (
                      <tr key={r.property}>
                        <td className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-indigo-500"
                            checked={r.checked}
                            onChange={(ev) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, checked: ev.target.checked } : x)))}
                          />
                        </td>
                        <td className="px-3 py-2 text-slate-300">{r.label}</td>
                        <td className="px-3 py-2 text-slate-500">{optionLabel(r.property, r.current) || "—"}</td>
                        <td className="px-3 py-1.5">
                          <FieldInput
                            property={r.property}
                            value={r.value}
                            onChange={(v) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, value: v, checked: v !== x.current } : x)))}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Empty fields are filled automatically. Changing a value that&apos;s already in HubSpot needs a tick. The email and an AI summary note are added to the contact&apos;s timeline.
              </p>
            </div>

            {/* Reply */}
            <div>
              <div className="flex items-center justify-between">
                <p className="label">Reply</p>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
                  <input type="checkbox" className="h-4 w-4 accent-indigo-500" checked={sendReply} onChange={(e) => setSendReply(e.target.checked)} />
                  Send a reply
                </label>
              </div>
              {sendReply ? (
                <div className="space-y-2">
                  <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" />
                  <textarea className="input min-h-[220px] leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write the reply" />
                  {plan && (
                    <p className={`flex items-start gap-2 text-xs ${plan.mode === "blocked" ? "text-rose-300" : plan.mode === "log_only" ? "text-amber-200" : "text-emerald-200"}`}>
                      <span>{plan.mode === "log_only" ? "●" : plan.mode === "blocked" ? "✕" : "➜"}</span>
                      {plan.note}
                    </p>
                  )}
                </div>
              ) : (
                <p className="rounded-xl border border-ink-700/70 bg-ink-950/40 p-4 text-sm text-slate-400">
                  {email.needsReply ? "No reply will be sent. Only HubSpot is updated." : "Claude suggests no reply for this email. Only HubSpot is updated."}
                </p>
              )}
            </div>
          </>
        )}

        {done && (
          <div className="rounded-xl border border-ink-700/70 bg-ink-950/40 p-4 text-sm">
            <p className="font-medium text-white">
              {email.status === "SENT" && "Reply sent and HubSpot updated."}
              {email.status === "LOGGED" && "Approved. HubSpot updated and reply saved there."}
              {email.status === "CRM_UPDATED" && "Approved. HubSpot updated, no reply sent."}
              {email.status === "DISMISSED" && "Dismissed. Nothing was sent or saved."}
            </p>
            {email.deliveryNote && <p className="mt-1 text-slate-400">{email.deliveryNote}</p>}
            {email.approvedAt && <p className="mt-1 text-xs text-slate-500">Approved by {email.approvedBy} · {timeAgo(email.approvedAt)}</p>}
            {email.finalBody && (
              <div className="mt-3 rounded-lg border border-ink-700/70 bg-ink-900 p-3">
                <p className="text-sm font-medium text-slate-200">{email.finalSubject}</p>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-slate-400">{email.finalBody}</pre>
              </div>
            )}
            {hubspotUrl && (
              <a href={hubspotUrl} target="_blank" rel="noreferrer" className="btn-ghost mt-3">
                Open contact in HubSpot ↗
              </a>
            )}
          </div>
        )}

        {/* Timeline */}
        {activities.length > 0 && (
          <div>
            <p className="label">What happened</p>
            <ol className="space-y-1.5 border-l border-ink-700 pl-4">
              {activities.map((a) => (
                <li key={a.id} className="relative text-sm">
                  <span className={`absolute -left-[21px] top-1.5 h-2 w-2 rounded-full ${KIND_DOT[a.kind] || "bg-slate-500"}`} />
                  <span className="text-slate-300">{a.message}</span>
                  <span className="ml-2 text-xs text-slate-500">{timeAgo(a.createdAt)}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      {reviewable && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-700/70 bg-ink-900/90 px-6 py-4">
          <p className="text-xs text-slate-500">
            {changes.length} HubSpot change{changes.length === 1 ? "" : "s"}
            {sendReply ? " · 1 reply" : " · no reply"}. Nothing happens until you approve.
          </p>
          {isSpam ? (
            <div className="flex gap-2">
              <button className="btn-ghost" disabled={Boolean(busy)} onClick={approve}>
                {busy === "approve" && <span className="spinner" />} Save to HubSpot anyway
              </button>
              <button className="btn-primary" disabled={Boolean(busy)} onClick={dismiss}>
                {busy === "dismiss" && <span className="spinner" />} Mark as spam
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button className="btn-danger" disabled={Boolean(busy)} onClick={dismiss}>
                {busy === "dismiss" && <span className="spinner" />} Dismiss
              </button>
              <button className="btn-primary" disabled={Boolean(busy) || (sendReply && plan?.mode === "blocked")} onClick={approve}>
                {busy === "approve" && <span className="spinner" />}
                {sendReply ? (plan?.mode === "log_only" ? "Approve & save reply" : "Approve & send") : "Approve & update HubSpot"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const KIND_DOT: Record<string, string> = {
  AI: "bg-lav-400",
  CRM: "bg-sky-400",
  SEND: "bg-emerald-400",
  HUMAN: "bg-indigo-400",
  SYSTEM: "bg-slate-500",
  ERROR: "bg-rose-400",
};

function FieldInput({ property, value, onChange }: { property: string; value: string; onChange: (v: string) => void }) {
  const options = property === "lifecyclestage" ? LIFECYCLE_OPTIONS : property === "hs_lead_status" ? LEAD_STATUS_OPTIONS : null;
  if (options) {
    return (
      <select className="input py-1.5" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }
  return <input className="input py-1.5" value={value} onChange={(e) => onChange(e.target.value)} />;
}
