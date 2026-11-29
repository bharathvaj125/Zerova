// Owner: Keerthana — Authority 3D impact simulator (work split page 6, section B).
// Upgraded to full geographical GIS impact simulator with five impact dimensions.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link, useSearchParams } from "react-router-dom";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { api, DEMO_PROPOSAL, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { useUser } from "../context/auth";
import {
  Card, EvidenceBadge, Gauge, PageHeader, StatusBadge, VerdictBadge,
} from "../components/ui";
import ImpactOverlay, { connectionsFor, type ImpactTab, type ViewMode } from "../components/map3d/ImpactOverlay";
import { CONNECTION_STYLE } from "../components/map3d/explore/config";
import LocationPicker, { type PickedSite } from "../components/map3d/LocationPicker";
import ImpactChoices from "../components/ImpactChoices";
import Glyph from "../components/Glyph";
import RecordRequest from "../components/RecordRequest";
import { DEFAULT_REQUIREMENTS, loadRequirements } from "../lib/requirements";
import type {
  Application, Evidence, FixOption, Footprint, LandCheck, Nearby, NearbyFeature, PointCheck, PowerCheck, Projection,
  Proposal, Resource, ResourceCheck, SimulateResult, SiteVerification,
  Suggestion, Verdict, WaterCheck,
} from "../types";

// ---------------------------------------------------------------------------
// Constants — no computed values, only display/scale config
// ---------------------------------------------------------------------------

const RESOURCE_LABEL: Record<string, string> = {
  grid_mw:        "Grid power",
  freshwater_mld: "Freshwater",
  reclaimed_mld:  "Treated water",
  land_ha:        "Land",
};

const TIMELINE_RESOURCES: { key: Resource; label: string; icon: string }[] = [
  { key: "grid_mw",        label: "Grid power",    icon: "⚡" },
  { key: "freshwater_mld", label: "Freshwater",    icon: "💧" },
  { key: "reclaimed_mld",  label: "Treated water", icon: "♻️" },
  { key: "land_ha",        label: "Land",          icon: "🌍" },
];

/** A "what if" preview: a clicked point or a listed site, with no application behind it. */
interface WhatIf {
  proposal: Proposal;
  label: string;
  point: [number, number] | null;   // null for a listed site: its position comes from the site layer
  check: PointCheck | null;
}

/** The design as the company asked for it (recommendations may carry an already-corrected one). */
function proposalFromRequirements(row: SiteVerification, proposal: Proposal): Proposal {
  if (row.group !== "needs_change") return proposal;
  const asked = loadRequirements() ?? DEFAULT_REQUIREMENTS;
  const cooling = (asked.cooling ?? "hybrid") as Proposal["cooling"];
  const preset = COOLING_FIGURES[cooling] ?? COOLING_FIGURES.hybrid;
  const waterPerMw = asked.water_mld != null
    ? (asked.water_mld * 365 * 1000) / (proposal.it_mw * proposal.utilization * 8760)
    : preset.wue;
  return {
    ...proposal, cooling, pue_annual: preset.pue_annual, pue_peak: preset.pue_peak, wue: waterPerMw,
    reclaimed_share: asked.water_source === "treated" ? 1 : asked.water_source === "mixed" ? 0.5 : 0,
    it_mw: asked.it_mw ?? proposal.it_mw, phases: 1,
  };
}

/** Same assumed presets as backend/app/constants.py. */
const COOLING_FIGURES: Record<string, { pue_annual: number; pue_peak: number; wue: number }> = {
  air: { pue_annual: 1.5, pue_peak: 1.6, wue: 0.2 },
  evaporative: { pue_annual: 1.3, pue_peak: 1.4, wue: 1.8 },
  hybrid: { pue_annual: 1.35, pue_peak: 1.45, wue: 0.8 },
  liquid: { pue_annual: 1.15, pue_peak: 1.25, wue: 0.1 },
};

const NO_CONNECTIONS: NearbyFeature[] = [];

const IMPACT_TABS: { id: ImpactTab; label: string; icon: string }[] = [
  { id: "overview",     label: "Overview",     icon: "🏢" },
  { id: "water",        label: "Water",        icon: "💧" },
  { id: "electricity",  label: "Electricity",  icon: "⚡" },
  { id: "land",         label: "Land",         icon: "🌍" },
  { id: "environment",  label: "Environment",  icon: "🌿" },
];

// ---------------------------------------------------------------------------
// Pure helpers — no data fabrication
// ---------------------------------------------------------------------------

function pressureStatus(p: number | null): "ok" | "warning" | "breach" | "unknown" {
  if (p === null) return "unknown";
  if (p >= 1.0)   return "breach";
  if (p >= 0.8)   return "warning";
  return "ok";
}

function fmt(v: number | null, dp = 2): string {
  return v == null ? "—" : v.toLocaleString(undefined, { maximumFractionDigits: dp });
}

function fmtPct(v: number | null): string {
  return v == null ? "—" : `${(v * 100).toFixed(1)}%`;
}

function deltaSign(after: number | null, before: number | null): string {
  if (after == null || before == null) return "";
  const d = after - before;
  return d > 0 ? "▲" : d < 0 ? "▼" : "=";
}

// ---------------------------------------------------------------------------
// ScoreRing — SVG ring, purely visual
// ---------------------------------------------------------------------------

function ScoreRing({ score, verdict }: { score: number | null; verdict: Verdict }) {
  const pct  = score === null ? 0 : Math.min(Math.max(score, 0), 100);
  const ring = 2 * Math.PI * 36;
  const dash = (pct / 100) * ring;
  const col  = verdict === "approve" ? "#16a34a" : verdict === "conditional" ? "#d97706" : verdict === "reject" ? "#dc2626" : "#6b7280";
  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={96} height={96} className="-rotate-90">
        <circle cx={48} cy={48} r={36} fill="none" stroke="#f3f4f6" strokeWidth={8} />
        <circle cx={48} cy={48} r={36} fill="none" stroke={col} strokeWidth={8}
          strokeDasharray={`${dash} ${ring}`} strokeLinecap="round"
          style={{ transition: "stroke-dasharray 0.8s ease" }} />
      </svg>
      <div className="absolute text-center">
        <p className="text-2xl font-bold leading-none" style={{ color: col }}>
          {score === null ? "—" : Math.round(score)}
        </p>
        <p className="text-[10px] text-gray-400 leading-none mt-0.5">/ 100</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Site info header — shows what's being reviewed
// ---------------------------------------------------------------------------

function SiteHeader({ app, sim }: { app: Application; sim: SimulateResult | null }) {
  const fp = sim?.footprint;
  return (
    <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-1.5">
      <div>
        <p className="text-xs text-teal-600 uppercase tracking-wider font-semibold">{app.id === "Preview" ? "What-if preview" : "Application"}</p>
        <p className="text-sm font-bold text-teal-900">{app.company}</p>
        <p className="text-xs text-teal-700">{app.id} · {app.proposal.region_id}</p>
      </div>
      <div className="h-8 w-px bg-teal-200 hidden sm:block" />
      <div>
        <p className="text-xs text-teal-600">Type</p>
        <p className="text-sm font-semibold text-teal-900">{app.proposal.dc_type.toUpperCase()} DC</p>
      </div>
      <div>
        <p className="text-xs text-teal-600">Capacity</p>
        <p className="text-sm font-semibold text-teal-900">{app.proposal.it_mw} MW IT</p>
      </div>
      <div>
        <p className="text-xs text-teal-600">Land required</p>
        <p className="text-sm font-semibold text-teal-900">{app.proposal.campus_acres} acres</p>
      </div>
      {fp && (
        <>
          <div>
            <p className="text-xs text-teal-600">Campus</p>
            <p className="text-sm font-semibold text-teal-900">{fmt(fp.campus_ha)} ha</p>
          </div>
          <div>
            <p className="text-xs text-teal-600">Peak draw</p>
            <p className="text-sm font-semibold text-teal-900">{fmt(fp.peak_mw)} MW</p>
          </div>
        </>
      )}
      {app.site_id && (
        <div>
          <p className="text-xs text-teal-600">Site</p>
          <p className="text-sm font-semibold text-teal-900">{app.site_id}</p>
        </div>
      )}
      <div className="ml-auto flex items-center gap-2">
        <VerdictBadge verdict={sim?.verdict ?? "unconfirmed"} />
        <EvidenceBadge evidence={app.evidence} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Impact tab navigation
// ---------------------------------------------------------------------------

function TabBar({
  active,
  onChange,
}: {
  active: ImpactTab;
  onChange: (t: ImpactTab) => void;
}) {
  return (
    <div className="flex gap-1 overflow-x-auto pb-0.5">
      {IMPACT_TABS.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={[
            "flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors",
            active === t.id
              ? "bg-teal-600 text-white shadow-sm"
              : "bg-gray-100 text-gray-600 hover:bg-gray-200",
          ].join(" ")}
        >
          <Glyph icon={t.icon} />
          {t.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Before/after comparison card — numerical diff + gauge
// ---------------------------------------------------------------------------

function BeforeAfterGauge({ check }: { check: ResourceCheck }) {
  const label = RESOURCE_LABEL[check.resource] ?? check.resource;
  const delta = (() => {
    if (check.pressure_after == null || check.pressure_before == null) return null;
    return check.pressure_after - check.pressure_before;
  })();
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{label}</span>
        <div className="flex items-center gap-1.5">
          {delta !== null && (
            <span className={`text-[10px] font-semibold ${delta > 0 ? "text-red-600" : "text-green-600"}`}>
              {deltaSign(check.pressure_after, check.pressure_before)}&thinsp;
              {Math.abs(delta * 100).toFixed(1)} pp
            </span>
          )}
          <StatusBadge status={check.status} />
        </div>
      </div>
      {/* Numerical before/after */}
      <div className="grid grid-cols-2 gap-2 text-xs mb-1">
        <div className="rounded bg-gray-50 px-2 py-1">
          <p className="text-gray-400">Before</p>
          <p className="font-semibold">
            {fmt(check.baseline.value)} {check.baseline.unit}
            <span className="ml-1 text-gray-400">({fmtPct(check.pressure_before)})</span>
          </p>
          <EvidenceBadge evidence={check.baseline.evidence} />
        </div>
        <div className="rounded bg-gray-50 px-2 py-1">
          <p className="text-gray-400">After</p>
          <p className="font-semibold">
            {fmt(check.after.value)} {check.after.unit}
            <span className="ml-1 text-gray-400">({fmtPct(check.pressure_after)})</span>
          </p>
          <EvidenceBadge evidence={check.after.evidence} />
        </div>
      </div>
      {/* Animated gauge */}
      <div className="flex items-center gap-2">
        <span className="w-14 text-right text-[10px] text-gray-400 flex-shrink-0">Before</span>
        <div className="flex-1"><Gauge value={check.pressure_before} label="" /></div>
      </div>
      <div className="flex items-center gap-2">
        <span className="w-14 text-right text-[10px] text-gray-400 flex-shrink-0">After</span>
        <div className="flex-1"><Gauge value={check.pressure_after} label="" /></div>
      </div>
      {check.limit.value != null && (
        <p className="text-[10px] text-gray-400 pl-16">
          Limit: {fmt(check.limit.value)} {check.limit.unit}
          {check.limit.scope && ` (${check.limit.scope})`}
          {" "}<EvidenceBadge evidence={check.limit.evidence} />
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Footprint metric card
// ---------------------------------------------------------------------------

function FootprintCard({ icon, label, value, unit, sub }: {
  icon: string; label: string; value: number | null; unit: string; sub?: string;
}) {
  return (
    <Card className="flex flex-col gap-1">
      <div className="text-brand"><Glyph icon={icon} className="h-5 w-5" /></div>
      <p className="text-xs text-gray-500">{label}</p>
      <motion.p
        key={value ?? "null"}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="text-lg font-bold leading-tight"
      >
        {value === null ? "—" : value.toLocaleString(undefined, { maximumFractionDigits: 2 })}
        <span className="ml-1 text-xs font-normal text-gray-400">{unit}</span>
      </motion.p>
      {sub && <p className="text-[10px] text-gray-400">{sub}</p>}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Water impact panel
// ---------------------------------------------------------------------------

function WaterPanel({ check, verify }: { check: ResourceCheck | null; verify: SiteVerification | null }) {
  const w: WaterCheck | null = verify?.water ?? null;
  return (
    <div className="space-y-4">
      {check && <BeforeAfterGauge check={check} />}
      {w ? (
        <div className="rounded-xl border border-blue-100 bg-blue-50 p-3 space-y-2">
          <p className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Site water detail</p>
          <Row label="Groundwater status" value={w.groundwater.replace(/_/g, " ")} />
          <NumRow label="Groundwater stage"   num={w.groundwater_stage_pct} />
          <NumRow label="Nearest reservoir"   num={w.reservoir_km} note={w.reservoir_name ?? undefined} />
          <NumRow label="Nearest STP"         num={w.stp_km}       note={w.stp_name ?? undefined} />
          <NumRow label="Treated surplus"     num={w.treated_surplus_mld} />
          <Row label="Bulk supply" value={w.bulk_supply.replace(/_/g, " ")} />
        </div>
      ) : (
        <p className="text-xs text-gray-400">Site verification data unavailable.</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Electricity impact panel
// ---------------------------------------------------------------------------

function ElectricityPanel({ check, verify }: { check: ResourceCheck | null; verify: SiteVerification | null }) {
  const p: PowerCheck | null = verify?.power ?? null;
  return (
    <div className="space-y-4">
      {check && <BeforeAfterGauge check={check} />}
      {p ? (
        <div className="rounded-xl border border-yellow-100 bg-yellow-50 p-3 space-y-2">
          <p className="text-xs font-semibold text-yellow-700 uppercase tracking-wider">Site power detail</p>
          <NumRow label="Substation distance" num={p.substation_km} note={p.substation_name ?? undefined} />
          <NumRow label="Substation voltage"  num={p.substation_kv} />
          <NumRow label="District generation" num={p.district_generation_mw} />
          <Row    label="Connection"           value={p.connection.replace(/_/g, " ")} />
          <NumRow label="Grid emission factor" num={p.grid_factor} />
        </div>
      ) : (
        <p className="text-xs text-gray-400">Site verification data unavailable.</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Land impact panel
// ---------------------------------------------------------------------------

function LandPanel({ check, verify, proposal }: {
  check: ResourceCheck | null; verify: SiteVerification | null; proposal: Proposal;
}) {
  const l: LandCheck | null = verify?.land ?? null;
  return (
    <div className="space-y-4">
      {check && <BeforeAfterGauge check={check} />}
      <div className="rounded-xl border border-green-100 bg-green-50 p-3 space-y-2">
        <p className="text-xs font-semibold text-green-700 uppercase tracking-wider">Proposal footprint</p>
        <Row label="Required" value={`${proposal.campus_acres} acres`} />
        <Row label="Phases"   value={String(proposal.phases)} />
        <Row label="Start"    value={String(proposal.start_year)} />
      </div>
      {l ? (
        <div className="rounded-xl border border-green-200 bg-white p-3 space-y-2">
          <p className="text-xs font-semibold text-green-700 uppercase tracking-wider">Site land detail</p>
          <Row    label="Zoning"    value={l.zoning.replace(/_/g, " ")} />
          <Row    label="Ownership" value={l.ownership} />
          <Row    label="Listing"   value={l.listing} />
          <Row    label="Route"     value={l.route.replace(/_/g, " ")} />
          <NumRow label="Area"      num={l.area_acres} />
          <NumRow label="Price"     num={l.price_cr} />
        </div>
      ) : (
        <p className="text-xs text-gray-400">Site land detail unavailable.</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Environment panel — Recharts carbon chart from projection.series
// ---------------------------------------------------------------------------

function EnvironmentPanel({ footprint, proj, checks }: {
  footprint: Footprint | null;
  proj: Projection | null;
  checks: ResourceCheck[];
}) {
  // Build chart data from API projection years — no interpolation, no fabrication.
  // We show grid pressure as a proxy for energy/carbon trajectory since projection.series
  // exposes pressure fractions, not absolute carbon. Actual carbon comes from footprint.
  const chartData = useMemo(() => {
    if (!proj) return [];
    return proj.years.map((y, i) => ({
      year: y,
      grid:       (proj.series.grid_mw?.[i]        ?? null),
      freshwater: (proj.series.freshwater_mld?.[i] ?? null),
      p10:        (proj.p10.grid_mw?.[i]           ?? null),
      p90:        (proj.p90.grid_mw?.[i]           ?? null),
    }));
  }, [proj]);

  return (
    <div className="space-y-4">
      {/* Carbon footprint metrics from simulation — API values only */}
      {footprint && (
        <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3 space-y-2">
          <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">Carbon footprint</p>
          <Row label="Annual CO₂" value={`${footprint.carbon_t.toLocaleString(undefined, { maximumFractionDigits: 0 })} t`} />
          <Row label="Generation water" value={`${footprint.generation_water_mld.toFixed(3)} MLD`} />
          <Row label="Generation land"  value={`${footprint.generation_land_ha_year.toFixed(0)} ha·yr`} />
        </div>
      )}

      {/* Resource pressure trajectory chart */}
      {chartData.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            Resource pressure trajectory (backend projection)
          </p>
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={chartData} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="gGrid" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#f59e0b" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.03} />
                </linearGradient>
                <linearGradient id="gWater" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#38bdf8" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="year" tick={{ fontSize: 10 }} tickLine={false} />
              <YAxis tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`} domain={[0, "auto"]} />
              <Tooltip
                formatter={(v: unknown, name: unknown) => {
                  const n = typeof v === "number" ? v : 0;
                  return [`${(n * 100).toFixed(1)}%`, String(name ?? "")];
                }}
                labelStyle={{ fontSize: 11 }}
                contentStyle={{ fontSize: 11, borderRadius: 8 }}
              />
              <Area type="monotone" dataKey="grid"       name="Grid pressure"  stroke="#f59e0b" fill="url(#gGrid)"  strokeWidth={2} dot={false} />
              <Area type="monotone" dataKey="freshwater" name="Water pressure" stroke="#38bdf8" fill="url(#gWater)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
          {proj && (
            <p className="mt-1 text-[9px] text-gray-400">{proj.note}</p>
          )}
        </div>
      )}

      {/* Per-resource checks */}
      {checks.map((c) => (
        c.resource === "land_ha" ? null : <BeforeAfterGauge key={c.resource} check={c} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overview panel
// ---------------------------------------------------------------------------

function OverviewPanel({ r }: { r: SimulateResult }) {
  const fp = r.footprint;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-6">
        <ScoreRing score={r.score} verdict={r.verdict} />
        <div className="space-y-1.5">
          <VerdictBadge verdict={r.verdict} />
          {r.binding && (
            <p className="text-xs text-gray-500">Binding: <strong>{RESOURCE_LABEL[r.binding] ?? r.binding}</strong></p>
          )}
          <p className="text-xs text-gray-500">Water ≈ <strong>{r.people_equivalent.toLocaleString()}</strong> people/day</p>
          {r.headroom_mw.value !== null && (
            <p className="text-xs text-gray-500">
              Grid headroom: <strong>{r.headroom_mw.value} {r.headroom_mw.unit}</strong>{" "}
              <EvidenceBadge evidence={r.headroom_mw.evidence} />
            </p>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <MetricChip icon="⚡" label="Peak draw"  value={`${fmt(fp.peak_mw)} MW`} />
        <MetricChip icon="💧" label="Freshwater" value={`${fmt(fp.freshwater_mld)} MLD`} />
        <MetricChip icon="♻️" label="Reclaimed"  value={`${fmt(fp.reclaimed_mld)} MLD`} />
        <MetricChip icon="🌍" label="Campus"     value={`${fmt(fp.campus_ha)} ha`} />
        <MetricChip icon="🏭" label="CO₂/yr"     value={`${fp.carbon_t.toLocaleString(undefined, { maximumFractionDigits: 0 })} t`} />
        <MetricChip icon="💼" label="IT energy"  value={`${fp.it_mwh.toLocaleString(undefined, { maximumFractionDigits: 0 })} MWh/yr`} />
      </div>
      {r.notes.map((n) => <p key={n} className="text-xs text-gray-400">{n}</p>)}
    </div>
  );
}

function MetricChip({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-gray-50 px-2.5 py-2">
      <span className="text-brand"><Glyph icon={icon} className="h-4 w-4" /></span>
      <div>
        <p className="text-[10px] text-gray-400">{label}</p>
        <p className="text-xs font-semibold text-gray-800">{value}</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Row/NumRow helpers for detail panels (read-only, never calculate)
// ---------------------------------------------------------------------------

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-xs">
      <span className="text-gray-500">{label}</span>
      <span className="font-medium text-right">{value}</span>
    </div>
  );
}

function NumRow({ label, num, note }: {
  label: string;
  num: { value: number | null; unit: string; evidence: Evidence } | null | undefined;
  note?: string;
}) {
  if (!num) return null;
  return (
    <div className="text-xs">
      <div className="flex justify-between">
        <span className="text-gray-500">{label}</span>
        <span className="font-medium">
          {num.value != null ? `${fmt(num.value)} ${num.unit}` : "—"}
          {" "}<EvidenceBadge evidence={num.evidence} />
        </span>
      </div>
      {note && <p className="text-[10px] text-gray-400 mt-0.5">{note}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fix option card
// ---------------------------------------------------------------------------

function FixCard({ option, onApply }: { option: FixOption; onApply: (o: FixOption) => void }) {
  return (
    <Card
      title={
        <div className="flex items-start justify-between gap-2">
          <span className="text-sm font-semibold">{option.label}</span>
          <VerdictBadge verdict={option.verdict} />
        </div>
      }
    >
      <p className="text-sm text-gray-600 mt-2">{option.ai_explanation}</p>
      <div className="mt-3 space-y-1.5">
        {option.checks.map((c) => (
          <div key={c.resource} className="flex items-center justify-between text-xs">
            <span className="text-gray-500">{RESOURCE_LABEL[c.resource] ?? c.resource}</span>
            <div className="flex items-center gap-1">
              <span className="text-gray-400">{c.pressure_after != null ? `${(c.pressure_after * 100).toFixed(0)}%` : "—"}</span>
              <StatusBadge status={c.status} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs text-gray-400">
        <span>Score: <strong>{option.score != null ? Math.round(option.score) : "—"}</strong></span>
        <span title="Lower means fewer and smaller changes">Change cost: <strong>{option.change_cost}</strong></span>
      </div>
      <button
        onClick={() => onApply(option)}
        className="mt-3 w-full rounded-lg bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-700 transition-colors"
      >
        Apply this fix
      </button>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Timeline panel
// ---------------------------------------------------------------------------

function TimelinePanel({
  proj, resource, yearIndex, onYearChange, onResourceChange, playing, onTogglePlay,
}: {
  proj: Projection; resource: Resource; yearIndex: number;
  onYearChange: (i: number) => void; onResourceChange: (r: Resource) => void;
  playing: boolean; onTogglePlay: () => void;
}) {
  const years    = proj.years;
  const minYear  = years[0];
  const maxYear  = years[years.length - 1];
  const selYear  = years[yearIndex] ?? minYear;
  const series   = proj.series[resource] ?? [];
  const p10      = proj.p10[resource]    ?? [];
  const p90      = proj.p90[resource]    ?? [];
  const pressure = series[yearIndex]  ?? null;
  const pLo      = p10[yearIndex]     ?? null;
  const pHi      = p90[yearIndex]     ?? null;
  const status   = pressureStatus(pressure);
  const first    = proj.first[resource];
  const warnYear  = first?.warning  ?? null;
  const breachYear= first?.breach   ?? null;
  const isUnknown = first?.unknown  ?? false;
  const yearPct  = (y: number) => ((y - minYear) / (maxYear - minYear)) * 100;
  // years this close would print on top of each other, so the breach label moves up a row
  const crowded  = warnYear !== null && breachYear !== null && Math.abs(breachYear - warnYear) <= 4;
  // labels near either end stay inside the card
  const labelShift = (y: number) => (yearPct(y) < 6 ? "translateX(-20%)" : yearPct(y) > 94 ? "translateX(-80%)" : "translateX(-50%)");

  return (
    <Card
      title={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>Resource pressure timeline · 2026–2055</span>
          <EvidenceBadge evidence={proj.evidence} />
        </div>
      }
    >
      <div className="flex flex-wrap gap-2 mt-2 mb-4">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-pressed={playing}
          className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 transition-colors"
        >
          {playing ? "❚❚ Pause" : "▶ Play 2026–2055"}
        </button>
        {TIMELINE_RESOURCES.map(({ key, label, icon }) => (
          <button
            key={key}
            onClick={() => onResourceChange(key)}
            className={[
              "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
              key === resource
                ? "border-teal-500 bg-teal-50 text-teal-700"
                : "border-black/10 bg-white text-gray-600 hover:bg-gray-50",
            ].join(" ")}
          >
            <Glyph icon={icon} />{label}
          </button>
        ))}
      </div>

      <div className="flex items-end justify-between mb-3">
        <div>
          <p className="text-3xl font-bold leading-none tabular-nums">{selYear}</p>
          <p className="text-xs text-gray-400 mt-0.5">Selected year</p>
        </div>
        <div className="text-right">
          <div className="flex items-center justify-end gap-2">
            <span className="text-2xl font-bold leading-none tabular-nums">
              {pressure !== null ? `${(pressure * 100).toFixed(1)}%` : "—"}
            </span>
            <StatusBadge status={status} />
          </div>
          {pLo !== null && pHi !== null && (
            <p className="text-[10px] text-gray-400 mt-0.5">P10–P90: {(pLo * 100).toFixed(1)}% – {(pHi * 100).toFixed(1)}%</p>
          )}
        </div>
      </div>

      <Gauge value={pressure} label={RESOURCE_LABEL[resource] ?? resource} />

      <div className={`relative mb-2 px-1 ${crowded ? "mt-9" : "mt-5"}`}>
        {warnYear !== null && (
          <div className="absolute -top-5 flex flex-col items-center"
            style={{ left: `${yearPct(warnYear)}%`, transform: labelShift(warnYear) }}>
            <span className="text-[9px] font-semibold text-amber-600 leading-none whitespace-nowrap">⚠ {warnYear}</span>
            <div className="mt-0.5 h-3 w-px bg-amber-400" />
          </div>
        )}
        {breachYear !== null && (
          <div className={`absolute flex flex-col items-center ${crowded ? "-top-9" : "-top-5"}`}
            style={{ left: `${yearPct(breachYear)}%`, transform: labelShift(breachYear) }}>
            <span className="text-[9px] font-semibold text-red-600 leading-none whitespace-nowrap">● {breachYear}</span>
            <div className="mt-0.5 h-3 w-px bg-red-400" />
          </div>
        )}
        <input
          type="range" min={0} max={years.length - 1} step={1} value={yearIndex}
          onChange={(e) => onYearChange(Number(e.target.value))}
          className="w-full h-2 cursor-pointer appearance-none rounded-full bg-gray-200
            [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-5
            [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:rounded-full
            [&::-webkit-slider-thumb]:bg-teal-600 [&::-webkit-slider-thumb]:shadow-sm
            [&::-webkit-slider-thumb]:transition-all [&::-webkit-slider-thumb]:hover:scale-110"
          aria-label={`Select projection year (${selYear})`}
        />
        <div className="flex justify-between mt-1 text-[10px] text-gray-400">
          <span>{minYear}</span><span>{maxYear}</span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className={`rounded-lg px-2.5 py-2 text-xs ${warnYear !== null ? "bg-amber-50 text-amber-800" : "bg-gray-50 text-gray-400"}`}>
          <p className="font-semibold">First warning</p>
          <p className="text-sm font-bold mt-0.5">
            {isUnknown ? "Unknown" : warnYear !== null ? warnYear : "None in range"}
          </p>
        </div>
        <div className={`rounded-lg px-2.5 py-2 text-xs ${breachYear !== null ? "bg-red-50 text-red-800" : "bg-gray-50 text-gray-400"}`}>
          <p className="font-semibold">First breach</p>
          <p className="text-sm font-bold mt-0.5">
            {isUnknown ? "Unknown" : breachYear !== null ? breachYear : "None in range"}
          </p>
        </div>
      </div>
      <p className="mt-3 text-[10px] text-gray-400 leading-snug">{proj.note}</p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Application selector
// ---------------------------------------------------------------------------

function AppSelector({
  apps, selectedId, onSelect, title,
}: { apps: Application[]; selectedId: string | null; onSelect: (id: string) => void; title: string }) {
  const STATUS_COLOUR: Record<Application["status"], string> = {
    submitted:    "bg-blue-100 text-blue-800",
    under_review: "bg-purple-100 text-purple-800",
    approved:     "bg-green-100 text-green-800",
    conditional:  "bg-amber-100 text-amber-800",
    rejected:     "bg-red-100 text-red-800",
  };
  return (
    <Card title={title}>
      {apps.length === 0 && <p className="text-sm text-gray-500">No requests yet. You can still try a listed site.</p>}
      <ul className="divide-y divide-black/5">
        {apps.map((a) => (
          <li key={a.id}>
            <button
              onClick={() => onSelect(a.id)}
              className={[
                "w-full text-left py-2.5 px-1 rounded-lg transition-colors",
                selectedId === a.id ? "bg-teal-50 ring-1 ring-teal-400" : "hover:bg-gray-50",
              ].join(" ")}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{a.company}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{a.id} · {a.proposal.dc_type.toUpperCase()} · {a.proposal.it_mw} MW</p>
                  <p className="text-xs text-gray-400">{a.proposal.region_id}</p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium flex-shrink-0 ${STATUS_COLOUR[a.status]}`}>
                  {a.status.replace("_", " ")}
                </span>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Decision buttons
// ---------------------------------------------------------------------------

type DecideState = "idle" | "deciding" | "done";

function DecisionButtons({
  appId, currentStatus, onDecided,
  modified, appliedChanges, movedArea, engineVerdict, landVerified,
}: {
  landVerified: boolean;
  appId: string; currentStatus: Application["status"]; onDecided: (a: Application) => void;
  modified: Proposal | null; appliedChanges: string[]; movedArea: boolean; engineVerdict: Verdict;
}) {
  const [state, setState]       = useState<DecideState>("idle");
  const [conditions, setConds]  = useState("");
  const [landChecked, setLandChecked] = useState(landVerified);
  const [error, setError]       = useState<string | null>(null);

  const decide = useCallback(async (status: Application["status"]) => {
    setState("deciding"); setError(null);
    try {
      const typed = status === "conditional" && conditions.trim()
        ? conditions.split("\n").map((s) => s.trim()).filter(Boolean) : [];
      const approving = status !== "rejected";
      const condList = approving ? [...appliedChanges, ...typed] : typed;
      const updated = await api.decideApplication(appId, status, condList, approving ? modified ?? undefined : undefined, landChecked);
      onDecided(updated);
      setState("done");
    } catch (e) { setError((e as Error).message); setState("idle"); }
  }, [appId, conditions, onDecided, modified, appliedChanges, landChecked]);

  if (state === "done") return <p className="text-sm text-green-600 font-medium">Decision recorded. An approved site is now marked sold and is no longer suggested.</p>;
  const isFinal = currentStatus === "approved" || currentStatus === "rejected" || currentStatus === "conditional";

  return (
    <div className="space-y-3">
      {isFinal && (
        <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-2 py-1">
          Already decided: <strong>{currentStatus}</strong>. You can override below.
        </p>
      )}
      {movedArea && (
        <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-2 py-1">
          This option moves the project to another area. Ask the applicant to apply again with a chosen site there.
        </p>
      )}
      {modified && !movedArea && (
        <p className="text-xs text-teal-700 bg-teal-50 rounded-lg px-2 py-1">
          Approve or Conditional records the modified design shown here, with its changes as conditions.
          Reject applies to what the applicant submitted.
        </p>
      )}
      {engineVerdict === "reject" && (
        <p className="text-xs text-red-700 bg-red-50 rounded-lg px-2 py-1">The engine's verdict for this design is Reject.</p>
      )}
      <label className="flex items-start gap-2 text-xs text-gray-700">
        <input type="checkbox" checked={landChecked} onChange={(e) => setLandChecked(e.target.checked)} className="mt-0.5 h-4 w-4 accent-teal-600" />
        Land purchase verified (required to approve)
      </label>
      <div>
        <label className="text-xs text-gray-500 mb-1 block">Conditions (one per line, for conditional approval)</label>
        <textarea
          className="w-full rounded-lg border border-black/10 px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-teal-400 resize-none"
          rows={2} placeholder="e.g. Use treated water for cooling"
          value={conditions} onChange={(e) => setConds(e.target.value)}
        />
      </div>
      <div className="flex gap-2">
        <button disabled={state === "deciding" || movedArea || !landChecked} onClick={() => decide("approved")}
          className="flex-1 rounded-lg bg-green-600 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50 transition-colors">Approve</button>
        <button disabled={state === "deciding" || movedArea || !landChecked} onClick={() => decide("conditional")}
          className="flex-1 rounded-lg bg-amber-500 py-1.5 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-50 transition-colors">Conditional</button>
        <button disabled={state === "deciding"} onClick={() => decide("rejected")}
          className="flex-1 rounded-lg bg-red-600 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 transition-colors">Reject</button>
      </div>
      {error  && <p className="text-xs text-red-500">{error}</p>}
      {state === "deciding" && <p className="text-xs text-gray-400">Saving…</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function AuthoritySim() {
  const isAuthority = useUser().role === "authority";
  const pageName = isAuthority ? "Authority impact simulator" : "3D impact preview";

  // ── Application list ──────────────────────────────────────────────────────
  const appList = useApi<Application[]>(() => (isAuthority ? api.applications() : Promise.resolve([])), [isAuthority]);
  const [added, setAdded] = useState<Application[]>([]);
  const [recording, setRecording] = useState(false);
  // a company previews the sites suggested for its own requirements, best first
  const suggested = useApi<SiteVerification[]>(
    () => (isAuthority ? Promise.resolve([]) : api.recommend(loadRequirements() ?? DEFAULT_REQUIREMENTS)),
    [isAuthority],
  );
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  // decisions made in this session, so the list and header stay current without reloading
  const [decided, setDecided] = useState<Record<string, Application>>({});

  const selectedApp: Application | null = useMemo(() => {
    const base = added.find((a) => a.id === selectedAppId) ?? appList.data?.find((a) => a.id === selectedAppId) ?? null;
    return (base && decided[base.id]) || base;
  }, [appList.data, added, selectedAppId, decided]);

  const onDecided = useCallback((a: Application) => setDecided((prev) => ({ ...prev, [a.id]: a })), []);

  // ── What-if preview (clicked location or listed site) ──────────────────────
  const [whatIf, setWhatIf]       = useState<WhatIf | null>(null);
  const [picking, setPicking]     = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const [mapMode, setMapMode]     = useState<ViewMode>("campus");
  const [playing, setPlaying]     = useState(false);

  const subject: Application | null = useMemo(() => whatIf
    ? {
        id: "Preview", company: whatIf.label, site_id: whatIf.proposal.site_id ?? null, proposal: whatIf.proposal,
        status: "submitted", score: null, verdict: null, conditions: [], submitted_at: "", evidence: "simulated",
      }
    : selectedApp, [whatIf, selectedApp]);

  // ── Proposal override (after applying a fix) ───────────────────────────────
  const [proposalOverride, setProposalOverride] = useState<Proposal | null>(null);
  const [appliedChanges, setAppliedChanges]     = useState<string[]>([]);
  const activeProposal: Proposal = proposalOverride ?? subject?.proposal ?? DEMO_PROPOSAL;
  const movedArea = !!(proposalOverride && subject && proposalOverride.region_id !== subject.proposal.region_id);

  const resetView = useCallback(() => {
    setProposalOverride(null);
    setAppliedChanges([]);
    setTimelineActive(false);
    setPlaying(false);
    setFixOptions(null);
    setAdvice(null);
    setActiveTab("overview");
    setMapMode("campus");
    setPicking(false);
    setPickError(null);
  }, []);

  const handleSelectApp = useCallback((id: string) => {
    resetView();
    setWhatIf(null);
    setSelectedAppId(id);
  }, [resetView]);

  const handlePickSite = useCallback((picked: PickedSite) => {
    const base = activeProposal;
    resetView();
    setSelectedAppId(null);
    setWhatIf({
      label: picked.name,
      point: null,
      check: null,
      proposal: { ...base, region_id: picked.region_id, site_id: picked.id },
    });
  }, [activeProposal, resetView]);

  // links: /authority?app=APP-001 opens an application, /authority?site=ID previews a listed site
  const [params] = useSearchParams();
  const wantedApp = params.get("app");
  const wantedSite = params.get("site");
  useEffect(() => {
    if (wantedApp) handleSelectApp(wantedApp);
  }, [wantedApp, handleSelectApp]);
  useEffect(() => {
    if (!wantedSite) return;
    let alive = true;
    api.recommend(loadRequirements() ?? DEFAULT_REQUIREMENTS)
      .then((rows) => {
        // a region filter in the saved answers may leave this site out
        return rows.some((row) => row.site_id === wantedSite)
          ? rows
          : api.recommend({ ...(loadRequirements() ?? DEFAULT_REQUIREMENTS), region: null });
      })
      .then((rows) => {
        const row = rows.find((item) => item.site_id === wantedSite);
        if (!alive || !row?.proposal) return;
        resetView();
        setSelectedAppId(null);
        setWhatIf({ label: row.name, point: null, check: null, proposal: proposalFromRequirements(row, row.proposal) });
      })
      .catch((e: Error) => alive && setPickError(`Could not load that site: ${e.message}`));
    return () => { alive = false; };
  }, [wantedSite, resetView]);

  const wantsNew = params.get("new") === "1";
  useEffect(() => { if (wantsNew && isAuthority) setRecording(true); }, [wantsNew, isAuthority]);

  /** Open a suggested site with the design the company asked for, so its impact and any correction both show. */
  const previewSite = useCallback((row: SiteVerification) => {
    const proposal = row.proposal;
    if (!proposal) return;
    const asked = proposalFromRequirements(row, proposal);
    resetView();
    setSelectedAppId(null);
    setWhatIf({ label: row.name, point: null, check: null, proposal: asked });
  }, [resetView]);

  // with nothing chosen yet, a company sees its best suggestion straight away
  const autoShown = useRef(false);
  useEffect(() => {
    if (autoShown.current || isAuthority || wantedSite || whatIf) return;
    const best = suggested.data?.find((s) => s.group !== "excluded" && s.proposal);
    if (!best) return;
    autoShown.current = true;
    previewSite(best);
  }, [isAuthority, wantedSite, whatIf, suggested.data, previewSite]);

  /** Change the facility design in a what-if preview. Applications are never edited this way. */
  const updateWhatIfDesign = useCallback((next: {
    itMw: number;
    acres: number;
    cooling: Proposal["cooling"];
    reclaimedShare: number;
    phases: 1 | 2;
  }) => {
    if (!whatIf || !(next.itMw > 0) || !(next.acres > 0)) return;
    const preset = COOLING_FIGURES[next.cooling];
    resetView();
    setWhatIf({
      ...whatIf,
      proposal: {
        ...whatIf.proposal,
        it_mw: next.itMw,
        campus_acres: next.acres,
        cooling: next.cooling,
        pue_annual: preset ? preset.pue_annual : whatIf.proposal.pue_annual,
        pue_peak: preset ? preset.pue_peak : whatIf.proposal.pue_peak,
        wue: preset ? preset.wue : whatIf.proposal.wue,
        reclaimed_share: next.reclaimedShare,
        phases: next.phases,
      },
    });
  }, [whatIf, resetView]);

  // ── Simulation ─────────────────────────────────────────────────────────────
  const sim = useApi<SimulateResult>(
    () => api.simulate(activeProposal) as Promise<SimulateResult>,
    [activeProposal],
  );

  // ── Site verification (for water/land/power detail panels) ─────────────────
  // a fix that moves to another area has no site: never keep showing the old site's details for it
  const siteId = activeProposal.site_id ?? (proposalOverride ? null : subject?.site_id ?? null);
  const verify = useApi<SiteVerification | null>(
    () => siteId
      ? (api.verify(siteId) as unknown as Promise<SiteVerification>)
      : Promise.resolve(null),
    [siteId],
  );

  // ── What the site would connect to ──────────────────────────────────────────
  const nearbyData = useApi<Nearby | null>(
    () => (siteId && !USE_MOCK ? api.nearby(siteId) : Promise.resolve(null)),
    [siteId],
  );

  // ── Fix options ─────────────────────────────────────────────────────────────
  const [fixOptions, setFixOptions]       = useState<FixOption[] | null>(null);
  const [advice, setAdvice]               = useState<Suggestion["advice"] | null>(null);
  const [fetchingFixes, setFetchingFixes] = useState(false);

  const findFixes = useCallback(async () => {
    setFetchingFixes(true);
    try {
      const s = await api.suggest(activeProposal) as Suggestion;
      setFixOptions(s.options);
      setAdvice(s.advice);
    } finally { setFetchingFixes(false); }
  }, [activeProposal]);

  const applyFix = useCallback((option: FixOption) => {
    setProposalOverride(option.proposal);
    setAppliedChanges((prev) => [...prev, ...option.changes]);
    setTimelineActive(false);
    setFixOptions(null);
    setAdvice(null);
  }, []);

  // ── Projection timeline ────────────────────────────────────────────────────
  const proj = useApi<Projection>(
    () => api.projection(activeProposal) as Promise<Projection>,
    [activeProposal],
  );
  const [yearIndex, setYearIndex]               = useState(0);
  const [timelineActive, setTimelineActive]     = useState(false);
  const [timelineResource, setTimelineResource] = useState<Resource>("grid_mw");

  const prevProj = useRef(proj.data);
  useEffect(() => {
    if (proj.data !== prevProj.current) { setYearIndex(0); setTimelineActive(false); prevProj.current = proj.data; }
  }, [proj.data]);

  const projPressure: number | null = proj.data?.series?.[timelineResource]?.[yearIndex] ?? null;

  const lastIndex = (proj.data?.years.length ?? 1) - 1;
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setYearIndex((i) => Math.min(i + 1, lastIndex)), 450);
    return () => window.clearInterval(timer);
  }, [playing, lastIndex]);
  useEffect(() => {
    if (playing && yearIndex >= lastIndex) setPlaying(false);
  }, [playing, yearIndex, lastIndex]);
  const togglePlay = useCallback(() => {
    if (!playing && yearIndex >= lastIndex) setYearIndex(0);
    setTimelineActive(true);
    setPlaying((value) => !value);
  }, [playing, yearIndex, lastIndex]);

  // ── Map view ──────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<ImpactTab>("overview");
  const handleTabChange = useCallback((t: ImpactTab) => {
    setActiveTab(t);
    setMapMode(t === "water" || t === "electricity" ? "connections" : t === "environment" ? "district" : "campus");
  }, []);

  const sitesData          = useApi(() => api.layer("sites"),            []);
  const districtsData      = useApi(() => api.layer("districts"),        []);

  // ── Derived values ─────────────────────────────────────────────────────────
  // position comes from the site layer; with no known site, nothing is drawn rather than guessing a spot
  const sitePoint = sitesData.data?.features.find((f) => f.properties.id === siteId);
  const coord = sitePoint ? (sitePoint.geometry.coordinates as [number, number])
    : whatIf?.point && !movedArea ? whatIf.point : null;
  const regionId = activeProposal.region_id;
  const r: SimulateResult | null = sim.data ?? null;
  const fp: Footprint | null     = r?.footprint ?? null;

  const checkByResource = useMemo(() => {
    const m: Partial<Record<Resource, ResourceCheck>> = {};
    for (const c of r?.checks ?? []) m[c.resource] = c;
    return m;
  }, [r]);

  // ── Render guards ──────────────────────────────────────────────────────────
  if (appList.loading) {
    return (
      <div>
        <PageHeader title={pageName} />
        <p className="text-sm text-gray-400">Loading applications…</p>
      </div>
    );
  }
  if (appList.error) {
    return (
      <div>
        <PageHeader title={pageName} />
        <p className="text-sm text-red-500">Could not load applications: {appList.error}</p>
      </div>
    );
  }

  const apps = [...added, ...(appList.data ?? []).filter((a) => !added.some((b) => b.id === a.id))].map((a) => decided[a.id] ?? a);
  // a clicked point has its own water and power screening
  const pointCheck = !siteId && !movedArea ? whatIf?.check ?? null : null;
  const verifyData = (pointCheck ?? verify.data ?? null) as SiteVerification | null;
  // (a plain value, not a hook: this runs after the early returns above)
  const connections = (siteId ? (nearbyData.data?.site_id === siteId ? nearbyData.data.features : null) : pointCheck?.nearby)
    ?? NO_CONNECTIONS;
  const simulatedDistances = Boolean(siteId && nearbyData.data?.site_id === siteId && nearbyData.data.card_uses_simulated);
  const bindingCheck = r?.checks.find((c) => c.resource === r.binding) ?? null;
  const regionName = String(districtsData.data?.features.find((f) => f.properties.region_id === regionId)?.properties.name ?? "District");
  const districtPressure = timelineActive ? projPressure : bindingCheck?.pressure_after ?? null;

  return (
    <div className="space-y-5">
      <PageHeader title={pageName}>
        <p className="text-sm text-muted">
          {isAuthority
            ? "Record a request received offline, or pick a listed site by district, to see the impact of a data centre there."
            : "See what your data centre would do to an area, compare water and cooling choices, and correct the design before you buy land."}
        </p>
      </PageHeader>

      {recording && isAuthority && (
        <RecordRequest
          onClose={() => setRecording(false)}
          onRecorded={(a) => { setAdded((list) => [a, ...list]); setRecording(false); handleSelectApp(a.id); }}
        />
      )}

      {/* ── Application selector ── */}
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <div className="space-y-3">
          <button
            type="button"
            aria-pressed={picking}
            onClick={() => { setPicking((value) => !value); setPickError(null); }}
            className={`w-full rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${picking ? "border-teal-600 bg-teal-600 text-white" : "border-teal-500 text-teal-700 hover:bg-teal-50"}`}
          >
            {picking ? "Cancel location picking" : "Pick site by district"}
          </button>
          {pickError && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">{pickError}</p>}
          {isAuthority ? (
            <>
              <button type="button" onClick={() => setRecording((v) => !v)} className="w-full rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand-dark">
                + Record an offline request
              </button>
              <AppSelector apps={apps} selectedId={selectedAppId} onSelect={handleSelectApp} title="Requests" />
            </>
          ) : (
            <Card title="Suggested for you">
              {suggested.loading && <p className="text-sm text-gray-500">Finding sites…</p>}
              <ul className="max-h-[26rem] space-y-1 overflow-y-auto">
                {(suggested.data ?? []).filter((s) => s.group !== "excluded").slice(0, 8).map((s) => (
                  <li key={s.site_id}>
                    <button type="button" onClick={() => previewSite(s)} className={`w-full rounded-lg px-2 py-2 text-left ${whatIf?.proposal.site_id === s.site_id ? "bg-teal-50 ring-1 ring-teal-400" : "hover:bg-gray-50"}`}>
                      <span className="block text-sm font-medium">{s.name}</span>
                      <span className="block text-xs text-gray-500">{s.district} · {s.group === "viable" ? "ready" : s.group === "needs_change" ? "needs a change" : "to confirm"}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <Link to="/company" className="mt-2 inline-block text-xs font-semibold text-brand hover:underline">Change requirements</Link>
            </Card>
          )}
        </div>

        {/* Map: view buttons and explanation sit above it, so nothing covers the picture */}
        <div className="flex min-w-0 flex-col gap-2">
          {!picking && subject && coord && (
            <div className="rounded-xl border border-black/10 bg-white px-3 py-2 shadow-sm">
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Map view">
                {([["campus", "Campus"], ["connections", "Power and water"], ["district", "District"]] as const).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={mapMode === mode}
                    onClick={() => setMapMode(mode)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${mapMode === mode ? "bg-teal-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
                  >
                    {label}
                  </button>
                ))}
                {timelineActive && (
                  <button type="button" onClick={() => { setPlaying(false); setTimelineActive(false); }} className="ml-auto text-xs font-semibold text-teal-700 underline">
                    Back to verdict colours
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-xs leading-5 text-gray-600">
                {mapMode === "campus" && `The campus area is to scale (${activeProposal.campus_acres} acres): change the acres or megawatts and the drawing changes with them. Rings show water (blue) and power (amber) draw.`}
                {mapMode === "connections" && (connectionsFor(activeTab, connections).length
                  ? "Lines run to the nearest mapped sources, straight-line. Nearby does not mean capacity is allocated."
                  : "Nearest sources are not available for this location.")}
                {mapMode === "district" && `The district's column shows ${timelineActive ? RESOURCE_LABEL[timelineResource] : r?.binding ? RESOURCE_LABEL[r.binding] : "the tightest resource"} after this project. Green is below 80% of the limit, amber 80% to under 100%, red 100% or more.`}
                {" "}
                <span className="font-semibold">
                  {timelineActive ? `Colour: pressure in ${proj.data?.years[yearIndex] ?? ""}.` : mapMode === "district" ? "" : "Colour: the verdict."}
                </span>
              </p>
              {mapMode === "campus" && fp && (
                <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-700">
                  <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: r?.verdict === "approve" ? "#1f9d55" : r?.verdict === "conditional" ? "#d48806" : r?.verdict === "reject" ? "#d64545" : "#648cb4" }} />Server halls: <strong>{activeProposal.it_mw} MW IT</strong></li>
                  <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" />Cooling and <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />water: <strong>{fp.site_water_mld.toFixed(3)} MLD</strong></li>
                  <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />Substation yard: <strong>{fp.peak_mw.toFixed(1)} MW peak</strong></li>
                </ul>
              )}
              {mapMode === "connections" && connectionsFor(activeTab, connections).length > 0 && (
                <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  {connectionsFor(activeTab, connections).map((f) => (
                    <li key={f.kind} className="flex items-center gap-1.5 text-xs text-gray-700">
                      <span className={`h-2.5 w-2.5 rounded-full ${CONNECTION_STYLE[f.kind].swatch}`} />
                      {f.name ?? CONNECTION_STYLE[f.kind].label}: <strong>{f.km} km</strong>
                    </li>
                  ))}
                </ul>
              )}
              {mapMode === "connections" && simulatedDistances && (
                <p className="mt-1 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
                  This demo site's figures below use simulated distances. These lines show the real mapped features, so they differ.
                </p>
              )}
            </div>
          )}

          <div className="relative h-[460px] overflow-hidden rounded-xl border border-black/5 shadow-sm lg:h-[520px]">
            {picking ? (
              <LocationPicker districts={districtsData.data ?? null} sites={sitesData.data ?? null} onPickSite={handlePickSite} />
            ) : subject && coord ? (
              <ImpactOverlay
                coord={coord}
                proposal={activeProposal}
                footprint={fp}
                verdict={r?.verdict ?? "unconfirmed"}
                projPressure={proj.data && timelineActive ? projPressure : null}
                mode={mapMode}
                activeTab={activeTab}
                regionId={regionId}
                districts={districtsData.data ?? null}
                districtPressure={districtPressure}
                districtLabel={`${regionName}\n${(timelineActive ? RESOURCE_LABEL[timelineResource] : r?.binding ? RESOURCE_LABEL[r.binding] : "Pressure")}: ${districtPressure == null ? "unknown" : `${Math.round(districtPressure * 100)}% of limit`}`}
                connections={connections}
              />
            ) : (
              <div className="h-full flex items-center justify-center bg-gray-50 px-6 text-center text-sm text-gray-400">
                {!subject ? "Select an application, or use Pick site by district"
                  : sitesData.loading ? "Loading site location…"
                  : movedArea ? "This option moves the project to another area. No site is chosen there yet, so nothing is drawn."
                  : "This application has no known site location, so nothing is drawn."}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Selected application header ── */}
      {subject && r && <SiteHeader app={subject} sim={r} />}

      {whatIf && (
        <form
          key={`${activeProposal.site_id ?? ""}-${activeProposal.it_mw}-${activeProposal.campus_acres}-${activeProposal.cooling}-${activeProposal.reclaimed_share}-${activeProposal.phases}-${whatIf.label}`}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            updateWhatIfDesign({
              itMw: Number(form.get("it_mw")),
              acres: Number(form.get("acres")),
              cooling: String(form.get("cooling") || activeProposal.cooling) as Proposal["cooling"],
              reclaimedShare: Number(form.get("reclaimed_share")),
              phases: Number(form.get("phases")) === 2 ? 2 : 1,
            });
          }}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm"
        >
          <label className="text-xs text-muted">
            IT capacity (MW)
            <input name="it_mw" type="number" min="1" step="any" defaultValue={activeProposal.it_mw} className="mt-1 block w-24 rounded-lg border border-slate-200 px-2 py-1 text-sm text-ink" />
          </label>
          <label className="text-xs text-muted">
            Campus (acres)
            <input name="acres" type="number" min="1" step="any" defaultValue={activeProposal.campus_acres} className="mt-1 block w-24 rounded-lg border border-slate-200 px-2 py-1 text-sm text-ink" />
          </label>
          <label className="text-xs text-muted">
            Cooling &amp; coolant
            <select name="cooling" defaultValue={activeProposal.cooling} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-ink">
              <option value="liquid">Liquid closed-loop (PUE 1.15 · WUE 0.1)</option>
              <option value="hybrid">Hybrid (PUE 1.35 · WUE 0.8)</option>
              <option value="evaporative">Evaporative water (PUE 1.30 · WUE 1.8)</option>
              <option value="air">Air dry (PUE 1.50 · WUE 0.2)</option>
              {activeProposal.cooling === "custom" && (
                <option value="custom">Custom (PUE {activeProposal.pue_annual} · WUE {activeProposal.wue})</option>
              )}
            </select>
          </label>
          <label className="text-xs text-muted">
            Water source
            <select name="reclaimed_share" defaultValue={String(activeProposal.reclaimed_share >= 0.99 ? 1 : activeProposal.reclaimed_share >= 0.4 ? 0.5 : 0)} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-ink">
              <option value="0">Freshwater (0% treated)</option>
              <option value="0.5">Mixed (50% treated STP)</option>
              <option value="1">Treated STP (100% reclaimed)</option>
            </select>
          </label>
          <label className="text-xs text-muted">
            Phasing
            <select name="phases" defaultValue={String(activeProposal.phases)} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-ink">
              <option value="1">1 phase</option>
              <option value="2">2 phases</option>
            </select>
          </label>
          <button type="submit" className="rounded-lg bg-brand px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark">Re-run</button>
          <p className="min-w-0 flex-1 text-xs text-muted">
            {activeProposal.dc_type.toUpperCase()} at {Math.round(activeProposal.utilization * 100)}% use · PUE {activeProposal.pue_annual} · WUE {activeProposal.wue} L/kWh.
            {whatIf.check && !whatIf.check.pilot && " Limits here are Zerova estimates and no land limit is known, so it cannot be approved on these figures."}
          </p>
        </form>
      )}

      {subject && r && (
        <ImpactChoices
          proposal={activeProposal}
          sim={r}
          place={`${regionName} district`}
          onSite={previewSite}
          onFix={applyFix}
          onUse={(choice) => applyFix({
            label: choice.label, changes: [choice.label], proposal: choice.proposal, checks: choice.checks,
            score: choice.score ?? 0, verdict: choice.verdict, change_cost: 1, ai_explanation: "",
          })}
        />
      )}

      {/* ── Simulation state banners ── */}
      {subject && (
        <>
          {sim.loading && <p className="text-sm text-gray-400 animate-pulse">Running simulation…</p>}
          {sim.error   && <p className="text-sm text-red-500">Simulation failed: {sim.error}</p>}
          {proposalOverride && (
            <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
              <span>⚠</span>
              <span>Showing a modified design: {appliedChanges.join("; ")}. Not recorded until you decide.</span>
              <button
                onClick={() => { setProposalOverride(null); setAppliedChanges([]); setFixOptions(null); setAdvice(null); }}
                className="ml-auto rounded px-2 py-0.5 bg-amber-200 hover:bg-amber-300 transition-colors"
              >
                Reset
              </button>
            </div>
          )}
        </>
      )}

      {/* ── Main content (requires simulation result) ── */}
      {subject && r && (
        <>
          {/* Tab bar */}
          <TabBar active={activeTab} onChange={handleTabChange} />

          {/* Two-column layout: tab panel (left) + decision/score (right) */}
          <div className="grid gap-5 lg:grid-cols-[1fr_320px]">

            {/* ── Left: animated tab content ── */}
            <div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.25 }}
                >
                  {activeTab === "overview" && <Card title="Impact overview"><OverviewPanel r={r} /></Card>}

                  {activeTab === "water" && (
                    <Card title="Water impact analysis">
                      <WaterPanel check={checkByResource.freshwater_mld ?? null} verify={verifyData} />
                      {verify.loading && <p className="text-xs text-gray-400 mt-2">Loading site detail…</p>}
                    </Card>
                  )}

                  {activeTab === "electricity" && (
                    <Card title="Electricity impact analysis">
                      <ElectricityPanel check={checkByResource.grid_mw ?? null} verify={verifyData} />
                      {verify.loading && <p className="text-xs text-gray-400 mt-2">Loading site detail…</p>}
                    </Card>
                  )}

                  {activeTab === "land" && (
                    <Card title="Land impact analysis">
                      <LandPanel
                        check={checkByResource.land_ha ?? null}
                        verify={verifyData}
                        proposal={activeProposal}
                      />
                      {verify.loading && <p className="text-xs text-gray-400 mt-2">Loading site detail…</p>}
                    </Card>
                  )}

                  {activeTab === "environment" && (
                    <Card title="Environmental impact analysis">
                      <EnvironmentPanel footprint={fp} proj={proj.data ?? null} checks={r.checks} />
                    </Card>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Footprint cards — always visible below the tab content */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-5 mt-4">
                <FootprintCard icon="⚡" label="Facility energy"  value={fp?.facility_mwh ?? null}  unit="MWh/yr" sub={fp ? `Peak ${fp.peak_mw} MW` : undefined} />
                <FootprintCard icon="💧" label="Freshwater draw"  value={fp?.freshwater_mld ?? null} unit="MLD" />
                <FootprintCard icon="♻️" label="Reclaimed water"  value={fp?.reclaimed_mld ?? null}  unit="MLD" />
                <FootprintCard icon="🌍" label="Campus land"      value={fp?.campus_ha ?? null}       unit="ha"  sub={fp ? `${fp.generation_land_ha_year.toFixed(0)} ha·yr generation` : undefined} />
                <FootprintCard icon="🏭" label="Carbon"           value={fp?.carbon_t ?? null}        unit="t CO₂/yr" />
              </div>

              {/* Full before/after resource gauges */}
              <Card title="All resource pressures — before and after" className="mt-4">
                <div className="grid gap-5 sm:grid-cols-2 mt-2">
                  {r.checks.map((c) => <BeforeAfterGauge key={c.resource} check={c} />)}
                </div>
              </Card>
            </div>

            {/* ── Right: score, decision, fixes ── */}
            <div className="space-y-4">
              <Card title="Impact score &amp; verdict">
                <div className="flex items-center gap-4 mt-2">
                  <ScoreRing score={r.score} verdict={r.verdict} />
                  <div className="space-y-1.5">
                    <VerdictBadge verdict={r.verdict} />
                    {r.binding && (
                      <p className="text-xs text-gray-500">
                        Binding: <strong>{RESOURCE_LABEL[r.binding] ?? r.binding}</strong>
                      </p>
                    )}
                  </div>
                </div>
                {r.notes.map((n) => (
                  <p key={n} className="mt-2 text-xs text-gray-400">{n}</p>
                ))}
              </Card>

              <Card title={isAuthority ? "Authority decision" : "What happens next"}>
                {!whatIf && selectedApp ? (
                  <DecisionButtons
                    key={selectedApp.id}
                    appId={selectedApp.id}
                    currentStatus={selectedApp.status}
                    onDecided={onDecided}
                    modified={proposalOverride}
                    appliedChanges={appliedChanges}
                    movedArea={movedArea}
                    engineVerdict={r.verdict}
                    landVerified={Boolean(selectedApp.land_verified)}
                  />
                ) : (
                  <p className="text-xs text-gray-500">
                    {isAuthority
                      ? "This is a preview, so there is nothing to approve. Record the offline request to decide on it."
                      : "This is a preview for planning. Buy the land and complete the procedures offline; the authority then decides."}
                  </p>
                )}
                {r.verdict !== "approve" && (
                  <div className="mt-4 border-t border-black/5 pt-3">
                    <button
                      disabled={fetchingFixes}
                      onClick={findFixes}
                      className="w-full rounded-lg border border-teal-500 py-1.5 text-sm text-teal-600 hover:bg-teal-50 disabled:opacity-50 transition-colors"
                    >
                      {fetchingFixes ? "Finding fixes…" : "Find fix options"}
                    </button>
                  </div>
                )}
              </Card>

              {/* AI advice */}
              {advice && (
                <Card title={
                  <div className="flex items-center gap-2">
                    <span>{advice.source === "ai" ? "AI advice" : "Advisory note"}</span>
                    {advice.source === "ai" && advice.model && (
                      <span className="text-[10px] rounded bg-purple-100 text-purple-700 px-1.5 py-0.5">{advice.model}</span>
                    )}
                  </div>
                }>
                  <p className="text-sm text-gray-700">{advice.text}</p>
                  {advice.source !== "ai" && <p className="mt-1 text-xs text-gray-400">Template text (AI unavailable)</p>}
                </Card>
              )}
            </div>
          </div>

          {/* ── Fix options ── */}
          {fixOptions && fixOptions.length > 0 && (
            <div>
              <h2 className="mb-3 text-base font-semibold">
                Fix options <span className="text-sm font-normal text-gray-400">— apply one to rerun the simulation</span>
              </h2>
              <div className="grid gap-4 md:grid-cols-3">
                {fixOptions.slice(0, 3).map((o) => (
                  <FixCard key={o.label} option={o} onApply={applyFix} />
                ))}
              </div>
            </div>
          )}

          {/* ── Timeline ── */}
          {proj.loading && <p className="text-sm text-gray-400 animate-pulse">Loading projection…</p>}
          {proj.error   && <p className="text-sm text-red-500">Projection unavailable: {proj.error}</p>}
          {proj.data && (
            <TimelinePanel
              proj={proj.data}
              resource={timelineResource}
              yearIndex={yearIndex}
              playing={playing}
              onTogglePlay={togglePlay}
              onYearChange={(i) => { setPlaying(false); setYearIndex(i); setTimelineActive(true); }}
              onResourceChange={(res) => { setTimelineResource(res); setTimelineActive(true); }}
            />
          )}
        </>
      )}

      {!subject && apps.length === 0 && (
        <Card><p className="text-sm text-gray-400">No applications found in the system.</p></Card>
      )}
    </div>
  );
}
