import TopicIcon, { TopicGlyph, topicFor } from "../components/TopicIcon";
import PageHero from "../components/PageHero";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Card, Chip, Skeleton } from "../components/ui";
import { CountUp, Ring, groundwaterClass } from "../components/viz";
import { DISTRICT_FACTS, LIMIT_NOTE, MEASURES, type MeasureKey } from "../lib/districtMeasures";

interface RegionSummary {
  region_id: string;
  name: string;
  district: string | null;
  pilot: boolean;
  groundwater_stage_pct: number | null;
  facilities: number | null;
  reported_it_mw: number | null;
  investment_notes: string[];
  water_stress_label: string | null;
  water_stress_score: number | null;
  population: number | null;
  approved_mw: number | null;
  approved_count: number;
  jobs_disclosed: number | null;
  applications: number | null;
  grid_mw: number | null;
  freshwater_mld: number | null;
  reclaimed_mld: number | null;
  land_ha: number | null;
}

interface AnalystSummary {
  regions: RegionSummary[];
  evidence?: string;
  note?: string;
}

type DistrictFilter = "all" | "pilot";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readSummary(value: Record<string, unknown> | null): AnalystSummary {
  if (!value || !Array.isArray(value.regions)) return { regions: [] };

  const regions = value.regions.flatMap((item): RegionSummary[] => {
    if (!isRecord(item) || typeof item.region_id !== "string") return [];
    return [{
      region_id: item.region_id,
      name: typeof item.name === "string" ? item.name : "",
      district: typeof item.district === "string" ? item.district : null,
      pilot: item.pilot === true,
      groundwater_stage_pct: readNumber(item.groundwater_stage_pct),
      facilities: readNumber(item.facilities),
      reported_it_mw: readNumber(item.reported_it_mw),
      investment_notes: Array.isArray(item.investment_notes) ? item.investment_notes.filter((v): v is string => typeof v === "string") : [],
      water_stress_label: typeof item.water_stress_label === "string" ? item.water_stress_label : null,
      water_stress_score: readNumber(item.water_stress_score),
      population: readNumber(item.population),
      approved_mw: readNumber((item.committed as { grid_mw?: unknown } | null | undefined)?.grid_mw),
      approved_count: (item.committed as { applications?: unknown[] } | null | undefined)?.applications?.length ?? 0,
      jobs_disclosed: readNumber(item.jobs_disclosed),
      applications: readNumber(item.applications),
      grid_mw: readNumber(item.grid_mw),
      freshwater_mld: readNumber(item.freshwater_mld),
      reclaimed_mld: readNumber(item.reclaimed_mld),
      land_ha: readNumber(item.land_ha),
    }];
  });

  return {
    regions,
    evidence: typeof value.evidence === "string" ? value.evidence : undefined,
    note: typeof value.note === "string" ? value.note : undefined,
  };
}

function csvCell(value: string | number | boolean | null) {
  if (value === null) return "";
  return `"${String(value).replaceAll('"', '""')}"`;
}

function downloadCsv(regions: RegionSummary[]) {
  const columns: { label: string; value: (region: RegionSummary) => string | number | boolean | null }[] = [
    { label: "District", value: (region) => region.district ?? region.name },
    { label: "Region ID", value: (region) => region.region_id },
    { label: "Pilot area", value: (region) => region.pilot },
    { label: "Limit basis", value: (region) => (region.pilot ? "Simulated pilot" : "Estimated by Zerova, not official") },
    { label: "Recorded facilities", value: (region) => region.facilities },
    { label: "Applications", value: (region) => region.applications },
    { label: "Reported IT capacity (MW)", value: (region) => region.reported_it_mw },
    { label: "Jobs disclosed", value: (region) => region.jobs_disclosed },
    { label: "Grid pressure ratio", value: (region) => region.grid_mw },
    { label: "Freshwater pressure ratio", value: (region) => region.freshwater_mld },
    { label: "Reclaimed water pressure ratio", value: (region) => region.reclaimed_mld },
    { label: "Land pressure ratio", value: (region) => region.land_ha },
    { label: "Groundwater stage (%)", value: (region) => region.groundwater_stage_pct },
    { label: "Water stress score (0-5)", value: (region) => region.water_stress_score },
    { label: "Population (2025 estimate)", value: (region) => region.population },
    { label: "Area (km2)", value: (region) => DISTRICT_FACTS[region.region_id]?.area_km2 ?? null },
    { label: "Substations mapped", value: (region) => DISTRICT_FACTS[region.region_id]?.substations ?? null },
    { label: "Power plants mapped", value: (region) => DISTRICT_FACTS[region.region_id]?.power_plants ?? null },
    { label: "Reservoirs mapped", value: (region) => DISTRICT_FACTS[region.region_id]?.reservoirs ?? null },
    { label: "Sewage plants mapped", value: (region) => DISTRICT_FACTS[region.region_id]?.stp ?? null },
    { label: "Groundwater available for future use (MLD, CGWB)", value: (region) => DISTRICT_FACTS[region.region_id]?.groundwater_available_mld ?? null },
    { label: "Vacant TGIIC plot area (ha)", value: (region) => DISTRICT_FACTS[region.region_id]?.vacant_plot_ha ?? null },
    { label: "Estimated spare grid power (MW)", value: (region) => DISTRICT_FACTS[region.region_id]?.spare_grid_mw ?? null },
    { label: "Estimated spare freshwater (MLD)", value: (region) => DISTRICT_FACTS[region.region_id]?.spare_freshwater_mld ?? null },
    { label: "Estimated spare treated water (MLD)", value: (region) => DISTRICT_FACTS[region.region_id]?.spare_reclaimed_mld ?? null },
  ];
  const rows = [
    columns.map((column) => csvCell(column.label)).join(","),
    ...regions.map((region) => columns.map((column) => csvCell(column.value(region))).join(",")),
  ];
  const blob = new Blob(["\uFEFF", rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "zerova-district-comparison.csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const nameOf = (r: RegionSummary) => r.district ?? r.name;
const panel = "zv-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
const PICK_COLOURS = ["#0ea5e9", "#a855f7", "#f59e0b"];

export default function AnalystDash() {
  const { data: rawData, loading, error } = useApi(() => api.analystSummary());
  const [districtFilter, setDistrictFilter] = useState<DistrictFilter>("all");
  const [metricKey, setMetricKey] = useState<MeasureKey>("groundwater");
  const [picked, setPicked] = useState<string[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const summary = readSummary(rawData);
  const regions = summary.regions.filter((region) => districtFilter === "all" || region.pilot);
  // a metric that only pilot districts have, or that nobody has, is never offered as an empty chart
  const available = MEASURES.filter((m) => regions.some((r) => m.value(r) !== null));
  const metric = available.find((m) => m.key === metricKey) ?? available[0] ?? MEASURES[0];
  const ranked = regions
    .flatMap((region) => {
      const value = metric.value(region);
      return value === null ? [] : [{ region, value }];
    })
    .sort((x, y) => y.value - x.value);
  const visible = showAll ? ranked : ranked.slice(0, 12);
  const top = Math.max(metric.limit ? 100 : 1, ...ranked.map((row) => row.value));
  // start with the two districts where groundwater is under most strain
  const chosen = picked ?? [...summary.regions].sort((x, y) => (y.groundwater_stage_pct ?? 0) - (x.groundwater_stage_pct ?? 0)).slice(0, 2).map((r) => r.region_id);
  const compared = chosen.flatMap((id) => summary.regions.filter((r) => r.region_id === id));
  const toggle = (id: string) => setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id].slice(-3));
  const total = (value: (r: RegionSummary) => number | null) => regions.reduce((sum, r) => sum + (value(r) ?? 0), 0);
  const stretched = regions.filter((r) => (r.groundwater_stage_pct ?? 0) > 70).length;
  const highStress = regions.filter((r) => (r.water_stress_score ?? 0) >= 4).length;
  const kpis = [
    { label: "Districts in view", value: regions.length },
    { label: "Groundwater use above 70%", value: stretched },
    { label: "Extremely high water stress", value: highStress },
    { label: "People living there (millions)", value: Math.round(total((r) => r.population) / 100000) / 10 },
    { label: "Data centres listed", value: total((r) => r.facilities) },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 pb-8">
      <PageHero
        eyebrow="District comparison"
        title="Where is the room, and where is the strain?"
        text="Pick a measure to rank the districts, then tap up to three to set them side by side."
        controls={
          <>
            {USE_MOCK && <Chip>Demo data</Chip>}
            <div role="group" aria-label="Districts to compare" className="inline-flex rounded-full border border-white/20 bg-black/30 p-1 text-sm font-semibold">
              {([["all", "All 33"], ["pilot", "Pilot 4"]] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={districtFilter === id} onClick={() => { setDistrictFilter(id); setShowAll(false); }} className={`rounded-full px-3.5 py-1.5 ${districtFilter === id ? "bg-lime-300 text-[#04210f]" : "text-[#ecfdf5] hover:bg-white/10"}`}>{label}</button>
              ))}
            </div>
            <button type="button" onClick={() => downloadCsv(regions)} disabled={!regions.length} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-lime-300/60 bg-black/30 px-4 text-sm font-semibold text-[#ecfdf5] hover:bg-white/10 disabled:opacity-50">
              <DownloadIcon />
              Download CSV
            </button>
          </>
        }
      />

      {loading && <AnalystLoading />}

      {!loading && error && (
        <Card title="District comparison unavailable" className="border-rose-200">
          <p className="text-sm text-rose-800">{error}</p>
        </Card>
      )}

      {!loading && !error && rawData && regions.length === 0 && (
        <Card title="No regional data available">
          <p className="text-sm text-muted">The summary did not return any district rows.</p>
        </Card>
      )}

      {!loading && !error && rawData && regions.length > 0 && (
        <>
          <section aria-label="At a glance" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
            {kpis.map((kpi, i) => (
              <motion.div key={kpi.label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className={panel}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-3xl font-bold tabular-nums text-brand"><CountUp value={kpi.value} digits={1} /></p>
                  <TopicIcon topic={topicFor(kpi.label)} />
                </div>
                <p className="mt-1 text-xs leading-4 text-muted">{kpi.label}</p>
              </motion.div>
            ))}
          </section>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <section aria-label="Ranking" className={`${panel} min-w-0`}>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Measure">
                {available.map((m) => (
                  <button key={m.key} type="button" aria-pressed={metric.key === m.key} onClick={() => { setMetricKey(m.key); setShowAll(false); }} className={`inline-flex items-center gap-1.5 shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium transition ${metric.key === m.key ? "border-brand bg-brand text-white" : "border-slate-200 text-ink hover:border-brand"}`}><TopicGlyph topic={topicFor(m.label)} />{m.label}</button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">{metric.help} Source: {metric.source}.{metric.limit || metric.estimate ? ` ${LIMIT_NOTE}` : ""}</p>
              <ul className="mt-3 space-y-1.5">
                <AnimatePresence initial={false} mode="popLayout">
                  {visible.map(({ region, value }, i) => {
                    const slot = chosen.indexOf(region.region_id);
                    return (
                      <motion.li key={region.region_id} layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 30 }}>
                        <button type="button" onClick={() => toggle(region.region_id)} aria-pressed={slot >= 0} className={`block w-full rounded-xl border px-3 py-2 text-left transition ${slot >= 0 ? "border-brand bg-brand-light" : "border-transparent hover:bg-slate-50"}`}>
                          <span className="flex items-center justify-between gap-2 text-sm">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: slot >= 0 ? PICK_COLOURS[slot] : "#64857a" }}>{i + 1}</span>
                              <span className="truncate font-medium text-ink">{nameOf(region)}</span>
                            </span>
                            <span className="shrink-0 font-bold tabular-nums text-ink">{value.toLocaleString()}{metric.unit}</span>
                          </span>
                          <span className="relative mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-100">
                            <motion.span className="absolute inset-y-0 left-0 rounded-full" initial={{ width: 0 }} animate={{ width: `${(value / top) * 100}%`, backgroundColor: metric.colour(value, top) }} transition={{ duration: 0.7 }} />
                          </span>
                        </button>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
              {ranked.length > 12 && <button type="button" onClick={() => setShowAll(!showAll)} className="mt-2 text-sm font-semibold text-brand hover:underline">{showAll ? "Show the top 12" : `Show all ${ranked.length}`}</button>}
              {ranked.length < regions.length && <p className="mt-2 text-xs text-muted">{regions.length - ranked.length} other districts have no figure for this measure and are left out.</p>}
            </section>

            <section aria-label="Side by side" className="space-y-3 lg:sticky lg:top-0">
              <h2 className="text-lg font-semibold text-ink">Side by side</h2>
              {compared.length === 0 && <p className={`${panel} text-sm text-muted`}>Tap a district in the ranking to compare it.</p>}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <AnimatePresence mode="popLayout">
                  {compared.map((region, i) => <CompareCard key={region.region_id} region={region} colour={PICK_COLOURS[i]} onRemove={() => toggle(region.region_id)} />)}
                </AnimatePresence>
              </div>
              {compared.length >= 2 && <Verdicts regions={compared} />}
            </section>
          </div>

          <HeatGrid regions={regions} chosen={chosen} onPick={toggle} />

          {summary.note && <p className="text-xs leading-5 text-muted">{summary.note} Evidence coverage: {summary.evidence ?? "not specified"}.</p>}
        </>
      )}
    </div>
  );
}

/** One district's burden, water background and whatever has been published in return. */
function CompareCard({ region, colour, onRemove }: { region: RegionSummary; colour: string; onRemove: () => void }) {
  const rings = !region.pilot ? [] : ([["Grid", region.grid_mw], ["Freshwater", region.freshwater_mld], ["Treated", region.reclaimed_mld], ["Land", region.land_ha]] as const).filter((r) => r[1] !== null);
  const facts = [
    region.groundwater_stage_pct !== null ? ["Groundwater", `${region.groundwater_stage_pct}% · ${groundwaterClass(region.groundwater_stage_pct).label}`] : null,
    region.water_stress_label ? ["Water stress", region.water_stress_label] : null,
    region.population !== null ? ["Population", region.population.toLocaleString()] : null,
    DISTRICT_FACTS[region.region_id] ? ["Substations mapped", String(DISTRICT_FACTS[region.region_id].substations)] : null,
    DISTRICT_FACTS[region.region_id] ? ["Reservoirs / sewage plants", `${DISTRICT_FACTS[region.region_id].reservoirs} / ${DISTRICT_FACTS[region.region_id].stp}`] : null,
    region.facilities ? ["Data centres", String(region.facilities)] : null,
    region.reported_it_mw ? ["Reported capacity", `${region.reported_it_mw} MW`] : null,
    region.approved_count ? ["Approved here", `${region.approved_count} · ${Number((region.approved_mw ?? 0).toFixed(1))} MW peak`] : null,
    ...(([
      ["Spare grid (est.)", DISTRICT_FACTS[region.region_id]?.spare_grid_mw, "MW"],
      ["Spare freshwater (est.)", DISTRICT_FACTS[region.region_id]?.spare_freshwater_mld, "MLD"],
      ["Spare treated water (est.)", DISTRICT_FACTS[region.region_id]?.spare_reclaimed_mld, "MLD"],
      ["Vacant TGIIC plots", DISTRICT_FACTS[region.region_id]?.vacant_plot_ha, "ha"],
    ] as const).map(([label, value, unit]) => (value == null ? null : [label, `${value.toLocaleString()} ${unit}`]))),
    region.jobs_disclosed !== null ? ["Published jobs", region.jobs_disclosed.toLocaleString()] : null,
    region.investment_notes.length ? ["Published investment", region.investment_notes.join("; ")] : null,
  ].filter((fact): fact is string[] => fact !== null);

  return (
    <motion.article layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className={`${panel} border-t-4`} style={{ borderTopColor: colour }} data-compare={region.region_id}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-ink">{nameOf(region)}</h3>
        <button type="button" onClick={onRemove} aria-label={`Remove ${nameOf(region)} from the comparison`} className="rounded px-1.5 text-muted hover:bg-slate-100">✕</button>
      </div>
      {rings.length > 0 ? (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {rings.map(([label, value]) => (
            <div key={label} className="flex flex-col items-center">
              <Ring ratio={value as number} size={72} label={`${nameOf(region)} ${label}`} />
              <span className="mt-1 text-xs text-muted">{label}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-900">Capacity figures below marked "est." are Zerova's estimates, not official.</p>
      )}
      <dl className="mt-3 space-y-1 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-2 border-t border-slate-100 pt-1">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-medium text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2 flex gap-3 text-xs font-semibold">
        <Link to={`/public?district=${region.region_id}`} className="text-brand hover:underline">District view →</Link>
        <Link to="/map" className="text-brand hover:underline">3D map →</Link>
      </div>
    </motion.article>
  );
}

/** Which of the chosen districts has the most room left on each limit. */
function Verdicts({ regions }: { regions: RegionSummary[] }) {
  const lines = MEASURES.filter((m) => m.limit || m.key === "groundwater" || m.key === "water_stress").flatMap((metric) => {
    const rows = regions.flatMap((r) => (metric.value(r) === null ? [] : [{ name: nameOf(r), value: metric.value(r) as number }]));
    if (rows.length < 2) return [];
    rows.sort((x, y) => x.value - y.value);
    const gap = Math.round((rows[rows.length - 1].value - rows[0].value) * 10) / 10;
    return gap === 0 ? [] : [{ label: metric.label, text: `${rows[0].name} is ${gap} point${gap === 1 ? "" : "s"} lower than ${rows[rows.length - 1].name}` }];
  });
  if (!lines.length) return null;
  return (
    <div className={panel}>
      <h3 className="text-sm font-semibold text-ink">Where the difference lies</h3>
      <ul className="mt-2 space-y-1.5 text-sm text-ink">
        {lines.map((line, i) => (
          <motion.li key={line.label} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.07 }}>
            <strong>{line.label}:</strong> {line.text}.
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

/** Every district in view against every measure. Tap a heading to sort by it. */
function HeatGrid({ regions, chosen, onPick }: { regions: RegionSummary[]; chosen: string[]; onPick: (id: string) => void }) {
  const [sort, setSort] = useState<MeasureKey | "name">("name");
  const columns = MEASURES.filter((m) => regions.some((r) => m.value(r) !== null) && (!m.limit || regions.every((r) => r.pilot)));
  if (!regions.length || !columns.length) return null;
  const by = columns.find((m) => m.key === sort);
  const rows = [...regions].sort((x, y) => (by ? (by.value(y) ?? -1) - (by.value(x) ?? -1) : nameOf(x).localeCompare(nameOf(y))));
  const maxima = Object.fromEntries(columns.map((m) => [m.key, Math.max(1, ...regions.map((r) => m.value(r) ?? 0))]));
  const head = (key: MeasureKey | "name", label: string) => (
    <button type="button" onClick={() => setSort(key)} aria-pressed={sort === key} className={`rounded px-1 py-0.5 leading-4 ${sort === key ? "bg-brand-light text-brand" : "hover:underline"}`}>{label}{sort === key ? " ↓" : ""}</button>
  );
  return (
    <section aria-label="All districts at a glance" className={panel}>
      <h2 className="text-base font-semibold text-ink">{regions.length} districts at a glance</h2>
      <p className="mt-0.5 text-xs text-muted">Tap a heading to sort and a district to compare it. For water, red means more strain. The green shades are counts: darker means more.</p>
      <div className="mt-3 max-h-[560px] overflow-auto">
        <table className="w-full min-w-[760px] border-separate border-spacing-1 text-sm">
          <thead className="sticky top-0 z-10 bg-white">
            <tr className="text-xs text-muted">
              <th scope="col" className="sticky left-0 bg-white text-left font-semibold">{head("name", "District")}</th>
              {columns.map((m) => <th key={m.key} scope="col" className="font-semibold">{head(m.key, m.label)}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((region) => (
              <tr key={region.region_id}>
                <th scope="row" className="sticky left-0 bg-white text-left">
                  <button type="button" onClick={() => onPick(region.region_id)} className={`whitespace-nowrap rounded px-2 py-1 font-medium ${chosen.includes(region.region_id) ? "bg-brand-light text-brand" : "text-ink hover:underline"}`}>{nameOf(region)}</button>
                </th>
                {columns.map((m) => {
                  const value = m.value(region);
                  return value === null ? <td key={m.key} aria-label="No figure" /> : (
                    <td key={m.key} className="rounded-lg px-2 py-1.5 text-center font-bold tabular-nums text-white" style={{ background: m.colour(value, maxima[m.key]), textShadow: "0 1px 2px rgba(0,0,0,.45)" }}>
                      {value.toLocaleString()}{m.unit === "%" ? "%" : ""}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DownloadIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v4h16v-4" />
    </svg>
  );
}

function AnalystLoading() {
  return (
    <div className="space-y-4" aria-label="Loading district comparison" aria-busy="true">
      <Skeleton variant="rectangular" height={90} />
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((item) => <Skeleton key={item} variant="rectangular" height={420} />)}
      </div>
    </div>
  );
}
