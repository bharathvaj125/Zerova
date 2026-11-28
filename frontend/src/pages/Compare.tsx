// Owner: Lingesh — compare 2-3 sites side by side (work split page 8, task 5).
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { DEFAULT_REQUIREMENTS, describeRequirements, loadRequirements } from "../lib/requirements";
import { Card, EvidenceBadge, Gauge, StatusBadge, VerdictBadge } from "../components/ui";
import type { Num, SimulateResult, SiteVerification } from "../types";

const ROUTE_LABEL: Record<SiteVerification["land"]["route"], string> = {
  apply_allotment: "Government land: apply for allotment (TGIIC / TG-iPASS)",
  negotiate_owner: "Private land: negotiate with owner & verify title",
  not_permitted: "Not permitted (non-industrial zoning)",
  to_confirm: "Route to confirm with land authority",
};

const GW_LABEL: Record<SiteVerification["water"]["groundwater"], string> = {
  safe: "Safe (≤70%)",
  semi_critical: "Semi-critical (70–90%)",
  critical: "Critical (90–100%)",
  over_exploited: "Over-exploited (>100%)",
  unknown: "Unknown",
};

const GROUP_STYLE: Record<SiteVerification["group"], string> = {
  viable: "bg-green-100 text-green-800",
  to_confirm: "bg-amber-100 text-amber-800",
  needs_change: "bg-orange-100 text-orange-800",
  excluded: "bg-red-100 text-red-800",
};

function NumRow({ label, num, subtitle }: { label: string; num: Num; subtitle?: string | null }) {
  if (num.value === null) return null; // unpublished figures are left out rather than shown as "Unknown"
  return (
    <div className="flex items-start justify-between gap-2 py-1 text-xs">
      <div>
        <span className="text-muted">{label}</span>
        {subtitle && <p className="text-[11px] text-ink/80">{subtitle}</p>}
      </div>
      <span className="flex shrink-0 items-center gap-1.5 font-medium text-ink">
        <span>{num.value} {num.unit}</span>
        <EvidenceBadge evidence={num.evidence} />
      </span>
    </div>
  );
}

export default function Compare() {
  // the same inputs as the recommendation cards, so a site never shows two different scores
  const [saved] = useState(loadRequirements);
  const requirements = saved ?? DEFAULT_REQUIREMENTS;
  const [params] = useSearchParams();
  const asked = params.get("sites");
  const { data: sites, loading, error } = useApi(() => api.recommend(requirements));

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sims, setSims] = useState<Record<string, SimulateResult>>({});

  // Start with the site(s) the visitor came from, then fill up to 3 with the next best ones
  useEffect(() => {
    if (sites && sites.length > 0 && selectedIds.length === 0) {
      const known = new Set(sites.map((s) => s.site_id));
      const wanted = (asked ?? "").split(",").filter((id) => known.has(id));
      const rest = sites.map((s) => s.site_id).filter((id) => !wanted.includes(id));
      setSelectedIds([...wanted, ...rest].slice(0, 3));
    }
  }, [sites, selectedIds.length, asked]);

  const selectedSites = useMemo(() => {
    if (!sites) return [];
    return selectedIds
      .map((id) => sites.find((s) => s.site_id === id))
      .filter((s): s is SiteVerification => Boolean(s));
  }, [sites, selectedIds]);

  // Fetch API simulation for each selected site (never calculate in UI)
  useEffect(() => {
    let active = true;
    for (const site of selectedSites) {
      if (sims[site.site_id] || !site.proposal) continue;
      api
        .simulate(site.proposal)
        .then((res) => {
          if (active) setSims((prev) => ({ ...prev, [site.site_id]: res }));
        })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [selectedSites, sims]);

  const updateSlot = (slotIdx: number, newId: string) => {
    setSelectedIds((prev) => {
      const next = [...prev];
      next[slotIdx] = newId;
      return next;
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Compare candidate sites</h1>
          <p className="text-sm text-muted">
            Side-by-side land, water, nearest grid/STP infrastructure, and the local + upstream impact of adding your facility.
          </p>
          <p className="mt-1 text-xs text-muted">
            {saved ? "Your requirements: " : "Example requirements: "}
            <span>{describeRequirements(requirements)}</span>
            {" · "}
            <Link to="/company" className="font-semibold text-brand hover:underline">Change</Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/recommendations" className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-slate-50">
            Back to recommendations
          </Link>
          <Link to="/land-route" className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95">
            Land route guide
          </Link>
        </div>
      </div>

      {loading && <p className="text-sm text-muted">Loading candidate sites…</p>}
      {error && <p className="text-sm text-breach">Failed to load sites: {error}</p>}

      {sites && sites.length > 0 && (
        <>
          <Card title="Select up to 3 sites to compare">
            <div className="grid gap-3 md:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <label key={idx} className="block text-xs">
                  <span className="mb-1 block font-medium text-muted">Slot {idx + 1}</span>
                  <select
                    value={selectedIds[idx] ?? ""}
                    onChange={(e) => updateSlot(idx, e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                  >
                    <option value="">— None —</option>
                    {sites.map((s) => (
                      <option key={s.site_id} value={s.site_id}>
                        {s.name} ({s.district}) · {s.group.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </Card>

          <div className="grid gap-4 md:grid-cols-3">
            {selectedSites.map((s) => {
              const sim = sims[s.site_id];
              return (
                <Card key={s.site_id} className="flex flex-col justify-between space-y-4">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
                      <div>
                        <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${GROUP_STYLE[s.group]}`}>
                          {s.group.replaceAll("_", " ")}
                        </span>
                        <h2 className="mt-1 text-lg font-bold text-ink">{s.name}</h2>
                        <p className="text-xs text-muted">
                          {s.district} · {s.region_id}
                          {s.distance_km != null ? ` · ${s.distance_km.toFixed(1)} km from hub` : ""}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="text-[11px] text-muted">Site fit</span>
                        <p className="text-lg font-bold text-brand">
                          {s.rank_score !== null ? s.rank_score.toFixed(1) : "Unknown"}
                        </p>
                      </div>
                    </div>

                    {s.fit && (
                      <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-slate-50 p-2 text-center text-[10px]">
                        <div>
                          <span className="block text-muted">Env</span>
                          <strong className="text-xs text-ink">{s.fit.environment !== null ? Math.round(s.fit.environment) : "—"}</strong>
                        </div>
                        <div>
                          <span className="block text-muted">Power</span>
                          <strong className="text-xs text-ink">{s.fit.power_access !== null ? Math.round(s.fit.power_access) : "—"}</strong>
                        </div>
                        <div>
                          <span className="block text-muted">Water</span>
                          <strong className="text-xs text-ink">{s.fit.water_access !== null ? Math.round(s.fit.water_access) : "—"}</strong>
                        </div>
                        <div>
                          <span className="block text-muted">Known</span>
                          <strong className="text-xs text-ink">{s.fit.evidence_known !== null ? `${Math.round(s.fit.evidence_known)}%` : "—"}</strong>
                        </div>
                      </div>
                    )}

                    {/* Land */}
                    <section className="rounded-lg bg-slate-50 p-3">
                      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink">Land</h3>
                      <p className="mb-1.5 text-xs font-medium text-brand">{ROUTE_LABEL[s.land.route]}</p>
                      <div className="divide-y divide-slate-200/70">
                        <div className="flex justify-between py-1 text-xs">
                          <span className="text-muted">Zoning / Ownership</span>
                          <span className="font-medium capitalize text-ink">
                            {s.land.zoning.replace("_", "-")} · {s.land.ownership}
                          </span>
                        </div>
                        <NumRow label="Parcel area" num={s.land.area_acres} />
                        <NumRow label="Indicative price" num={s.land.price_cr} />
                        {s.land.land_cover && (
                          <div className="flex items-start justify-between gap-2 py-1 text-xs">
                            <span className="text-muted">Satellite cover (500 m)</span>
                            <span className="text-right font-medium capitalize text-ink">
                              {s.land.land_cover.dominant.replaceAll("_", " ")}{" "}
                              <EvidenceBadge evidence={s.land.land_cover.evidence} />
                            </span>
                          </div>
                        )}
                      </div>
                    </section>

                    {/* Water */}
                    <section className="rounded-lg bg-slate-50 p-3">
                      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink">Water</h3>
                      <div className="divide-y divide-slate-200/70">
                        <div className="flex justify-between py-1 text-xs">
                          <span className="text-muted">Groundwater</span>
                          <span className="font-medium text-ink">{GW_LABEL[s.water.groundwater]}</span>
                        </div>
                        <NumRow label="Extraction stage" num={s.water.groundwater_stage_pct} />
                        {s.water.water_stress && (
                          <div className="flex justify-between gap-2 py-1 text-xs">
                            <span className="text-muted">Baseline stress (WRI)</span>
                            <span className="text-right font-medium text-ink">{s.water.water_stress}</span>
                          </div>
                        )}
                        <NumRow label="Nearest reservoir" num={s.water.reservoir_km} subtitle={s.water.reservoir_name} />
                        <NumRow label="Nearest STP" num={s.water.stp_km} subtitle={s.water.stp_name} />
                        <NumRow label="Treated surplus" num={s.water.treated_surplus_mld} />
                        <div className="flex justify-between py-1 text-xs">
                          <span className="text-muted">Bulk supply</span>
                          <span className="font-medium capitalize text-ink">{s.water.bulk_supply.replace("_", " ")}</span>
                        </div>
                      </div>
                    </section>

                    {/* Power */}
                    <section className="rounded-lg bg-slate-50 p-3">
                      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink">Power</h3>
                      <div className="divide-y divide-slate-200/70">
                        <div className="flex justify-between py-1 text-xs">
                          <span className="text-muted">Connection</span>
                          <span className="font-medium capitalize text-ink">{s.power.connection.replace("_", " ")}</span>
                        </div>
                        <NumRow label="Substation distance" num={s.power.substation_km} subtitle={s.power.substation_name} />
                        <NumRow label="Substation voltage" num={s.power.substation_kv} />
                        <NumRow label="District generation" num={s.power.district_generation_mw} />
                        <NumRow label="Grid factor" num={s.power.grid_factor} />
                      </div>
                    </section>

                    {/* Simulated +1 Impact */}
                    <section className="rounded-lg border border-brand/20 bg-brand-light/40 p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink">
                          Impact of adding {s.proposal?.it_mw ?? "your"} MW IT
                        </h3>
                        {sim && <VerdictBadge verdict={sim.verdict} />}
                      </div>
                      {sim ? (
                        <div className="space-y-2.5">
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="text-muted">Impact score</span>
                            <span className="text-base font-bold text-ink">
                              {sim.score !== null ? `${Math.round(sim.score)} / 100` : "Unconfirmed"}
                            </span>
                          </div>
                          {sim.checks.map((c) => (
                            <div key={c.resource} className="space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <StatusBadge status={c.status} />
                                <EvidenceBadge evidence={c.limit.evidence} />
                              </div>
                              <Gauge value={c.pressure_after} label={c.resource.replace("_", " ")} />
                            </div>
                          ))}
                          <div className="grid grid-cols-2 gap-1.5 border-t border-brand/15 pt-2 text-[11px] text-muted">
                            <div>Peak power: <strong className="text-ink">{sim.footprint.peak_mw.toFixed(1)} MW</strong></div>
                            <div>Grid CO₂: <strong className="text-ink">{Math.round(sim.footprint.carbon_t).toLocaleString()} t/yr</strong></div>
                            <div>Local site water: <strong className="text-ink">{sim.footprint.site_water_mld.toFixed(3)} MLD</strong></div>
                            <div>
                              Power-plant water: <strong className="text-ink">{sim.footprint.generation_water_mld.toFixed(3)} MLD</strong>{" "}
                              <EvidenceBadge evidence="assumed" />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-muted">Loading simulation…</p>
                      )}
                    </section>

                    {s.reasons.length > 0 && (
                      <ul className="list-disc space-y-1 pl-4 text-xs text-muted">
                        {s.reasons.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    )}
                  </div>

                  <div className="flex gap-2 border-t border-slate-200 pt-3">
                    <Link
                      to={`/map?site=${s.site_id}`}
                      className="flex-1 rounded-lg border border-slate-200 py-1.5 text-center text-xs font-semibold text-ink hover:bg-slate-50"
                    >
                      View on 3D map
                    </Link>
                    <Link
                      to={`/authority?site=${s.site_id}`}
                      className="flex-1 rounded-lg bg-brand py-1.5 text-center text-xs font-semibold text-white hover:opacity-95"
                    >
                      Preview in 3D
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
