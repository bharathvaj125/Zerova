import type { Verdict } from "../../types";

export interface VerdictBadgeProps {
  verdict: Verdict;
  className?: string;
}

const VERDICT_PRESENTATION: Record<Verdict, { label: string; styles: string }> = {
  approve: { label: "Approve", styles: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  conditional: { label: "Approve with conditions", styles: "border-amber-200 bg-amber-50 text-amber-900" },
  reject: { label: "Reject", styles: "border-rose-200 bg-rose-50 text-rose-800" },
  unconfirmed: { label: "Unconfirmed", styles: "border-slate-200 bg-slate-100 text-slate-700" },
};

export function VerdictBadge({ verdict, className = "" }: VerdictBadgeProps) {
  const { label, styles } = VERDICT_PRESENTATION[verdict];
  return (
    <span className={`inline-flex max-w-full items-center rounded-full border px-3 py-1 text-sm font-semibold ${styles} ${className}`}>
      {label}
    </span>
  );
}
