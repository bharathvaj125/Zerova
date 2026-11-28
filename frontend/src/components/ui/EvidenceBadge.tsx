import type { Evidence } from "../../types";

export interface EvidenceBadgeProps {
  evidence: Evidence;
  className?: string;
}

const EVIDENCE_LABELS: Record<Evidence, string> = {
  reported: "Reported",
  estimated: "Estimated",
  assumed: "Assumed",
  simulated: "Simulated",
  unknown: "Unknown",
};

export function EvidenceBadge({ evidence, className = "" }: EvidenceBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 ${className}`}
      title={`Evidence type: ${EVIDENCE_LABELS[evidence]}`}
    >
      {EVIDENCE_LABELS[evidence]}
    </span>
  );
}
