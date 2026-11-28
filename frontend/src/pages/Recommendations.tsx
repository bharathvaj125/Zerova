import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState, type FormEvent } from "react";
import { useLocation, Link } from "react-router-dom";
import { api, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { DEFAULT_REQUIREMENTS, describeRequirements, loadRequirements } from "../lib/requirements";
import { Card, Chip, EvidenceBadge, Skeleton, StatusBadge, VerdictBadge } from "../components/ui";
import type { Application, Evidence, Num, Requirements, SiteVerification, Status } from "../types";

const GROUPS: {
  id: SiteVerification["group"];
  title: string;
  description: string;
  status: Status;
}[] = [
  { id: "viable", title: "Viable", description: "Sites the recommendation service marked as meeting the selected requirements.", status: "ok" },
  { id: "to_confirm", title: "To Confirm", description: "Sites with land, water, power, or other evidence that still needs verification.", status: "warning" },
  { id: "excluded", title: "Excluded", description: "Sites the recommendation service marked as not meeting the selected requirements.", status: "breach" },
];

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

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand">Company workspace</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Recommended sites</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Review candidate locations, verification needs, and the evidence available for each site.</p>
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
          <Link to="/company" className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-[#0f5859] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Edit requirements</Link>
        </Card>
      )}

      {data && !loading && (
        <div className="space-y-9">
          <p className="text-sm text-muted">Sites are grouped and ordered as returned by the recommendation service. Numbers below include their source evidence labels.</p>
          {GROUPS.map((group) => {
            const sites = data.filter((site) => site.group === group.id);
            return (
              <section key={group.id} aria-labelledby={`group-${group.id}`}>
                <div className="mb-4 flex flex-wrap items-center gap-3 border-b border-slate-200 pb-3">
                  <h2 id={`group-${group.id}`} className="text-xl font-semibold text-ink">{group.title}</h2>
                  <StatusBadge status={group.status} />
                  <p className="basis-full text-sm text-muted sm:basis-auto">{group.description}</p>
                </div>
                {sites.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-6 text-sm text-muted">No sites were returned in this group.</p>
                ) : (
                  <div className="grid gap-4 xl:grid-cols-2">
                    <AnimatePresence initial={false}>
                      {sites.map((site, index) => (
                        <motion.div key={site.site_id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: Math.min(index * 0.025, 0.2) }}>
                          <SiteCard site={site} groupStatus={group.status} isFirstListed={index === 0} />
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SiteCard({ site, groupStatus, isFirstListed }: { site: SiteVerification; groupStatus: Status; isFirstListed: boolean }) {
  const knownVerificationNeeds = getVerificationNeeds(site);
  const displayReasons = site.reasons.filter(Boolean);
  const landDescription = `${LAND_OWNERSHIP_LABELS[site.land.ownership]} · ${LAND_ROUTE_LABELS[site.land.route]}`;

  return (
    <Card title={site.name || "Unnamed site"} className="h-full" actions={
      <div className="flex flex-wrap justify-end gap-2">
        <StatusBadge status={groupStatus} />
        {(site.group !== "excluded" || site.verdict === "reject") && (
          <span title="Preliminary engine screening, not an authority decision"><VerdictBadge verdict={site.verdict} /></span>
        )}
      </div>
    }>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <p className="text-sm text-muted">{site.district || "District not provided"}</p>
        {isFirstListed && site.group !== "excluded" && <Chip>First listed in group</Chip>}
      </div>
      {site.group !== "excluded" && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-100 py-3 text-sm">
          <span className="flex items-center gap-2">
            <span className="text-muted">Impact score</span>
            <span className="font-semibold tabular-nums text-ink">{site.score === null ? "Unknown" : `${Math.round(site.score)} / 100`}</span>
            <EvidenceBadge evidence={site.score_evidence} />
          </span>
          {site.rank_score !== null && (
            <span className="flex items-center gap-2">
              <span className="text-muted">Rank score</span>
              <span className="font-semibold tabular-nums text-ink">{site.rank_score.toLocaleString(undefined, { maximumFractionDigits: 1 })}</span>
            </span>
          )}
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

      <SendToAuthority site={site} />
    </Card>
  );
}

function SendToAuthority({ site }: { site: SiteVerification }) {
  const [open, setOpen] = useState(false);
  const [company, setCompany] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<Application | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canSend = site.group !== "excluded" && site.proposal !== null;
  const inputId = `company-${site.site_id}`;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!site.proposal) return;
    if (company.trim().length < 2) {
      setError("Enter your company name.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      setSent(await api.submitApplication(company.trim(), site.proposal, site.site_id));
    } catch (err) {
      setError(`The application was not sent. ${err instanceof Error ? err.message : "Try again."}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mt-5 border-t border-slate-100 pt-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Link
          to={`/map?site=${site.site_id}`}
          className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-brand px-3 text-sm font-semibold text-brand transition-colors hover:bg-brand-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          View on 3D Map
        </Link>
        {!sent && !open && (
          <button
            type="button"
            disabled={!canSend}
            onClick={() => setOpen(true)}
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-brand px-3 text-sm font-semibold text-white transition-colors hover:bg-[#0f5859] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            Send to Authority
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Link to={`/compare?sites=${site.site_id}`} className="font-semibold text-brand hover:underline">Compare this site</Link>
        <Link to={`/land-route${site.land.ownership === "unknown" ? "" : `?route=${site.land.ownership}`}`} className="font-semibold text-brand hover:underline">
          How to get this land
        </Link>
        <Link to="/glossary" className="text-muted hover:underline">What do these terms mean?</Link>
      </div>

      {!sent && open && (
        <form onSubmit={submit} noValidate className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <label htmlFor={inputId} className="block text-sm font-semibold text-ink">Company name</label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            <input
              id={inputId}
              type="text"
              maxLength={120}
              autoFocus
              value={company}
              onChange={(event) => { setCompany(event.target.value); setError(null); }}
              className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
            <button type="submit" disabled={sending} className="min-h-10 rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-[#0f5859] disabled:opacity-60">
              {sending ? "Sending…" : "Submit application"}
            </button>
            <button type="button" onClick={() => { setOpen(false); setError(null); }} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-ink">
              Cancel
            </button>
          </div>
          {error && <p className="mt-1.5 text-sm text-rose-700" role="alert">{error}</p>}
        </form>
      )}

      {sent && (
        <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900" role="status">
          {USE_MOCK ? "Mock mode: nothing was saved. " : `Sent to the authority as ${sent.id}. `}
          <Link to="/applications" className="font-semibold underline">View applications</Link>
        </p>
      )}

      <p className="mt-2 text-xs leading-5 text-muted">
        {canSend ? "Sending shares your company name and this design with the authority." : "Excluded sites cannot be sent. See the reasons above."}
      </p>
    </div>
  );
}

function DataGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-2 rounded-lg bg-slate-50 p-3">
      <Chip className="mb-1">{title}</Chip>
      {children}
    </div>
  );
}

function EvidenceValue({ label, value, detail }: { label: string; value: Num | null | undefined; detail?: string | null }) {
  const evidence: Evidence = value?.evidence ?? "unknown";
  const numericValue = value?.value;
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
