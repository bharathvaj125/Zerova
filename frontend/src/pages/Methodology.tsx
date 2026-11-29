// Owner: Lingesh — methodology and sources (work split page 8, task 7).
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { EvidenceBadge, StatusBadge, VerdictBadge } from "../components/ui";
import { CountUp, pressureColour } from "../components/viz";
import type { Evidence, Footprint, Proposal, Status, Verdict } from "../types";

interface SourceRow {
  name: string;
  url: string;
  domain: string;
  date: string;
  licence: string;
  evidence: Evidence;
  usage: string;
}

const SOURCES: SourceRow[] = [
  {
    name: "CEA CO₂ Baseline Database, User Guide v22.0",
    url: "https://cea.nic.in/api/cdm-report-version/view-pdf/en/82",
    domain: "cea.nic.in",
    date: "Aug 2026 (FY 2025–26)",
    licence: "Government of India",
    evidence: "reported",
    usage: "Grid carbon factor (0.675 t CO₂/MWh weighted average)",
  },
  {
    name: "CGWB Dynamic Ground Water Resources of Telangana State",
    url: "https://cgwb.gov.in/cgwbpnm/publication-detail/1541",
    domain: "cgwb.gov.in",
    date: "2024 assessment",
    licence: "Government of India",
    evidence: "reported",
    usage: "District stage of groundwater extraction (Annexure-II) for all 33 districts",
  },
  {
    name: "geoBoundaries gbOpen IND ADM1 / ADM2",
    url: "https://www.geoboundaries.org/",
    domain: "geoboundaries.org",
    date: "2021 boundaries",
    licence: "ODbL 1.0",
    evidence: "reported",
    usage: "Telangana state and district polygons",
  },
  {
    name: "OpenStreetMap (© OpenStreetMap contributors)",
    url: "https://www.openstreetmap.org/copyright",
    domain: "openstreetmap.org",
    date: "Retrieved 2026-11-28",
    licence: "ODbL 1.0",
    evidence: "reported",
    usage: "Substations, power plants and lines, reservoirs, sewage treatment plants, data centres, named industrial estates. Site distances are straight-line estimates; coverage varies",
  },
  {
    name: "India data centre research inventory (pdez90/india-datacentre-ej)",
    url: "https://github.com/pdez90/india-datacentre-ej",
    domain: "github.com",
    date: "Retrieved 2026-11-28",
    licence: "CC BY-NC 4.0",
    evidence: "reported",
    usage: "Telangana data centres: operator, status, location, published MW",
  },
  {
    name: "India AI Data Center Tracker (Pantina Rajesh)",
    url: "https://github.com/PantinaRajesh/india-ai-datacenter-tracker",
    domain: "github.com",
    date: "Retrieved 2026-11-28",
    licence: "MIT",
    evidence: "reported",
    usage: "Announced AI data centre projects not already in the inventory",
  },
  {
    name: "WorldPop R2025A population counts (1 km)",
    url: "https://hub.worldpop.org/geodata/summary?id=77684",
    domain: "worldpop.org",
    date: "2025",
    licence: "CC BY 4.0",
    evidence: "estimated",
    usage: "Modelled district population",
  },
  {
    name: "WRI Aqueduct 4.0",
    url: "https://www.wri.org/data/aqueduct-global-maps-40-data",
    domain: "wri.org",
    date: "Released 2023",
    licence: "CC BY 4.0",
    evidence: "reported",
    usage: "District baseline water stress (area-weighted). A risk indicator, not an allocable water volume",
  },
  {
    name: "ESA WorldCover v200 (© ESA WorldCover project 2021)",
    url: "https://esa-worldcover.org/en/data-access",
    domain: "esa-worldcover.org",
    date: "2021",
    licence: "CC BY 4.0",
    evidence: "estimated",
    usage: "Land cover within 500 m of a site. Raises to-confirm flags only; not legal zoning or ownership",
  },
  {
    name: "Team land-lead sheet (TGIIC / Invest Telangana)",
    url: "https://tgiic.telangana.gov.in/",
    domain: "tgiic.telangana.gov.in",
    date: "Checked 2026-11-28",
    licence: "Public portals",
    evidence: "reported",
    usage: "Six land leads entered by hand. Links are portal home pages; area and price are not published; confirm each lead with the authority",
  },
  {
    name: "NREL / UNU-INWEH generation intensity proxies",
    url: "https://data.openei.org/submissions/390",
    domain: "data.openei.org",
    date: "Research values",
    licence: "Public research",
    evidence: "assumed",
    usage: "Generation water (2.4 m³/MWh, US context) and land (0.00153 ha-yr/MWh, global proxy)",
  },
  {
    name: "Service-area resource limits (demo pilot)",
    url: "https://ipass.telangana.gov.in/",
    domain: "Simulated / utility confirmation pending",
    date: "2026-11",
    licence: "Simulated pilot",
    evidence: "simulated",
    usage: "Grid, freshwater, treated-water and land limits for the 4 pilot districts. Not real utility figures",
  },
  {
    name: "Zerova estimates for the other 29 districts",
    url: "https://github.com/bharathvaj125/Zerova/blob/main/data/scripts/build_frozen.py",
    domain: "Estimated by Zerova, not official",
    date: "2026-11-29",
    licence: "Our assumptions",
    evidence: "estimated",
    usage: "Grid, freshwater and treated-water limits and existing use. Formulas are in the District estimates tab. Land is not estimated",
  },
  {
    name: "OpenStreetMap rivers, canals, forests and protected areas",
    url: "https://www.openstreetmap.org/copyright",
    domain: "openstreetmap.org",
    date: "2026-11-29",
    licence: "ODbL 1.0",
    evidence: "reported",
    usage: "Warnings only: river or canal within 0.5 km, forest within 1 km, protected area within 5 km of a non-demo site or clicked point. Our screening distances, not legal buffers. No warning does not mean clear",
  },
  {
    name: "TGIIC district-wise vacant plots",
    url: "https://tgiic.telangana.gov.in/PMVacantPlots/DistWisePMVacantData",
    domain: "tgiic.telangana.gov.in",
    date: "Checked 2026-11-29 (the table prints no date)",
    licence: "Public portal",
    evidence: "reported",
    usage: "Vacant plot area in industrial parks for 21 districts. Shown beside the limits, never used as a land limit",
  },
];

const ESTIMATES = [
  { title: "Grid power", formula: "limit = mapped substations × assumed MVA × 0.9", detail: "Assumed transformer capacity: 400 kV and above 630 MVA, 220 kV 300 MVA, 132 kV 100 MVA. Lower or untagged voltages count as zero. 70% is assumed already in use. Many mapped substations carry no voltage, and districts with none tagged 132 kV or higher get no figure." },
  { title: "Freshwater", formula: "limit = 1% × CGWB groundwater available for future use", detail: "CGWB's figure is real; the 1% open to large new users is our assumption. Half of it is assumed already in use. It is not a drinking water supply or an allotment." },
  { title: "Treated water", formula: "limit = population × 135 L/day × 80% × 10%", detail: "80% of water used is assumed to become sewage, and 10% of that to be treated and free for reuse. 20% is assumed already in use. It is a potential, not what treatment plants supply today." },
  { title: "Land", formula: "not estimated", detail: "No source says how much land a district can give to data centres. TGIIC vacant plot area is shown on its own. With land unknown, these districts can be rejected on another limit but never approved." },
];

const panel = "zv-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";

const TABS = [
  { id: "footprint", label: "1. Footprint calculator" },
  { id: "score", label: "2. Score and verdict" },
  { id: "estimates", label: "3. District estimates" },
  { id: "sources", label: "4. Data sources" },
] as const;

export default function Methodology() {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("footprint");
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-brand">Open method</p>
        <h1 className="mt-1 text-2xl font-bold text-ink sm:text-3xl">Methodology &amp; data sources</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Calculations run in one deterministic backend engine; factors and thresholds are set in <code className="rounded bg-slate-100 px-1">constants.py</code>.
          Move the controls to see each rule at work.
        </p>
      </div>

      <div role="tablist" aria-label="Methodology sections" className="zv-menu flex gap-1.5 overflow-x-auto">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`relative shrink-0 rounded-full border px-4 py-2 text-sm font-semibold ${tab === t.id ? "border-transparent text-white" : "border-slate-200 bg-white text-ink hover:border-brand"}`}>
            {tab === t.id && <motion.span layoutId="method-tab" className="absolute inset-0 rounded-full bg-brand" />}
            <span className="relative">{t.label}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
          {tab === "footprint" && <Calculator />}
          {tab === "score" && <ScoreRules />}
          {tab === "estimates" && <Estimates />}
          {tab === "sources" && (
            <div className="space-y-4">
              <Downloads />
              <Sources />
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Estimates() {
  return (
    <div className="space-y-3">
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        <strong>Estimated by Zerova, not official.</strong> We found no complete official capacity figures, so the 29 districts outside the pilot use these rules. Change an assumption and the result changes with it.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {ESTIMATES.map((e) => (
          <section key={e.title} className={panel}>
            <h2 className="font-semibold text-ink">{e.title}</h2>
            <p className="mt-2 rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs text-ink">{e.formula}</p>
            <p className="mt-2 text-sm leading-6 text-muted">{e.detail}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

const DOWNLOADS = [
  { file: "0_dataset_catalogue", title: "Dataset catalogue", text: "Source, format, licence, use and limits of each dataset", rows: 22 },
  { file: "1_water_by_district", title: "Water", text: "Groundwater, water stress, reservoirs, sewage plants", rows: 33 },
  { file: "2_power_by_district", title: "Power", text: "Mapped substations and power plants", rows: 33 },
  { file: "3_land_by_district", title: "Land", text: "District area and TGIIC vacant plots", rows: 33 },
  { file: "4_people_by_district", title: "People", text: "Population and density", rows: 33 },
  { file: "5_capacity_limits_by_district", title: "Capacity limits", text: "Simulated and estimated limits, not official", rows: 132 },
  { file: "6_candidate_sites", title: "Candidate sites", text: "Where each site came from", rows: 17 },
  { file: "7_data_centres", title: "Data centres", text: "Status, capacity and source. Includes CC BY-NC data", rows: 43 },
  { file: "8_rules_and_assumptions", title: "Rules and assumptions", text: "Factors, thresholds and estimate settings", rows: 47 },
];

function Downloads() {
  return (
    <section aria-label="Download the data" className={panel}>
      <h2 className="font-semibold text-ink">Download the data by category (CSV)</h2>
      <p className="mt-1 text-sm text-muted">Exports of the figures the app uses, not the original source files. District data from OpenStreetMap is © OpenStreetMap contributors (ODbL).</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {DOWNLOADS.map((d) => (
          <li key={d.file}>
            <a href={`/data/${d.file}.csv`} download className="flex h-full flex-col rounded-xl border border-slate-200 p-3 transition hover:border-brand hover:bg-brand-light">
              <span className="text-sm font-semibold text-ink">{d.title} ↓</span>
              <span className="mt-0.5 flex-1 text-xs leading-5 text-muted">{d.text}</span>
              <span className="mt-1 text-xs font-semibold text-brand">{d.rows} rows</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Same assumed presets as backend/app/constants.py. */
const COOLING = {
  air: { label: "Air", pue_annual: 1.5, pue_peak: 1.6, wue: 0.2 },
  evaporative: { label: "Evaporative", pue_annual: 1.3, pue_peak: 1.4, wue: 1.8 },
  hybrid: { label: "Hybrid", pue_annual: 1.35, pue_peak: 1.45, wue: 0.8 },
  liquid: { label: "Liquid", pue_annual: 1.15, pue_peak: 1.25, wue: 0.1 },
} as const;

function Slider({ label, value, min, max, step = 1, suffix, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; suffix: string; onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-sm"><span className="font-semibold text-ink">{label}</span><span className="font-bold tabular-nums text-brand">{value}{suffix}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-[#1fa866]" />
    </label>
  );
}

/** The footprint formulas with the visitor's own numbers, worked out by the same engine as the rest of the app. */
function Calculator() {
  const [itMw, setItMw] = useState(50);
  const [use, setUse] = useState(70);
  const [acres, setAcres] = useState(25);
  const [cooling, setCooling] = useState<keyof typeof COOLING>("hybrid");
  const preset = COOLING[cooling];
  const key = `${itMw}|${use}|${acres}|${cooling}`;
  const [settled, setSettled] = useState(key);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(key), 250);
    return () => window.clearTimeout(timer);
  }, [key]);
  const proposal: Proposal = {
    region_id: "tg-rangareddy", dc_type: "ai", it_mw: itMw, utilization: use / 100, cooling,
    pue_annual: preset.pue_annual, pue_peak: preset.pue_peak, wue: preset.wue, reclaimed_share: 0,
    campus_acres: acres, start_year: 2028, phases: 1,
  };
  const request = useApi<Footprint>(() => api.footprint(proposal), [settled]);
  const [last, setLast] = useState<Footprint | null>(null);
  useEffect(() => { if (request.data) setLast(request.data); }, [request.data]);
  const f = request.data ?? last;
  const n = (v: number, digits = 0) => v.toLocaleString(undefined, { maximumFractionDigits: digits });

  const steps: { title: string; value: number; unit: string; digits?: number; formula: string; working: string; evidence: Evidence }[] = f ? [
    { title: "IT energy", value: f.it_mwh, unit: "MWh a year", formula: "IT_MW × utilization × 8,760 h/yr", working: `${itMw} × ${use / 100} × 8,760`, evidence: "estimated" },
    { title: "Facility energy", value: f.facility_mwh, unit: "MWh a year", formula: "IT_MWh × annual PUE", working: `${n(f.it_mwh)} × ${preset.pue_annual}`, evidence: "assumed" },
    { title: "Peak power", value: f.peak_mw, unit: "MW", digits: 1, formula: "IT_MW × peak PUE", working: `${itMw} × ${preset.pue_peak}`, evidence: "assumed" },
    { title: "Grid carbon", value: f.carbon_t, unit: "t CO₂ a year", formula: "Facility_MWh × 0.675 (CEA v22, FY 2025–26 weighted average)", working: `${n(f.facility_mwh)} × 0.675`, evidence: "reported" },
    { title: "Water on site", value: f.site_water_mld, unit: "MLD", digits: 3, formula: "IT_MWh × WUE (L/kWh) → m³ ÷ 365 ÷ 1,000", working: `${n(f.it_mwh)} × ${preset.wue} = ${n(f.site_water_m3)} m³ a year`, evidence: "assumed" },
    { title: "People with the same daily water use", value: (f.site_water_mld * 1_000_000) / 135, unit: "people", formula: "Litres a day ÷ 135", working: `${n(f.site_water_mld * 1_000_000)} ÷ 135`, evidence: "assumed" },
    { title: "Water used to make the power", value: f.generation_water_m3, unit: "m³ a year", formula: "Facility_MWh × 2.4 m³/MWh", working: `${n(f.facility_mwh)} × 2.4`, evidence: "assumed" },
    { title: "Campus land", value: f.campus_ha, unit: "ha", digits: 1, formula: "Acres × 0.404686", working: `${acres} × 0.404686`, evidence: "reported" },
    { title: "Land used to make the power", value: f.generation_land_ha_year, unit: "ha-yr", digits: 1, formula: "Facility_MWh × 0.00153 ha-yr/MWh", working: `${n(f.facility_mwh)} × 0.00153`, evidence: "assumed" },
  ] : [];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[19rem_1fr]">
      <div className={`${panel} space-y-4 lg:sticky lg:top-0`}>
        <h2 className="text-base font-semibold text-ink">Your facility</h2>
        <Slider label="IT capacity" value={itMw} min={5} max={200} step={5} suffix=" MW" onChange={setItMw} />
        <Slider label="Utilisation" value={use} min={30} max={100} step={5} suffix="%" onChange={setUse} />
        <Slider label="Campus land" value={acres} min={5} max={200} step={5} suffix=" acres" onChange={setAcres} />
        <div role="group" aria-label="Cooling" className="grid grid-cols-2 gap-1.5">
          {(Object.keys(COOLING) as (keyof typeof COOLING)[]).map((id) => (
            <button key={id} type="button" aria-pressed={cooling === id} onClick={() => setCooling(id)} className={`rounded-lg border px-2 py-1.5 text-sm font-medium ${cooling === id ? "border-brand bg-brand text-white" : "border-slate-200 text-ink hover:border-brand"}`}>{COOLING[id].label}</button>
          ))}
        </div>
        <p className="text-xs text-muted">Assumed for {preset.label.toLowerCase()} cooling: PUE {preset.pue_annual} a year, {preset.pue_peak} at peak; WUE {preset.wue} L/kWh.</p>
      </div>
      <div>
        {request.error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">Could not calculate: {request.error}</p>}
        {!f && !request.error && <p className="animate-pulse text-sm text-muted">Calculating…</p>}
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {steps.map((step, i) => (
            <motion.li key={step.title} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className={panel} data-step={step.title}>
              <div className="flex items-start justify-between gap-2"><h3 className="text-sm font-semibold text-ink">{step.title}</h3><EvidenceBadge evidence={step.evidence} /></div>
              <p className="mt-1 text-2xl font-bold tabular-nums text-brand"><CountUp value={step.value} digits={step.digits} /> <span className="text-sm font-medium text-muted">{step.unit}</span></p>
              <p className="mt-1 text-xs text-ink">{step.working}</p>
              <p className="mt-1 rounded bg-slate-50 px-2 py-1 font-mono text-[11px] leading-4 text-muted">{step.formula}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </div>
  );
}

const CURVE: [number, number][] = [[0, 100], [50, 100], [80, 60], [100, 30], [120, 0], [130, 0]];

function scoreAt(pressure: number): number {
  for (let i = 1; i < CURVE.length; i += 1) {
    const [x0, y0] = CURVE[i - 1];
    const [x1, y1] = CURVE[i];
    if (pressure <= x1) return y0 + ((pressure - x0) / (x1 - x0)) * (y1 - y0);
  }
  return 0;
}

const statusOf = (pressure: number): Status => (pressure >= 100 ? "breach" : pressure >= 80 ? "warning" : "ok");

/** Move the four pressures and watch the score, the binding limit and the verdict follow. */
function ScoreRules() {
  const [values, setValues] = useState({ "Grid power": 62, Freshwater: 88, "Treated water": 45, "Industrial land": 55 });
  const entries = Object.entries(values);
  const [binding, worst] = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
  const overall = Math.round(scoreAt(worst));
  const verdict: Verdict = worst >= 100 ? "reject" : worst >= 80 ? "conditional" : "approve";
  const x = (v: number) => 34 + (v / 130) * 300;
  const y = (v: number) => 164 - (v / 100) * 144;

  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className={`${panel} space-y-4`}>
          <h2 className="text-base font-semibold text-ink">Try it: pressure after the project, as a share of each limit</h2>
          {entries.map(([name, value]) => (
            <div key={name}>
              <Slider label={name} value={value} min={0} max={130} suffix="%" onChange={(v) => setValues({ ...values, [name]: v })} />
              <div className="mt-1 flex items-center justify-between text-xs text-muted"><StatusBadge status={statusOf(value)} /><span>{Math.round(scoreAt(value))} points{name === binding ? " · sets the score" : ""}</span></div>
            </div>
          ))}
        </div>
        <div className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2" aria-live="polite">
            <p className="text-4xl font-bold tabular-nums" style={{ color: pressureColour(worst / 100) }}><CountUp value={overall} /><span className="text-base text-muted"> / 100</span></p>
            <VerdictBadge verdict={verdict} />
          </div>
          <p className="mt-1 text-sm text-ink"><strong>Binding-constraint rule:</strong> the overall score is the lowest resource score, here <strong>{binding.toLowerCase()}</strong>, so a breach can never be hidden by good scores elsewhere.</p>
          <svg viewBox="0 0 348 190" className="mt-3 w-full text-ink" role="img" aria-label="Score against pressure: 100 points up to 50%, 60 at 80%, 30 at 100%, 0 from 120%">
            {[0, 30, 60, 100].map((v) => <g key={v}><line x1={34} x2={334} y1={y(v)} y2={y(v)} stroke="currentColor" opacity="0.15" /><text x={28} y={y(v) + 3} textAnchor="end" fontSize="9" fill="currentColor">{v}</text></g>)}
            {[0, 50, 80, 100, 120].map((v) => <text key={v} x={x(v)} y={178} textAnchor="middle" fontSize="9" fill="currentColor">{v}%</text>)}
            <motion.polyline points={CURVE.map(([a, b]) => `${x(a)},${y(b)}`).join(" ")} fill="none" stroke="#1fa866" strokeWidth="2.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1 }} />
            {entries.map(([name, value]) => (
              <motion.circle key={name} initial={false} animate={{ cx: x(value), cy: y(scoreAt(value)) }} r={name === binding ? 7 : 4} fill={pressureColour(value / 100)} stroke="#fff" strokeWidth="2"><title>{`${name}: ${value}%`}</title></motion.circle>
            ))}
          </svg>
          <p className="text-center text-xs text-muted">Points fall in straight lines between 100 (up to 50%), 60 (80%), 30 (100%) and 0 (120% or more).</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {([
          ["approve", "All pressures below 80%, no unknown resource limit, and the chosen site has nothing left to confirm for land, water or power."],
          ["conditional", "Any pressure from 80% to under 100%, or land, water or power still “to confirm” (including when no site is chosen yet)."],
          ["reject", "Any pressure at or over 100%, or agricultural, residential or conservation zoning."],
          ["unconfirmed", "No breach, but at least one resource limit is unknown."],
        ] as [Verdict, string][]).map(([id, text]) => (
          <div key={id} className={`${panel} transition ${verdict === id ? "ring-2 ring-brand" : ""}`}>
            <VerdictBadge verdict={id} />
            <p className="mt-2 text-sm leading-6 text-ink">{text}</p>
          </div>
        ))}
      </div>

      <div className={`${panel} text-sm leading-6 text-muted`}>
        <strong className="text-ink">Projection and uncertainty, 2026–2055.</strong> Low, base and high are separate scenarios with assumed yearly baseline growth of 2%, 5% and 8%. A seeded Monte Carlo (5,000 samples, seed 42) varies only the facility&apos;s utilisation, PUE and WUE by ±10% to draw a P10–P90 band. It is a sensitivity check, not a forecast.
      </div>
    </div>
  );
}

/** Every source, searchable and filtered by how far it can be trusted. */
function Sources() {
  const [kind, setKind] = useState<Evidence | "all">("all");
  const [text, setText] = useState("");
  const kinds = [...new Set(SOURCES.map((s) => s.evidence))];
  const shown = SOURCES.filter((s) => (kind === "all" || s.evidence === kind) && `${s.name} ${s.usage} ${s.domain}`.toLowerCase().includes(text.trim().toLowerCase()));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Filter by evidence" className="flex flex-wrap gap-1.5">
          {(["all", ...kinds] as const).map((id) => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)} className={`rounded-full border px-3 py-1.5 text-sm font-medium capitalize ${kind === id ? "border-brand bg-brand text-white" : "border-slate-200 bg-white text-ink hover:border-brand"}`}>
              {id} <span className="opacity-70">{id === "all" ? SOURCES.length : SOURCES.filter((s) => s.evidence === id).length}</span>
            </button>
          ))}
        </div>
        <input type="search" aria-label="Search sources" placeholder="Search, for example groundwater" value={text} onChange={(e) => setText(e.target.value)} className="min-h-10 min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-4 text-sm text-ink" />
      </div>
      {shown.length === 0 && <p className={`${panel} text-sm text-muted`}>No source matches that search.</p>}
      <motion.ul layout className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {shown.map((s) => (
            <motion.li key={s.name} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className={`${panel} flex flex-col`}>
              <div className="flex items-start justify-between gap-2"><h3 className="text-sm font-semibold leading-5 text-ink">{s.name}</h3><EvidenceBadge evidence={s.evidence} /></div>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted">{s.usage}</p>
              <p className="mt-2 text-xs text-muted">{s.date} · {s.licence}</p>
              <a href={s.url} target="_blank" rel="noreferrer" className="mt-1 break-all text-sm font-semibold text-brand hover:underline">{s.domain} ↗</a>
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>
    </div>
  );
}
