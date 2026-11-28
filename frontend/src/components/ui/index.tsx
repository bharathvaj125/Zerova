// Owner: Poojasri — starter UI kit. Restyle and add components (ScoreDial, StatTile, Stepper, Drawer, …)
// but keep these names and props so other pages keep working.
import type { ReactNode } from "react";
import type { Evidence, Status, Verdict } from "../../types";

export function Card({ title, children, className = "" }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-black/5 bg-white p-4 shadow-sm ${className}`}>
      {title && <h3 className="mb-2 font-semibold">{title}</h3>}
      {children}
    </section>
  );
}

const STATUS_STYLE: Record<Status, string> = {
  ok: "bg-green-100 text-green-800",
  warning: "bg-amber-100 text-amber-800",
  breach: "bg-red-100 text-red-800",
  unknown: "bg-gray-100 text-gray-600",
};
export function StatusBadge({ status }: { status: Status }) {
  const label = { ok: "OK", warning: "Warning", breach: "Breach", unknown: "Unknown" }[status];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>{label}</span>;
}

export function EvidenceBadge({ evidence }: { evidence: Evidence }) {
  return (
    <span className="rounded border border-black/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted"
      title="How much to trust this number">
      {evidence}
    </span>
  );
}

const VERDICT: Record<Verdict, [string, string]> = {
  approve: ["Approve", "bg-green-600"],
  conditional: ["Approve with conditions", "bg-amber-500"],
  reject: ["Reject", "bg-red-600"],
  unconfirmed: ["Unconfirmed", "bg-gray-500"],
};
export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const [label, bg] = VERDICT[verdict];
  return <span className={`rounded-full px-3 py-1 text-sm font-semibold text-white ${bg}`}>{label}</span>;
}

/** Bar from 0 to 120% with marker lines at 80% and 100%. */
export function Gauge({ value, label }: { value: number | null; label: string }) {
  const pct = value === null ? 0 : Math.min(value, 1.2) / 1.2;
  const color = value === null ? "bg-gray-300" : value >= 1 ? "bg-breach" : value >= 0.8 ? "bg-warning" : "bg-ok";
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span>{label}</span>
        <span className="font-medium">{value === null ? "Unknown" : `${(value * 100).toFixed(1)}%`}</span>
      </div>
      <div className="relative h-3 rounded-full bg-gray-100">
        <div className={`h-3 rounded-full transition-all duration-700 ${color}`} style={{ width: `${pct * 100}%` }} />
        <div className="absolute top-0 h-3 w-px bg-ink/40" style={{ left: `${(0.8 / 1.2) * 100}%` }} />
        <div className="absolute top-0 h-3 w-px bg-ink" style={{ left: `${(1 / 1.2) * 100}%` }} />
      </div>
    </div>
  );
}

export function PageHeader({ title, owner, children }: { title: string; owner: string; children?: ReactNode }) {
  return (
    <div className="mb-5">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-sm text-muted">Owner: {owner}</p>
      {children}
    </div>
  );
}

/** Development helper: shows the raw API response. Remove once the page has real UI. */
export function DevJson({ data }: { data: unknown }) {
  return (
    <details className="mt-4 rounded-lg bg-gray-50 p-3 text-xs">
      <summary className="cursor-pointer text-muted">Raw API data (dev only)</summary>
      <pre className="mt-2 max-h-96 overflow-auto">{JSON.stringify(data, null, 2)}</pre>
    </details>
  );
}
