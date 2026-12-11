import { CATEGORY_LABELS, STATUS_LABELS } from "@/lib/fields";

const CATEGORY_STYLES: Record<string, string> = {
  sales_lead: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  support: "border-sky-400/30 bg-sky-400/10 text-sky-200",
  partnership: "border-lav-400/30 bg-lav-400/10 text-lav-200",
  billing: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  job_application: "border-teal-400/30 bg-teal-400/10 text-teal-200",
  spam: "border-rose-400/30 bg-rose-400/10 text-rose-200",
  other: "border-slate-400/30 bg-slate-400/10 text-slate-300",
};

export function CategoryBadge({ category }: { category: string | null }) {
  if (!category) return null;
  return <span className={`chip ${CATEGORY_STYLES[category] || CATEGORY_STYLES.other}`}>{CATEGORY_LABELS[category] || category}</span>;
}

const PRIORITY_DOT: Record<string, string> = {
  high: "bg-rose-400",
  medium: "bg-amber-300",
  low: "bg-slate-500",
};

export function PriorityDot({ priority }: { priority: string | null }) {
  if (!priority) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
      <span className={`h-2 w-2 rounded-full ${PRIORITY_DOT[priority] || "bg-slate-500"}`} />
      {priority[0].toUpperCase() + priority.slice(1)}
    </span>
  );
}

const STATUS_STYLES: Record<string, string> = {
  NEW: "border-lav-400/30 bg-lav-400/10 text-lav-200",
  AWAITING_APPROVAL: "border-indigo-400/40 bg-indigo-500/15 text-indigo-100",
  SENT: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  LOGGED: "border-sky-400/30 bg-sky-400/10 text-sky-200",
  CRM_UPDATED: "border-sky-400/30 bg-sky-400/10 text-sky-200",
  DISMISSED: "border-slate-500/30 bg-slate-500/10 text-slate-400",
  FAILED: "border-rose-400/30 bg-rose-400/10 text-rose-200",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`chip ${STATUS_STYLES[status] || STATUS_STYLES.DISMISSED}`}>{STATUS_LABELS[status] || status}</span>;
}

export function SourceBadge({ source }: { source: string }) {
  const label = source === "GMAIL" ? "Gmail" : source === "SIMULATED" ? "Your test" : "Sample";
  return <span className="chip border-ink-600 bg-ink-850 text-slate-400">{label}</span>;
}
