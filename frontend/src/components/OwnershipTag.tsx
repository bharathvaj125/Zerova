// Government, private or unknown land, shown the same way everywhere. It repeats what our site list says:
// nobody's ownership record has been checked.
import type { SiteVerification } from "../types";

export type Ownership = SiteVerification["land"]["ownership"];

export const OWNERSHIP: Record<Ownership, { label: string; short: string; classes: string; paths: string[] }> = {
  government: {
    label: "Government land", short: "Government", classes: "border-sky-300 bg-sky-50 text-sky-800",
    paths: ["M3 10 12 4l9 6", "M5 10v8", "M9.5 10v8", "M14.5 10v8", "M19 10v8", "M3 20h18"],
  },
  private: {
    label: "Private land", short: "Private", classes: "border-violet-300 bg-violet-50 text-violet-800",
    paths: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M4 21c1-4 4-6 8-6s7 2 8 6"],
  },
  unknown: {
    label: "Ownership not known", short: "Not known", classes: "border-dashed border-slate-400 bg-slate-50 text-slate-700",
    paths: ["M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4", "M12 18h.01"],
  },
};

export function OwnershipIcon({ ownership, className = "h-3.5 w-3.5" }: { ownership: Ownership; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {OWNERSHIP[ownership].paths.map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

export function OwnershipTag({ ownership, evidence }: { ownership: Ownership; evidence?: string }) {
  const note = ownership === "unknown" ? "No source we use says who owns this land."
    : evidence === "simulated" ? "Made-up value for a demo site." : "As entered in our site list. Not verified against land records.";
  return (
    <span title={note} data-ownership={ownership} className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${OWNERSHIP[ownership].classes}`}>
      <OwnershipIcon ownership={ownership} />
      {OWNERSHIP[ownership].label}
    </span>
  );
}
