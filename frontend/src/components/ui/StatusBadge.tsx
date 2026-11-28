import type { Status } from "../../types";

export interface StatusBadgeProps {
  status: Status;
  className?: string;
}

const STATUS_STYLES: Record<Status, string> = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
  breach: "border-rose-200 bg-rose-50 text-rose-800",
  unknown: "border-slate-200 bg-slate-100 text-slate-700",
};

const STATUS_LABELS: Record<Status, string> = {
  ok: "OK",
  warning: "Warning",
  breach: "Breach",
  unknown: "Unknown",
};

export function StatusBadge({ status, className = "" }: StatusBadgeProps) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[status]} ${className}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}
