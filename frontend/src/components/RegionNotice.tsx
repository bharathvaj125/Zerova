// Says plainly when the district a company asked for cannot give them what they asked for, and why,
// before any site from another district is shown.
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import type { SiteVerification } from "../types";

export type RegionOutcome = "no_sites" | "none_suitable" | "needs_change" | "unconfirmed" | "available";

/** What the chosen district can offer, judged only from its own listed sites. */
export function regionOutcome(local: SiteVerification[]): RegionOutcome {
  if (local.length === 0) return "no_sites";
  if (local.some((s) => s.group === "viable")) return "available";
  if (local.some((s) => s.group === "to_confirm")) return "unconfirmed";
  if (local.some((s) => s.group === "needs_change")) return "needs_change";
  return "none_suitable";
}

/** The name of the chosen district, whether the requirements hold its id or its name. */
export function useDistrictName(region: string | null | undefined): string {
  const regions = useApi(() => api.regions(), []);
  const match = ((regions.data ?? []) as unknown as { id?: string; district?: string }[])
    .find((r) => r.id === region || r.district === region);
  return match?.district ?? "your chosen district";
}

const HEADLINE: Record<Exclude<RegionOutcome, "available">, (name: string) => string> = {
  no_sites: (name) => `${name} is not available for your requirements`,
  none_suitable: (name) => `${name} is not available for your requirements`,
  needs_change: (name) => `${name} cannot meet your requirements as you entered them`,
  unconfirmed: (name) => `No site in ${name} is confirmed to meet your requirements yet`,
};

export default function RegionNotice({ district, local, hasAlternatives, compact = false }: {
  district: string;
  local: SiteVerification[];
  hasAlternatives: boolean;
  compact?: boolean;
}) {
  const outcome = regionOutcome(local);
  if (outcome === "available") return null;
  const unavailable = outcome === "no_sites" || outcome === "none_suitable";
  const next = hasAlternatives
    ? `The sites shown from other districts are alternatives. They are not in ${district}.`
    : "No listed site in another district works either. Try a smaller IT load or land area.";
  const lines = outcome === "needs_change"
    ? local.filter((s) => s.group === "needs_change").map((s) => `${s.name}: works only if you change your design (${(s.changes ?? []).join("; ")})`)
    : outcome === "none_suitable"
      ? local.map((s) => `${s.name}: ${s.reasons.filter(Boolean).slice(0, 2).join(". ")}`)
      : [];

  return (
    <section role="alert" data-region-notice={outcome}
      className={`rounded-xl border-2 ${unavailable ? "border-rose-300 bg-rose-50 text-rose-900" : "border-amber-300 bg-amber-50 text-amber-900"} ${compact ? "p-3 text-xs leading-5" : "p-4 text-sm leading-6 sm:p-5"}`}>
      <h2 className={`font-bold ${compact ? "text-sm" : "text-lg"}`}>{HEADLINE[outcome](district)}</h2>
      <p className="mt-1">
        {outcome === "no_sites" && `We have no listed industrial site in ${district}. This means none is in our list, not that no land exists there.`}
        {outcome === "none_suitable" && `${local.length === 1 ? "The one site we list there does" : `None of the ${local.length} sites we list there`} ${local.length === 1 ? "not pass" : "passes"} our screening:`}
        {outcome === "needs_change" && "Over a resource limit as requested:"}
        {outcome === "unconfirmed" && `${local.filter((s) => s.group === "to_confirm").length} listed site(s) there may work, but land, water, power or limit details still need confirmation. See each card.`}
      </p>
      {lines.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          {lines.slice(0, compact ? 2 : 5).map((line) => <li key={line}>{line}</li>)}
        </ul>
      )}
      {lines.length > 0 && <p className="mt-1 opacity-90">District resource limits are simulated or estimated by Zerova, not official. This is screening, not a government decision.</p>}
      {outcome !== "unconfirmed" && <p className="mt-2 font-semibold">{next}</p>}
    </section>
  );
}
