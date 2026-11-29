import TopicIcon, { TopicGlyph, topicFor } from "../components/TopicIcon";
import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { useLocation, Link } from "react-router-dom";
import { api, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { DEFAULT_REQUIREMENTS, describeRequirements, loadRequirements } from "../lib/requirements";
import { Card, Chip, EvidenceBadge, Skeleton, StatusBadge, VerdictBadge } from "../components/ui";
import RegionNotice, { regionOutcome, useDistrictName } from "../components/RegionNotice";
import { OWNERSHIP, OwnershipIcon, OwnershipTag, type Ownership } from "../components/OwnershipTag";
import type { Evidence, Num, Requirements, SiteVerification, Status } from "../types";

const GROUPS: {
  id: SiteVerification["group"];
  title: string;
  description: string;
  status: Status;
}[] = [
  { id: "viable", title: "Ready to apply", description: "Meets every requirement that can be checked.", status: "ok" },
  { id: "to_confirm", title: "To confirm", description: "Usable, but some land, water or power evidence still has to be confirmed.", status: "warning" },
  { id: "needs_change", title: "Works with a design change", description: "Over a resource limit as requested. The change shown on each card makes it pass.", status: "warning" },
  { id: "excluded", title: "Not suitable", description: "Zoning, area or a resource limit rules these out.", status: "breach" },
];

const GROUP_LABELS: Record<SiteVerification["group"], string> = {
  viable: "Ready to apply",
  to_confirm: "To confirm",
  needs_change: "Needs a change",
  excluded: "Not suitable",
};

/** Sites in other districts shown when the company picked one district. */
const ELSEWHERE_SHOWN = 4;

const LAND_ROUTE_LABELS: Record<SiteVerification["land"]["route"], string> = {
  apply_allotment: "Apply for allotment",
  negotiate_owner: "Negotiate with owner",
  not_permitted: "Not permitted for data centre use",
  to_confirm: "Acquisition route to confirm",
};

const LAND_OWNERSHIP_LABELS: Record<SiteVerification["land"]["ownership"], string> = {
  government: "Government land",
  private: "Private land",
  unknown: "Ownership unknown",
};

const LISTING_LABELS: Record<SiteVerification["land"]["listing"], string> = {
  available: "Listed as available",
  allotted: "Already allotted",
  lead: "Lead only, availability to confirm",
  unknown: "Not published",
};

const VERIFICATION_LABELS: Record<string, string> = {
  land: "Land route",
  water: "Water supply",
  groundwater: "Groundwater classification",
  power: "Power connection",
};

export default function Recommendations() {
  const location = useLocation();
  const saved = useMemo(() => (location.state as Requirements | null) ?? loadRequirements(), [location.state]);
  const requirements = saved ?? DEFAULT_REQUIREMENTS;
  const { data, loading, error } = useApi(() => api.recommend(requirements), [requirements]);
  const district = useDistrictName(requirements.region);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand">Investor &amp; planner workspace</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Recommended sites</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Every listed site is checked for land, water and power against your requirements, then ranked.</p>
        </div>
        {USE_MOCK && <Chip>Demo recommendations</Chip>}
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <p className="min-w-0 text-sm text-ink">
          <span className="font-semibold">{saved ? "Your requirements: " : "Example requirements: "}</span>
          <span>{describeRequirements(requirements)}</span>
        </p>
        <Link to="/company" className="text-sm font-semibold text-brand hover:underline">{saved ? "Change requirements" : "Enter your own"}</Link>
      </div>

      {loading && <RecommendationsLoading />}

      {error && !loading && (
        <Card title="Recommendations could not be loaded" className="border-rose-200">
          <p className="text-sm text-rose-800">{error}</p>
          <p className="mt-2 text-sm text-muted">Check the connection and return to your requirements before trying again.</p>
          <Link to="/company" className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Edit requirements</Link>
        </Card>
      )}

      {data && !loading && <Results sites={data} pickedDistrict={Boolean(requirements.region)} district={district} />}
    </div>
  );
}

function Results({ sites, pickedDistrict, district }: { sites: SiteVerification[]; pickedDistrict: boolean; district: string }) {
  const local = sites.filter((site) => site.in_region !== false);
  const elsewhere = sites.filter((site) => site.in_region === false && site.group !== "excluded").slice(0, ELSEWHERE_SHOWN);
  const localUsable = local.filter((site) => site.group !== "excluded");
  // a site that works as requested elsewhere comes before one at home that only works with a different design
  const asRequested = (site: SiteVerification) => site.group === "viable" || site.group === "to_confirm";
  const best = localUsable.find(asRequested) ?? elsewhere.find(asRequested) ?? localUsable[0] ?? elsewhere[0];
  const outcome = pickedDistrict ? regionOutcome(local) : "available";
  // a view over the same results: it hides cards, and changes neither the ranking, the best match nor the notice
  const [owner, setOwner] = useState<Ownership | "all">("all");
  const ofOwner = (site: SiteVerification) => owner === "all" || site.land.ownership === owner;
  const shownLocal = local.filter(ofOwner);
  const shownElsewhere = sites.filter((site) => site.in_region === false && site.group !== "excluded" && ofOwner(site)).slice(0, ELSEWHERE_SHOWN);

  return (
    <div className="space-y-9">
      {pickedDistrict && <RegionNotice district={district} local={local} hasAlternatives={elsewhere.length > 0} />}

      {best ? <BestMatch site={best} label={pickedDistrict && best.in_region === false ? `Best alternative, outside ${district}` : "Best match"} /> : (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900" role="status">
          No listed site meets these requirements. Try a smaller area or a smaller IT load.
        </p>
      )}

      <OwnershipBar sites={sites} value={owner} onChange={setOwner} />
      {owner !== "all" && !shownLocal.some((s) => s.group !== "excluded") && (!pickedDistrict || shownElsewhere.length === 0) && (
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-muted" role="status">No suggested site is in this land group. Choose another group or “All land”.</p>
      )}

      {GROUPS.filter((group) => group.id !== "excluded").map((group) => {
        const matching = shownLocal.filter((site) => site.group === group.id);
        if (matching.length === 0) return null;
        return (
          <section key={group.id} aria-labelledby={`group-${group.id}`}>
            <GroupHeading id={`group-${group.id}`} title={`${group.title} (${matching.length})`} status={group.status} description={group.description} />
            <CardGrid sites={matching} />
          </section>
        );
      })}

      {pickedDistrict && shownElsewhere.length > 0 && (
        <section aria-labelledby="group-elsewhere">
          <GroupHeading id="group-elsewhere" title={outcome === "available" ? "Other districts to consider" : `Alternatives outside ${district}`} status="unknown" description={`These are not in ${district}. Each shows its distance from the district centre.`} />
          <CardGrid sites={shownElsewhere} />
        </section>
      )}

      <NotSuitable sites={shownLocal.filter((site) => site.group === "excluded")} />
    </div>
  );
}

/** The suggested sites split by who the land belongs to, as far as our list says. */
function OwnershipBar({ sites, value, onChange }: { sites: SiteVerification[]; value: Ownership | "all"; onChange: (v: Ownership | "all") => void }) {
  const count = (o: Ownership) => sites.filter((s) => s.land.ownership === o).length;
  const choices: (Ownership | "all")[] = ["all", "government", "private", "unknown"];
  return (
    <section aria-label="Land ownership" className="zv-card rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-ink">Government or private land</h2>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Show sites by land ownership">
        {choices.map((id) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition ${value === id ? "border-brand bg-brand text-white" : "border-slate-200 text-ink hover:border-brand"}`}>
            {id !== "all" && <OwnershipIcon ownership={id} className="h-4 w-4" />}
            {id === "all" ? "All land" : OWNERSHIP[id].short}
            <span className="tabular-nums opacity-80">{id === "all" ? sites.length : count(id)}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs leading-5 text-muted">Ownership is as entered in our site list and is not checked against land records. Demo sites are made up. This only changes which cards you see.</p>
    </section>
  );
}

function GroupHeading({ id, title, status, description }: { id: string; title: string; status: Status; description: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 border-b border-slate-200 pb-3">
      <h2 id={id} className="text-xl font-semibold text-ink">{title}</h2>
      {status !== "unknown" && <StatusBadge status={status} />}
      <p className="basis-full text-sm text-muted sm:basis-auto">{description}</p>
    </div>
  );
}

function CardGrid({ sites }: { sites: SiteVerification[] }) {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <AnimatePresence initial={false}>
        {sites.map((site, index) => (
          <motion.div key={site.site_id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: Math.min(index * 0.025, 0.2) }}>
            <SiteCard site={site} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function BestMatch({ site, label }: { site: SiteVerification; label: string }) {
  return (
    <section aria-label={label} className="rounded-xl border border-brand/30 bg-brand-light px-4 py-4 sm:px-5">
      <p className="text-xs font-bold uppercase tracking-wider text-brand">{label}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold text-ink">{site.name}</h2>
        <span className="text-sm text-muted">{site.district}</span>
        <OwnershipTag ownership={site.land.ownership} evidence={site.site_id.startsWith("demo-") ? "simulated" : "reported"} />
        <Chip>{GROUP_LABELS[site.group]}</Chip>
      </div>
      <p className="mt-1.5 text-sm leading-6 text-ink">
        {site.score === null ? "Impact not scored yet" : `Impact score ${Math.round(site.score)} of 100`}
        {site.rank_score !== null ? ` · site fit ${Math.round(site.rank_score)} of 100` : ""}
        {site.changes && site.changes.length > 0 ? ` · change needed: ${site.changes.join("; ")}` : ""}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <a href={`#site-${site.site_id}`} className="font-semibold text-brand hover:underline">See the full checks</a>
        <Link to={`/map?site=${site.site_id}`} className="font-semibold text-brand hover:underline">Show it on the 3D map</Link>
        <Link to={`/authority?site=${site.site_id}`} className="font-semibold text-brand hover:underline">Preview the building in 3D</Link>
      </div>
    </section>
  );
}

function NotSuitable({ sites }: { sites: SiteVerification[] }) {
  if (sites.length === 0) return null;
  return (
    <details className="rounded-xl border border-slate-200 bg-white p-4">
      <summary className="cursor-pointer text-sm font-semibold text-ink">Not suitable ({sites.length}): see why</summary>
      <ul className="mt-3 divide-y divide-slate-100">
        {sites.map((site) => (
          <li key={site.site_id} className="py-2.5 text-sm">
            <p className="font-medium text-ink">{site.name} <span className="font-normal text-muted">· {site.district}</span></p>
            <p className="mt-0.5 text-muted">{site.reasons.filter(Boolean).join(". ")}</p>
            <Link to={`/map?site=${site.site_id}`} className="text-xs font-semibold text-brand hover:underline">Show on the 3D map</Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

function SiteCard({ site }: { site: SiteVerification }) {
  const knownVerificationNeeds = getVerificationNeeds(site);
  const displayReasons = site.reasons.filter(Boolean);
  const landDescription = `${LAND_OWNERSHIP_LABELS[site.land.ownership]} · ${LAND_ROUTE_LABELS[site.land.route]}`;

  return (
    <div id={`site-${site.site_id}`} className="scroll-mt-24">
    <Card title={site.name || "Unnamed site"} actions={
      <div className="flex flex-wrap justify-end gap-2">
        {(site.group !== "excluded" || site.verdict === "reject") && (
          <span title="Preliminary engine screening, not an authority decision"><VerdictBadge verdict={site.verdict} /></span>
        )}
      </div>
    }>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <p className="text-sm text-muted">
          {site.district || "District not provided"}
          {site.in_region === false && site.distance_km != null ? ` · ${Math.round(site.distance_km)} km from your district` : ""}
        </p>
        <span className="flex flex-wrap items-center gap-2">
          <OwnershipTag ownership={site.land.ownership} evidence={site.site_id.startsWith("demo-") ? "simulated" : "reported"} />
          <Chip>{GROUP_LABELS[site.group]}</Chip>
        </span>
      </div>
      {site.changes && site.changes.length > 0 && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-semibold text-ink">Change needed: {site.changes.join("; ")}</p>
          <p className="mt-1 text-xs leading-5 text-amber-900">
            As you asked for it, the result is {site.requested_score == null ? "not scored" : `${Math.round(site.requested_score)} of 100`} (reject).
            The figures below are for the changed design.
          </p>
        </div>
      )}
      {site.group !== "excluded" && (
        <div className="border-b border-slate-100 py-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <span className="flex items-center gap-2">
              <span className="text-muted">Impact score</span>
              <span className="font-semibold tabular-nums text-ink">{site.score === null ? "Unknown" : `${Math.round(site.score)} / 100`}</span>
              <EvidenceBadge evidence={site.score_evidence} />
            </span>
            {site.rank_score !== null && (
              <span className="flex items-center gap-2">
                <span className="text-muted">Site fit</span>
                <span className="font-semibold tabular-nums text-ink">{Math.round(site.rank_score)} / 100</span>
              </span>
            )}
          </div>
          <FitBreakdown site={site} />
        </div>
      )}
      <p className="mt-3 text-xs text-muted">Screening results are preliminary engine checks for your facility on this site. Only the authority can approve or reject.</p>

      <div className="grid gap-4 py-4 sm:grid-cols-3">
        <DataGroup title="Land">
          <p className="text-xs leading-5 text-muted">{landDescription}</p>
          <p className="text-xs leading-5 text-muted">Listing: {LISTING_LABELS[site.land.listing]}</p>
          <EvidenceValue label="Site area" value={site.land.area_acres} />
          <EvidenceValue label="Asking price" value={site.land.price_cr} />
          <p className="text-xs text-muted">Zoning: {formatCategory(site.land.zoning)}</p>
        </DataGroup>
        <DataGroup title="Water">
          <p className="text-xs text-muted">Groundwater: {formatCategory(site.water.groundwater)}</p>
          <p className="text-xs text-muted">Bulk supply: {formatCategory(site.water.bulk_supply)}</p>
          <EvidenceValue label="Groundwater stage" value={site.water.groundwater_stage_pct} />
          <EvidenceValue label="Treated surplus" value={site.water.treated_surplus_mld} />
          <EvidenceValue label="Nearest reservoir" value={site.water.reservoir_km} detail={site.water.reservoir_name} />
          <EvidenceValue label="Nearest treatment plant" value={site.water.stp_km} detail={site.water.stp_name} />
        </DataGroup>
        <DataGroup title="Power">
          <p className="text-xs text-muted">Connection: {formatCategory(site.power.connection)}</p>
          <EvidenceValue label="Substation distance" value={site.power.substation_km} detail={site.power.substation_name} />
          <EvidenceValue label="Substation voltage" value={site.power.substation_kv} />
          <EvidenceValue label="District generation" value={site.power.district_generation_mw} />
          <EvidenceValue label="Grid factor" value={site.power.grid_factor} />
        </DataGroup>
      </div>

      {site.group === "to_confirm" && (
        <div className="border-t border-slate-100 py-4">
          <h3 className="text-sm font-semibold text-ink">Needs confirmation</h3>
          {knownVerificationNeeds.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {knownVerificationNeeds.map((need) => <Chip key={need}>{need}</Chip>)}
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted">The response marks this site for confirmation but does not identify a specific field.</p>
          )}
        </div>
      )}

      <NotPublished site={site} />

      <FootprintPreview site={site} />

      <div className="border-t border-slate-100 pt-4">
        <h3 className="text-sm font-semibold text-ink">Recommendation reasons</h3>
        {displayReasons.length > 0 ? (
          <ul className="mt-2 space-y-1.5 text-sm leading-5 text-slate-700">
            {displayReasons.map((reason, index) => (
              <li key={`${index}-${reason}`} className="flex flex-wrap items-start gap-2">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                <span className="min-w-0 flex-1">{reason}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">No reason was provided in the recommendation data.</p>
        )}
        {site.group === "excluded" && displayReasons.length === 0 && <p className="mt-2 text-sm font-medium text-rose-800">No exclusion reason was provided by the API.</p>}
      </div>

      <NextSteps site={site} />
    </Card>
    </div>
  );
}

const FIT_PARTS: { key: "environment" | "power_access" | "water_access" | "evidence_known"; label: string; weight: string; hint: string }[] = [
  { key: "environment", label: "Resource impact", weight: "40%", hint: "The impact score of your facility here" },
  { key: "power_access", label: "Power access", weight: "20%", hint: "Distance to the nearest substation" },
  { key: "water_access", label: "Water access", weight: "20%", hint: "Distance to water and the groundwater category" },
  { key: "evidence_known", label: "Evidence published", weight: "20%", hint: "How much about the land, water and power is published and confirmed" },
];

const FIT_TOPIC = { environment: "impact", power_access: "power", water_access: "water", evidence_known: "evidence" } as const;

/** Why a site is ranked where it is. Weights are assumed and shown so the company can judge them. */
function FitBreakdown({ site }: { site: SiteVerification }) {
  const fit = site.fit;
  if (!fit) return null;
  return (
    <div className="mt-3 grid gap-x-5 gap-y-2 sm:grid-cols-2">
      {FIT_PARTS.map(({ key, label, weight, hint }) => {
        const value = fit[key];
        return (
          <div key={key} title={hint}>
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 text-muted"><span className="text-brand"><TopicGlyph topic={FIT_TOPIC[key]} className="h-3.5 w-3.5" /></span>{label} <span className="text-[10px]">({weight})</span></span>
              <span className="font-semibold tabular-nums text-ink">{value === null ? "Unknown" : Math.round(value)}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-brand" style={{ width: `${value ?? 0}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function NextSteps({ site }: { site: SiteVerification }) {
  return (
    <div className="mt-5 border-t border-slate-100 pt-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Link to={`/authority?site=${site.site_id}`} className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-brand px-3 text-sm font-semibold text-white transition-colors hover:bg-brand-dark">
          See the impact in 3D
        </Link>
        <Link to={`/map?site=${site.site_id}`} className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-brand px-3 text-sm font-semibold text-brand transition-colors hover:bg-brand-light">
          View on 3D Map
        </Link>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Link to={`/compare?sites=${site.site_id}`} className="font-semibold text-brand hover:underline">Compare this site</Link>
        <Link to={`/land-route${site.land.ownership === "unknown" ? "" : `?route=${site.land.ownership}`}`} className="font-semibold text-brand hover:underline">How to get this land</Link>
        <Link to="/glossary" className="text-muted hover:underline">What do these terms mean?</Link>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted">
        To build here, buy the land and complete the government procedures offline. The authority then reviews your request.
      </p>
    </div>
  );
}

/** One line for what nobody has published, instead of a row of "Unknown" for each item. */
function NotPublished({ site }: { site: SiteVerification }) {
  const missing = ([
    ["site area", site.land.area_acres.value],
    ["land price", site.land.price_cr.value],
    ["spare treated water", site.water.treated_surplus_mld.value],
    ["district generation", site.power.district_generation_mw.value],
  ] as [string, number | null][]).filter(([, value]) => value === null).map(([name]) => name);
  if (!missing.length) return null;
  return (
    <p className="mb-4 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-muted">
      <span className="font-semibold text-ink">Not published for this site:</span> {missing.join(", ")}. Confirm with the land provider or utility.
    </p>
  );
}

function DataGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-2 rounded-lg bg-slate-50 p-3">
      <div className="mb-1 flex items-center gap-2"><TopicIcon size="sm" topic={topicFor(title)} /><Chip>{title}</Chip></div>
      {children}
    </div>
  );
}

function EvidenceValue({ label, value, detail }: { label: string; value: Num | null | undefined; detail?: string | null }) {
  const evidence: Evidence = value?.evidence ?? "unknown";
  const numericValue = value?.value;
  if (numericValue === null || numericValue === undefined) return null; // listed once under "Not published"
  const formattedValue = typeof numericValue === "number" && Number.isFinite(numericValue)
    ? `${numericValue.toLocaleString(undefined, { maximumFractionDigits: 2 })}${value?.unit ? ` ${value.unit}` : ""}`
    : "Unknown";

  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
        <span className="break-words text-xs font-semibold text-ink">{formattedValue}</span>
        <EvidenceBadge evidence={evidence} />
      </div>
      {detail && <p className="break-words text-xs text-muted">{detail}</p>}
    </div>
  );
}

function FootprintPreview({ site }: { site: SiteVerification }) {
  const f = site.footprint;
  if (!f) return null;
  const rows: [string, string][] = [
    ["Peak power", `${f.peak_mw.toLocaleString(undefined, { maximumFractionDigits: 1 })} MW`],
    ["Electricity a year", `${Math.round(f.facility_mwh).toLocaleString()} MWh`],
    ["Site water", `${f.site_water_mld.toFixed(3)} MLD`],
    ["CO2 a year", `${Math.round(f.carbon_t).toLocaleString()} t`],
    ["Campus area", `${f.campus_ha.toFixed(2)} ha`],
  ];
  return (
    <section aria-label={`Footprint preview for ${site.name}`} className="border-t border-slate-100 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-ink">Your footprint on this site</h3>
        <EvidenceBadge evidence="estimated" />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 break-words text-xs font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function getVerificationNeeds(site: SiteVerification) {
  const needs: string[] = [];
  if (site.land.route === "to_confirm" || site.land.ownership === "unknown" || site.land.zoning === "unknown") needs.push(VERIFICATION_LABELS.land);
  if (site.water.bulk_supply === "to_confirm" || site.water.bulk_supply === "unknown") needs.push(VERIFICATION_LABELS.water);
  if (site.water.groundwater === "unknown") needs.push(VERIFICATION_LABELS.groundwater);
  if (site.power.connection === "to_confirm" || site.power.connection === "unknown") needs.push(VERIFICATION_LABELS.power);
  return [...new Set(needs)];
}

function formatCategory(value: string | null | undefined) {
  if (!value || value === "unknown") return "Unknown";
  return value.replaceAll("_", " ");
}

function RecommendationsLoading() {
  return (
    <div className="space-y-8" aria-label="Loading recommendations" aria-busy="true">
      {[0, 1, 2].map((group) => (
        <section key={group} className="space-y-3">
          <Skeleton width={180} height={28} />
          <div className="grid gap-4 xl:grid-cols-2">
            {[0, 1].map((card) => <Skeleton key={card} variant="rectangular" height={300} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
