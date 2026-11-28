// Owner: Keerthana — 3D interactive map (work split page 6, section A).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import DeckGL from "@deck.gl/react";
import type { MapViewState } from "@deck.gl/core";
import { GeoJsonLayer, ScatterplotLayer, PathLayer, TextLayer } from "@deck.gl/layers";
import Map from "react-map-gl/maplibre";
import { api, DEMO_PROPOSAL } from "../api/client";
import { useElementWidth } from "../hooks/useElementWidth";
import { describeRequirements, loadRequirements } from "../lib/requirements";
import { useApi } from "../hooks/useApi";
import { EvidenceBadge, PageHeader, StatusBadge } from "../components/ui";
import type { Evidence, Num, Requirements, SiteVerification, Status } from "../types";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const BASEMAP = "https://tiles.openfreemap.org/styles/liberty";
const INITIAL_VIEW: MapViewState = {
  longitude: 78.9,
  latitude: 17.9,
  zoom: 7.4,
  pitch: 50,
  bearing: -15,
};
// Beyond this zoom the district columns lie flat, so they never hide the site being looked at.
const FLAT_ABOVE_ZOOM = 9;
// Used for the top-3 list until the company has run the wizard.
const EXAMPLE_REQUIREMENTS: Requirements = {
  region: null,
  it_mw: DEMO_PROPOSAL.it_mw,
  dc_type: DEMO_PROPOSAL.dc_type,
  cooling: DEMO_PROPOSAL.cooling,
  tenure: "either",
};

// ---------------------------------------------------------------------------
// Layer toggle configuration
// ---------------------------------------------------------------------------

type LayerId =
  | "districts"
  | "sites"
  | "datacentres"
  | "reservoirs"
  | "stp"
  | "substations"
  | "power_lines"
  | "power_plants"
  | "industrial_areas"
  | "groundwater"
  | "land_categories";

interface LayerMeta {
  label: string;
  colour: string;
  defaultOn: boolean;
}

const LAYER_META: Record<LayerId, LayerMeta> = {
  districts:        { label: "Districts (pressure)",  colour: "bg-emerald-500", defaultOn: true  },
  groundwater:      { label: "Groundwater category",  colour: "bg-blue-600",    defaultOn: false },
  land_categories:  { label: "Land zoning of sites",  colour: "bg-lime-600",    defaultOn: false },
  sites:            { label: "Candidate sites",        colour: "bg-teal-600",    defaultOn: true  },
  datacentres:      { label: "Data centres",           colour: "bg-violet-500",  defaultOn: true  },
  reservoirs:       { label: "Reservoirs",             colour: "bg-sky-400",     defaultOn: false },
  stp:              { label: "STPs",                   colour: "bg-cyan-600",    defaultOn: false },
  substations:      { label: "Substations",            colour: "bg-yellow-400",  defaultOn: false },
  power_lines:      { label: "Transmission lines",     colour: "bg-amber-500",   defaultOn: false },
  power_plants:     { label: "Power plants",           colour: "bg-orange-500",  defaultOn: false },
  industrial_areas: { label: "Industrial areas",       colour: "bg-stone-400",   defaultOn: false },
};

// ---------------------------------------------------------------------------
// Local GeoJSON feature types
// ---------------------------------------------------------------------------

interface AnalystRow {
  region_id: string;
  grid_mw: number | null;
  freshwater_mld: number | null;
  reclaimed_mld: number | null;
  land_ha: number | null;
  pilot: boolean;
}

interface DistrictRow extends AnalystRow {
  groundwater_stage_pct: number | null;
  water_stress_label: string | null;
  population: number | null;
  facilities: number | null;
  applications: number | null;
}

type Coord2 = [number, number];

interface PointFeature<P extends Record<string, unknown>> {
  geometry: { type: "Point"; coordinates: Coord2 };
  properties: P;
}
interface LineFeature<P extends Record<string, unknown>> {
  geometry: { type: "LineString"; coordinates: Coord2[] };
  properties: P;
}

interface SiteProps    { [k: string]: unknown; id: string; name: string; region_id: string; district: string; ownership: "government" | "private" | "unknown"; zoning: string; evidence: string }
interface DcProps      { [k: string]: unknown; id: string; name: string; operator: string | null; status: string; it_mw: number | null; district: string; region_id: string; evidence: string }
interface WaterProps   { [k: string]: unknown; id: string; name: string | null; operator: string | null; evidence: string; source_id: string }
interface SubProps     { [k: string]: unknown; id: string; name: string | null; operator: string | null; evidence: string; source_id: string; kv: number | null }
interface LineProps    { [k: string]: unknown; id: string; name: string | null; operator: string | null; evidence: string; source_id: string; kv: number | null }
interface PlantProps   { [k: string]: unknown; id: string; name: string | null; operator: string | null; evidence: string; source_id: string; source: "coal" | "hydro" | "solar" | null; output_mw: number | null }
interface IndustryProps{ [k: string]: unknown; id: string; name: string | null; operator: string | null; evidence: string; source_id: string }

// ---------------------------------------------------------------------------
// Selection discriminated union
// ---------------------------------------------------------------------------

type Selection =
  | { kind: "site";       siteId: string; name: string; lon: number; lat: number }
  | { kind: "district";   regionId: string; name: string; lon: number; lat: number }
  | { kind: "datacentre"; id: string; name: string; operator: string | null; it_mw: number | null; district: string; evidence: string; lon: number; lat: number }
  | { kind: "generic";    layerId: string; properties: Record<string, unknown>; lon: number; lat: number };

// ---------------------------------------------------------------------------
// Colour helpers
// ---------------------------------------------------------------------------

function deriveStatus(r: AnalystRow): Status {
  const vals = [r.grid_mw, r.freshwater_mld, r.reclaimed_mld, r.land_ha].filter((v): v is number => v !== null);
  if (!vals.length) return "unknown";
  const w = Math.max(...vals);
  return w >= 1.0 ? "breach" : w >= 0.8 ? "warning" : "ok";
}

function statusColour(s: Status): [number, number, number, number] {
  if (s === "breach")  return [214,  69,  69, 220];
  if (s === "warning") return [212, 136,   6, 220];
  if (s === "ok")      return [ 31, 157,  85, 220];
  return [138, 149, 155, 160];
}

function worstPressure(r: AnalystRow): number {
  const vals = [r.grid_mw, r.freshwater_mld, r.reclaimed_mld, r.land_ha].filter((v): v is number => v !== null);
  return vals.length ? Math.max(...vals) : 0;
}

type Rgba = [number, number, number, number];

const GROUNDWATER_STYLE: Record<string, { colour: Rgba; swatch: string; label: string }> = {
  safe:           { colour: [ 56, 132, 255, 150], swatch: "bg-blue-500",   label: "Safe (70% or less)" },
  semi_critical:  { colour: [212, 168,   6, 170], swatch: "bg-yellow-500", label: "Semi-critical (70-90%)" },
  critical:       { colour: [232, 116,  32, 180], swatch: "bg-orange-500", label: "Critical (90-100%)" },
  over_exploited: { colour: [214,  69,  69, 190], swatch: "bg-red-500",    label: "Over-exploited (over 100%)" },
  unknown:        { colour: [138, 149, 155, 120], swatch: "bg-gray-400",   label: "Unknown" },
};

const ZONING_STYLE: Record<string, { colour: Rgba; swatch: string; label: string }> = {
  industrial:   { colour: [101, 163,  13, 200], swatch: "bg-lime-600",   label: "Industrial" },
  it_ites:      { colour: [ 37,  99, 235, 200], swatch: "bg-blue-600",   label: "IT / ITES" },
  agricultural: { colour: [202, 138,   4, 200], swatch: "bg-yellow-600", label: "Agricultural (not permitted)" },
  residential:  { colour: [219,  39, 119, 200], swatch: "bg-pink-600",   label: "Residential (not permitted)" },
  conservation: { colour: [  6,  95,  70, 200], swatch: "bg-emerald-800", label: "Conservation (not permitted)" },
  unknown:      { colour: [138, 149, 155, 180], swatch: "bg-gray-400",   label: "Not published" },
};

function lineColourByKv(kv: number | null): [number, number, number, number] {
  if (!kv)       return [180, 160, 100, 180];
  if (kv >= 400) return [255, 100,  40, 220];
  if (kv >= 220) return [255, 180,   0, 210];
  return [220, 220,  80, 190];
}

function plantColour(source: string | null): [number, number, number, number] {
  if (source === "coal")  return [120,  80,  50, 220];
  if (source === "hydro") return [ 40, 140, 200, 220];
  if (source === "solar") return [250, 200,   0, 220];
  return [160, 160, 160, 200];
}

// ---------------------------------------------------------------------------
// Tooltip helper
// ---------------------------------------------------------------------------

type PickedObject = { properties?: Record<string, unknown>; geometry?: { type: string } };

function tooltipFor(obj: PickedObject): string | null {
  const p = obj?.properties;
  if (!p) return null;
  const name = (p.name as string | null) ?? (p.id as string) ?? "—";
  const lines: string[] = [name];
  if ("category" in p && "stage_pct" in p) {
    lines.push(`Groundwater: ${String(p.category).replace("_", "-")}`);
    lines.push(p.stage_pct != null ? `Extraction: ${p.stage_pct}%` : "Extraction: unknown");
  } else if ("it_mw" in p) {
    lines.push(`IT load: ${p.it_mw != null ? `${p.it_mw} MW` : "unknown"}`);
    if (p.operator) lines.push(`Operator: ${p.operator}`);
  } else if ("output_mw" in p) {
    if (p.output_mw != null) lines.push(`Output: ${p.output_mw} MW`);
    if (p.source) lines.push(`Source: ${p.source}`);
  } else if ("kv" in p) {
    if (p.kv != null) lines.push(`${p.kv} kV`);
  } else if ("ownership" in p) {
    lines.push(`${p.ownership} / ${p.zoning}`);
    if (p.district) lines.push(`${p.district as string}`);
  }
  if (p.evidence) lines.push(`Evidence: ${p.evidence}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Details panel sub-components
// ---------------------------------------------------------------------------

function NumRow({ label, num }: { label: string; num: Num | null | undefined }) {
  if (!num) return null;
  return (
    <div className="flex items-start justify-between gap-2 py-1 border-b border-black/5 last:border-0">
      <span className="text-xs text-gray-500 flex-shrink-0">{label}</span>
      <span className="text-xs font-medium text-right">
        {num.value != null ? `${num.value} ${num.unit}` : "—"}
        {" "}<EvidenceBadge evidence={num.evidence} />
        {num.scope && <span className="ml-1 text-[9px] text-gray-400">({num.scope})</span>}
      </span>
    </div>
  );
}

function SitePanel({ siteId, name }: { siteId: string; name: string }) {
  const { data, loading, error } = useApi<SiteVerification | Record<string, unknown>>(
    () => api.verify(siteId) as unknown as Promise<SiteVerification>,
    [siteId],
  );
  const v = data as SiteVerification | null;

  return (
    <div>
      <h3 className="font-semibold text-sm mb-0.5">{name}</h3>
      {v && <p className="text-xs text-gray-500 mb-3">{v.district}</p>}

      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <Link to={`/compare?sites=${siteId}`} className="font-semibold text-brand hover:underline">Compare</Link>
        <Link to={`/authority?site=${siteId}`} className="font-semibold text-brand hover:underline">Preview in 3D</Link>
        <Link to="/land-route" className="font-semibold text-brand hover:underline">Land route</Link>
        <Link to="/glossary" className="text-gray-500 hover:underline">Terms</Link>
      </div>

      {loading && <p className="text-xs text-gray-400 mt-2">Loading verification…</p>}
      {error   && <p className="text-xs text-red-500 mt-2">Verification unavailable</p>}

      {v && (
        <div className="space-y-3">
          {/* Land */}
          <section>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">Land</p>
            <div className="rounded-lg bg-gray-50 px-2 py-1 space-y-0.5">
              <NumRow label="Area"     num={v.land.area_acres} />
              <NumRow label="Price"    num={v.land.price_cr} />
              <div className="flex justify-between py-1 border-b border-black/5">
                <span className="text-xs text-gray-500">Zoning</span>
                <span className="text-xs font-medium">{v.land.zoning.replace("_", " ")}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-black/5">
                <span className="text-xs text-gray-500">Ownership</span>
                <span className="text-xs font-medium">{v.land.ownership}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-black/5">
                <span className="text-xs text-gray-500">Listing</span>
                <span className="text-xs font-medium">{v.land.listing}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-xs text-gray-500">Route</span>
                <span className="text-xs font-medium">{v.land.route.replace(/_/g, " ")}</span>
              </div>
              {v.land.land_cover && (
                <p className="border-t border-black/5 py-1 text-[10px] text-gray-500">
                  Land cover nearby (ESA 2021): mostly {v.land.land_cover.dominant.toLowerCase()}
                  {v.land.land_cover.flag ? `. Check: ${v.land.land_cover.flag}` : ""}
                </p>
              )}
            </div>
          </section>

          {/* Water */}
          <section>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">Water</p>
            <div className="rounded-lg bg-gray-50 px-2 py-1 space-y-0.5">
              <div className="flex justify-between py-1 border-b border-black/5">
                <span className="text-xs text-gray-500">Groundwater</span>
                <span className="text-xs font-medium">{v.water.groundwater.replace("_", " ")}</span>
              </div>
              <NumRow label="GW stage"      num={v.water.groundwater_stage_pct} />
              <NumRow label="Nearest reservoir" num={v.water.reservoir_km} />
              {v.water.reservoir_name && (
                <p className="text-[10px] text-gray-400 pb-1">{v.water.reservoir_name}</p>
              )}
              <NumRow label="Nearest STP"   num={v.water.stp_km} />
              {v.water.stp_name && (
                <p className="text-[10px] text-gray-400 pb-1">{v.water.stp_name}</p>
              )}
              <NumRow label="Treated surplus" num={v.water.treated_surplus_mld} />
              <div className="flex justify-between py-1">
                <span className="text-xs text-gray-500">Bulk supply</span>
                <span className="text-xs font-medium">{v.water.bulk_supply.replace("_", " ")}</span>
              </div>
            </div>
          </section>

          {/* Power */}
          <section>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">Power</p>
            <div className="rounded-lg bg-gray-50 px-2 py-1 space-y-0.5">
              <NumRow label="Substation distance" num={v.power.substation_km} />
              <NumRow label="Substation voltage"  num={v.power.substation_kv} />
              {v.power.substation_name && (
                <p className="text-[10px] text-gray-400 pb-1">{v.power.substation_name}</p>
              )}
              <NumRow label="District generation" num={v.power.district_generation_mw} />
              <div className="flex justify-between py-1 border-b border-black/5">
                <span className="text-xs text-gray-500">Connection</span>
                <span className="text-xs font-medium">{v.power.connection.replace("_", " ")}</span>
              </div>
              <NumRow label="Grid factor" num={v.power.grid_factor} />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function DistrictPanel({ regionId, name, row }: { regionId: string; name: string; row: DistrictRow | undefined }) {
  const pct = (v: number | null | undefined) => (v == null ? "Unknown" : `${(v * 100).toFixed(1)}%`);
  const rows: [string, string][] = row ? [
    ["Grid power used", pct(row.grid_mw)],
    ["Freshwater used", pct(row.freshwater_mld)],
    ["Treated water used", pct(row.reclaimed_mld)],
    ["Industrial land used", pct(row.land_ha)],
    ["Groundwater extraction", row.groundwater_stage_pct == null ? "Unknown" : `${row.groundwater_stage_pct}%`],
    ["Water stress (WRI)", row.water_stress_label ?? "Unknown"],
    ["Population", row.population == null ? "Unknown" : Math.round(row.population).toLocaleString()],
    ["Listed data centres", String(row.facilities ?? 0)],
    ["Applications here", String(row.applications ?? 0)],
  ] : [];
  return (
    <div>
      <h3 className="font-semibold text-sm mb-0.5">{name}</h3>
      <p className="text-xs text-gray-500 mb-3">{row?.pilot ? "Pilot district (limits are simulated)" : "District"}</p>
      <div className="rounded-lg bg-gray-50 px-2 py-1">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-2 py-1 border-b border-black/5 last:border-0">
            <span className="text-xs text-gray-500">{label}</span>
            <span className="text-xs font-medium text-right">{value}</span>
          </div>
        ))}
      </div>
      <Link to={`/public?district=${regionId}`} className="mt-3 inline-block text-xs font-semibold text-brand hover:underline">
        See what is coming to this district
      </Link>
    </div>
  );
}

function DatacentrePanel({ name, operator, it_mw, district, evidence }: {
  name: string; operator: string | null; it_mw: number | null; district: string; evidence: string;
}) {
  return (
    <div>
      <h3 className="font-semibold text-sm mb-0.5">{name}</h3>
      <p className="text-xs text-gray-500 mb-3">{district}</p>
      <div className="rounded-lg bg-gray-50 px-2 py-1 space-y-0.5">
        <div className="flex justify-between py-1 border-b border-black/5">
          <span className="text-xs text-gray-500">IT load</span>
          <span className="text-xs font-medium">{it_mw != null ? `${it_mw} MW` : "—"}</span>
        </div>
        {operator && (
          <div className="flex justify-between py-1 border-b border-black/5">
            <span className="text-xs text-gray-500">Operator</span>
            <span className="text-xs font-medium">{operator}</span>
          </div>
        )}
        <div className="flex justify-between py-1">
          <span className="text-xs text-gray-500">Evidence</span>
          <EvidenceBadge evidence={evidence as Evidence} />
        </div>
      </div>
    </div>
  );
}

function GenericPanel({ layerId, properties }: { layerId: string; properties: Record<string, unknown> }) {
  const skip = new Set(["id", "source_id"]);
  const entries = Object.entries(properties).filter(([k, v]) => !skip.has(k) && v != null && v !== "");
  return (
    <div>
      <h3 className="font-semibold text-sm mb-0.5">
        {(properties.name as string | null) ?? (properties.id as string) ?? "Feature"}
      </h3>
      <p className="text-xs text-gray-400 mb-3 capitalize">{layerId.replace(/_/g, " ")}</p>
      <div className="rounded-lg bg-gray-50 px-2 py-1 space-y-0.5">
        {entries.map(([k, v]) => (
          <div key={k} className="flex justify-between py-1 border-b border-black/5 last:border-0">
            <span className="text-xs text-gray-500 capitalize flex-shrink-0">{k.replace(/_/g, " ")}</span>
            <span className="text-xs font-medium text-right break-all ml-2">
              {k === "evidence"
                ? <EvidenceBadge evidence={v as Evidence} />
                : String(v)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Recommendation list
// ---------------------------------------------------------------------------

const GROUP_STATUS: Record<string, Status> = { viable: "ok", to_confirm: "warning", excluded: "breach" };

function RecommendationList({
  top3,
  caption,
  selectedId,
  onSelect,
}: {
  top3: SiteVerification[];
  caption: string;
  selectedId: string | null;
  onSelect: (r: SiteVerification) => void;
}) {
  return (
    <div className="w-56 max-w-full rounded-xl border border-black/10 bg-white/95 shadow-lg backdrop-blur-sm">
      <div className="border-b border-black/5 px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Top recommendations</p>
        <p className="mt-0.5 text-[10px] leading-tight text-gray-400">{caption}</p>
      </div>
      {top3.length === 0 && <p className="px-3 py-2 text-xs text-gray-500">No site meets these requirements.</p>}
      <ul className="p-2 space-y-1">
        {top3.map((r, i) => {
          const isSelected = selectedId === r.site_id;
          return (
            <li key={r.site_id}>
              <button
                onClick={() => onSelect(r)}
                className={[
                  "w-full text-left rounded-lg px-2 py-1.5 transition-colors",
                  isSelected
                    ? "bg-amber-50 ring-1 ring-amber-400"
                    : "hover:bg-gray-50",
                ].join(" ")}
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-gray-400 w-3 flex-shrink-0">{i + 1}</span>
                  <span className="text-xs font-medium truncate flex-1">{r.name}</span>
                  <StatusBadge status={GROUP_STATUS[r.group] ?? "unknown"} />
                </div>
                <p className="text-[10px] text-gray-400 ml-4.5 mt-0.5">
                  {r.district} · impact score {r.score == null ? "unknown" : Math.round(r.score)}
                </p>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Details drawer
// ---------------------------------------------------------------------------

function DetailsDrawer({
  selection,
  onClose,
  compact,
  districtRows,
}: {
  selection: Selection | null;
  onClose: () => void;
  compact: boolean;
  districtRows: Record<string, DistrictRow>;
}) {
  return (
    <div
      className={[
        "absolute z-30 bg-white shadow-xl overflow-y-auto transition-transform duration-300 ease-out",
        compact
          ? `inset-x-0 bottom-0 h-3/5 border-t border-black/10 ${selection ? "translate-y-0" : "translate-y-full"}`
          : `top-0 right-0 h-full w-72 border-l border-black/10 ${selection ? "translate-x-0" : "translate-x-full"}`,
      ].join(" ")}
    >
      {selection && (
        <div className="p-4">
          <div className="flex items-start justify-between mb-4">
            <span className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold">
              {selection.kind === "site"       ? "Candidate site"
               : selection.kind === "district" ? "District"
               : selection.kind === "datacentre" ? "Data centre"
               : "Feature"}
            </span>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 text-lg leading-none -mt-0.5"
              aria-label="Close panel"
            >
              ×
            </button>
          </div>

          {selection.kind === "site" && (
            <SitePanel siteId={selection.siteId} name={selection.name} />
          )}
          {selection.kind === "district" && (
            <DistrictPanel regionId={selection.regionId} name={selection.name} row={districtRows[selection.regionId]} />
          )}
          {selection.kind === "datacentre" && (
            <DatacentrePanel
              name={selection.name}
              operator={selection.operator}
              it_mw={selection.it_mw}
              district={selection.district}
              evidence={selection.evidence}
            />
          )}
          {selection.kind === "generic" && (
            <GenericPanel layerId={selection.layerId} properties={selection.properties} />
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Layer control panel
// ---------------------------------------------------------------------------

function LayerPanel({
  visible,
  onToggle,
}: {
  visible: Record<LayerId, boolean>;
  onToggle: (id: LayerId) => void;
}) {
  return (
    <div className="w-52 max-w-full rounded-xl border border-black/10 bg-white/95 shadow-lg backdrop-blur-sm">
      <div className="border-b border-black/5 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
        Layers
      </div>
      <ul className="p-2 space-y-0.5">
        {(Object.entries(LAYER_META) as [LayerId, LayerMeta][]).map(([id, meta]) => (
          <li key={id}>
            <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-gray-50">
              <input
                type="checkbox"
                checked={visible[id]}
                onChange={() => onToggle(id)}
                className="h-3.5 w-3.5 rounded accent-teal-600"
              />
              <span className={`h-2.5 w-2.5 rounded-full flex-shrink-0 ${meta.colour}`} />
              <span className="text-xs text-gray-700 leading-snug">{meta.label}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Legend panel
// ---------------------------------------------------------------------------

function LegendRows({ title, rows, shape = "rounded-sm" }: { title: string; rows: { swatch: string; label: string }[]; shape?: string }) {
  return (
    <div>
      <p className="font-semibold text-gray-600 mb-1">{title}</p>
      {rows.map(({ swatch, label }) => (
        <div key={label} className="flex items-center gap-1.5 mt-0.5">
          <span className={`h-3 w-3 flex-shrink-0 ${shape} ${swatch}`} />
          <span className="text-gray-600">{label}</span>
        </div>
      ))}
    </div>
  );
}

/** Shows keys only for the layers that are switched on. */
function LegendPanel({ visible }: { visible: Record<LayerId, boolean> }) {
  return (
    <div className="w-48 max-w-full rounded-xl border border-black/10 bg-white/95 shadow-lg backdrop-blur-sm text-xs p-3 space-y-3">
      {visible.districts && !visible.groundwater && (
        <LegendRows title="District pressure" rows={[
          { swatch: "bg-red-500", label: "Breach  ≥ 100%" },
          { swatch: "bg-amber-500", label: "Warning ≥ 80%" },
          { swatch: "bg-green-500", label: "OK  < 80%" },
          { swatch: "bg-gray-400", label: "Unknown" },
        ]} />
      )}
      {visible.groundwater && <LegendRows title="Groundwater (CGWB)" rows={Object.values(GROUNDWATER_STYLE)} />}
      {visible.land_categories && <LegendRows title="Zoning (outer ring)" rows={Object.values(ZONING_STYLE)} shape="rounded-full" />}
      {visible.sites && (
        <LegendRows title="Candidate sites" shape="rounded-full" rows={[
          { swatch: "bg-emerald-400", label: "Recommended (1-3)" },
          { swatch: "bg-teal-600", label: "Government land" },
          { swatch: "bg-violet-400", label: "Private land" },
          { swatch: "bg-teal-300", label: "Ownership unknown" },
        ]} />
      )}
      {visible.power_lines && (
        <LegendRows title="Transmission (kV)" rows={[
          { swatch: "bg-orange-500", label: "≥ 400 kV" },
          { swatch: "bg-yellow-400", label: "220 kV" },
          { swatch: "bg-yellow-200", label: "< 220 kV" },
        ]} />
      )}
      {visible.power_plants && (
        <LegendRows title="Power plants" shape="rounded-full" rows={[
          { swatch: "bg-amber-800", label: "Coal" },
          { swatch: "bg-sky-500", label: "Hydro" },
          { swatch: "bg-yellow-300", label: "Solar" },
        ]} />
      )}
      <p className="text-[9px] text-gray-400 leading-tight pt-1 border-t border-black/5">
        OSM © OpenStreetMap contributors (ODbL 1.0).
        Boundaries © geoBoundaries gbOpen IND ADM2 (ODbL 1.0).
        Pressures: simulated pilot limits. Zoning is shown for listed sites only.
      </p>
    </div>
  );
}

function EvidenceBanner({ evidence }: { evidence: string }) {
  return (
    <div className="rounded-lg border border-black/10 bg-white/90 px-2.5 py-1.5 text-[10px] text-gray-500 shadow backdrop-blur-sm">
      Analyst data: <span className="font-medium uppercase">{evidence}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function MapExplore() {
  // --- view state (controlled so we can fly-to) ---
  const [viewState, setViewState] = useState<MapViewState>(INITIAL_VIEW);
  const flyTo = useCallback((lon: number, lat: number, zoom = 11) => {
    setViewState((v) => ({
      ...v,
      longitude: lon,
      latitude: lat,
      zoom,
      pitch: 45,
      bearing: -10,
      transitionDuration: 1200,
    }));
  }, []);

  // --- layer visibility ---
  const [visible, setVisible] = useState<Record<LayerId, boolean>>(
    () => Object.fromEntries(
      (Object.entries(LAYER_META) as [LayerId, LayerMeta][]).map(([id, m]) => [id, m.defaultOn]),
    ) as Record<LayerId, boolean>,
  );
  const toggle = useCallback((id: LayerId) => {
    setVisible((p) => {
      const next = { ...p, [id]: !p[id] };
      // pressure and groundwater both colour the districts, so only one shows at a time
      if (id === "groundwater" && next.groundwater) next.districts = false;
      if (id === "districts" && next.districts) next.groundwater = false;
      return next;
    });
  }, []);

  // --- layout: panels beside the map when there is room, otherwise one at a time ---
  const [mapRef, mapWidth] = useElementWidth();
  const compact = mapWidth !== null && mapWidth < 760;
  const [openPanel, setOpenPanel] = useState<"sites" | "layers" | "legend" | null>(null);
  // a narrow map starts further out, so the whole state is visible
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || mapWidth === null) return;
    fitted.current = true;
    if (mapWidth < 500) setViewState((v) => ({ ...v, longitude: 79.2, zoom: 5.9 }));
  }, [mapWidth]);

  // --- selection ---
  const [selection, setSelection] = useState<Selection | null>(null);
  const closePanel = useCallback(() => setSelection(null), []);

  // --- always-on data ---
  const districts = useApi(() => api.layer("districts"));
  const summary   = useApi(() => api.analystSummary());
  const [saved] = useState(loadRequirements);
  const recs      = useApi<SiteVerification[]>(
    () => api.recommend(saved ?? EXAMPLE_REQUIREMENTS),
    [],
  );
  // excluded sites are never "recommended"
  const top3 = useMemo(
    () => (recs.data ?? []).filter((r) => r.group !== "excluded").slice(0, 3),
    [recs.data],
  );
  const top3Ids = useMemo(() => new Set(top3.map((r) => r.site_id)), [top3]);
  const flat = (viewState.zoom ?? 0) >= FLAT_ABOVE_ZOOM;
  const selectedSiteId = selection?.kind === "site" ? selection.siteId : null;

  // --- demand-loaded layers ---
  const [everOn, setEverOn] = useState<Partial<Record<LayerId, true>>>({ sites: true, datacentres: true });
  const markOn = useCallback((id: LayerId) => {
    setEverOn((p) => (p[id] ? p : { ...p, [id]: true }));
  }, []);
  if (visible.sites            && !everOn.sites)            markOn("sites");
  if (visible.datacentres      && !everOn.datacentres)      markOn("datacentres");
  if (visible.reservoirs       && !everOn.reservoirs)       markOn("reservoirs");
  if (visible.stp              && !everOn.stp)              markOn("stp");
  if (visible.substations      && !everOn.substations)      markOn("substations");
  if (visible.power_lines      && !everOn.power_lines)      markOn("power_lines");
  if (visible.power_plants     && !everOn.power_plants)     markOn("power_plants");
  if (visible.industrial_areas && !everOn.industrial_areas) markOn("industrial_areas");
  if (visible.groundwater      && !everOn.groundwater)      markOn("groundwater");

  const sitesData       = useApi(() => api.layer("sites"),            [!!everOn.sites]);
  const dcData          = useApi(() => api.layer("datacentres"),      [!!everOn.datacentres]);
  const reservoirsData  = useApi(() => api.layer("reservoirs"),       [!!everOn.reservoirs]);
  const stpData         = useApi(() => api.layer("stp"),              [!!everOn.stp]);
  const substationsData = useApi(() => api.layer("substations"),      [!!everOn.substations]);
  const powerLinesData  = useApi(() => api.layer("power_lines"),      [!!everOn.power_lines]);
  const powerPlantsData = useApi(() => api.layer("power_plants"),     [!!everOn.power_plants]);
  const industrialData  = useApi(() => api.layer("industrial_areas"), [!!everOn.industrial_areas]);
  const groundwaterData = useApi(() => api.layer("groundwater"),      [!!everOn.groundwater]);

  // --- pressure / status maps ---
  const { pressureMap, statusMap, analystEvidence } = useMemo(() => {
    const rows = (summary.data?.regions as AnalystRow[]) ?? [];
    const pressureMap: Record<string, number> = {};
    const statusMap: Record<string, Status>   = {};
    for (const r of rows) {
      pressureMap[r.region_id] = worstPressure(r);
      statusMap[r.region_id]   = deriveStatus(r);
    }
    return { pressureMap, statusMap, analystEvidence: (summary.data?.evidence as string) ?? "unknown" };
  }, [summary.data]);

  // --- click handler ---
  const handleClick = useCallback(
    ({ object, layer, coordinate }: { object?: PickedObject; layer?: { id: string } | null; coordinate?: number[] | null }) => {
      if (!object || !layer || !coordinate) return;
      const p = object.properties ?? {};
      const lon = coordinate[0];
      const lat = coordinate[1];

      if (layer.id === "sites") {
        setSelection({ kind: "site", siteId: p.id as string, name: (p.name as string) || "Site", lon, lat });
        flyTo(lon, lat, 12);
      } else if (layer.id === "datacentres") {
        setSelection({
          kind: "datacentre",
          id: p.id as string,
          name: (p.name as string) || "Data centre",
          operator: (p.operator as string | null) ?? null,
          it_mw: (p.it_mw as number | null) ?? null,
          district: (p.district as string) || "",
          evidence: (p.evidence as string) || "unknown",
          lon, lat,
        });
        flyTo(lon, lat, 12);
      } else if (layer.id === "districts" || layer.id === "groundwater") {
        const rid = p.region_id as string;
        setSelection({ kind: "district", regionId: rid, name: (p.name as string) || rid, lon, lat });
        flyTo(lon, lat, 9);
      } else {
        setSelection({ kind: "generic", layerId: layer.id, properties: p, lon, lat });
        flyTo(lon, lat, 12);
      }
    },
    [flyTo],
  );

  // --- build layers ---
  const layers = useMemo(() => {
    type F<P extends Record<string, unknown>>  = PointFeature<P>;
    type LF<P extends Record<string, unknown>> = LineFeature<P>;
    const all = [];

    // Districts
    if (districts.data && visible.districts) {
      all.push(new GeoJsonLayer({
        id: "districts",
        data: districts.data as never,
        extruded: !flat,
        pickable: true,
        getElevation: (f: { properties: { region_id: string } }) =>
          (pressureMap[f.properties.region_id] ?? 0) * 15000,
        getFillColor: (f: { properties: { region_id: string } }) => {
          const [r, g, b, a] = statusColour(statusMap[f.properties.region_id] ?? "unknown");
          return [r, g, b, flat ? 35 : a] as Rgba;
        },
        getLineColor: flat ? [19, 105, 106, 160] : [255, 255, 255, 60],
        lineWidthMinPixels: 1,
        updateTriggers: { getElevation: pressureMap, getFillColor: [statusMap, flat] },
        transitions: { getElevation: { duration: 900, enter: () => [0] }, getFillColor: { duration: 600 } },
      }));
    }

    // Groundwater category by district (CGWB)
    if (groundwaterData.data && visible.groundwater) {
      all.push(new GeoJsonLayer({
        id: "groundwater",
        data: groundwaterData.data as never,
        pickable: true,
        getFillColor: (f: { properties: { category: string } }) => {
          const [r, g, b, a] = (GROUNDWATER_STYLE[f.properties.category] ?? GROUNDWATER_STYLE.unknown).colour;
          return [r, g, b, flat ? 45 : a] as Rgba;
        },
        getLineColor: [255, 255, 255, 200],
        lineWidthMinPixels: 1,
        updateTriggers: { getFillColor: flat },
      }));
    }

    // Land zoning category of each listed site, drawn as a ring around it
    if (sitesData.data && visible.land_categories) {
      all.push(new ScatterplotLayer<F<SiteProps>>({
        id: "land_categories",
        data: sitesData.data.features as unknown as F<SiteProps>[],
        getPosition: (f) => f.geometry.coordinates,
        getRadius: 1700,
        radiusMinPixels: 9,
        filled: false,
        stroked: true,
        getLineColor: (f) => (ZONING_STYLE[f.properties.zoning] ?? ZONING_STYLE.unknown).colour,
        lineWidthUnits: "pixels" as const,
        getLineWidth: 4,
      }));
    }

    // Industrial areas
    if (industrialData.data && visible.industrial_areas) {
      all.push(new ScatterplotLayer<F<IndustryProps>>({
        id: "industrial_areas",
        data: industrialData.data.features as unknown as F<IndustryProps>[],
        getPosition: (f) => f.geometry.coordinates,
        getRadius: 600,
        getFillColor: [140, 120, 100, 160],
        getLineColor: [100, 80, 60, 180],
        lineWidthMinPixels: 1, stroked: true, pickable: true,
      }));
    }

    // Reservoirs
    if (reservoirsData.data && visible.reservoirs) {
      all.push(new ScatterplotLayer<F<WaterProps>>({
        id: "reservoirs",
        data: reservoirsData.data.features as unknown as F<WaterProps>[],
        getPosition: (f) => f.geometry.coordinates,
        getRadius: 700,
        getFillColor: [56, 189, 248, 200],
        getLineColor: [14, 165, 233, 240],
        lineWidthMinPixels: 1, stroked: true, pickable: true,
      }));
    }

    // STPs
    if (stpData.data && visible.stp) {
      all.push(new ScatterplotLayer<F<WaterProps>>({
        id: "stp",
        data: stpData.data.features as unknown as F<WaterProps>[],
        getPosition: (f) => f.geometry.coordinates,
        getRadius: 550,
        getFillColor: [6, 182, 212, 200],
        getLineColor: [8, 145, 178, 240],
        lineWidthMinPixels: 1, stroked: true, pickable: true,
      }));
    }

    // Transmission lines
    if (powerLinesData.data && visible.power_lines) {
      all.push(new PathLayer<LF<LineProps>>({
        id: "power_lines",
        data: powerLinesData.data.features as unknown as LF<LineProps>[],
        getPath: (f) => f.geometry.coordinates,
        getColor: (f) => lineColourByKv(f.properties.kv),
        getWidth: (f) => { const kv = f.properties.kv; return !kv ? 1 : kv >= 400 ? 3 : kv >= 220 ? 2 : 1; },
        widthUnits: "pixels",
        pickable: true,
      }));
    }

    // Substations
    if (substationsData.data && visible.substations) {
      all.push(new ScatterplotLayer<F<SubProps>>({
        id: "substations",
        data: substationsData.data.features as unknown as F<SubProps>[],
        getPosition: (f) => f.geometry.coordinates,
        getRadius: 650,
        getFillColor: [250, 204, 21, 220],
        getLineColor: [180, 130, 0, 240],
        lineWidthMinPixels: 1, stroked: true, pickable: true,
      }));
    }

    // Power plants
    if (powerPlantsData.data && visible.power_plants) {
      all.push(new ScatterplotLayer<F<PlantProps>>({
        id: "power_plants",
        data: powerPlantsData.data.features as unknown as F<PlantProps>[],
        getPosition: (f) => f.geometry.coordinates,
        getRadius: (f) => { const mw = f.properties.output_mw; return mw ? Math.min(300 + mw * 0.6, 5000) : 700; },
        getFillColor: (f) => plantColour(f.properties.source),
        getLineColor: [60, 60, 60, 160],
        lineWidthMinPixels: 1, stroked: true, pickable: true, radiusUnits: "meters",
      }));
    }

    // Candidate sites — colour: selected=gold, top3=cyan ring, govt=teal, private=violet
    if (sitesData.data && visible.sites) {
      all.push(new ScatterplotLayer<F<SiteProps>>({
        id: "sites",
        data: sitesData.data.features as unknown as F<SiteProps>[],
        getPosition: (f) => f.geometry.coordinates,
        getRadius: (f) => {
          const id = f.properties.id;
          return id === selectedSiteId ? 1200 : top3Ids.has(id) ? 1050 : 900;
        },
        getFillColor: (f) => {
          const id = f.properties.id;
          if (id === selectedSiteId)   return [251, 191, 36, 255];  // gold — selected
          if (top3Ids.has(id))         return [52,  211, 153, 230];  // emerald — recommended
          return f.properties.ownership === "government"
            ? [19, 150, 150, 230]
            : f.properties.ownership === "private"
              ? [139, 92, 246, 220]
              : [100, 180, 180, 180];
        },
        getLineColor: (f) => {
          const id = f.properties.id;
          return id === selectedSiteId ? [251, 191, 36, 255]
            : top3Ids.has(id)         ? [16,  185, 129, 255]
            : [255, 255, 255, 180];
        },
        lineWidthMinPixels: 1,
        getLineWidth: (f) => {
          const id = f.properties.id;
          return id === selectedSiteId || top3Ids.has(id) ? 2.5 : 1;
        },
        lineWidthUnits: "pixels" as const,
        stroked: true,
        pickable: true,
        radiusMinPixels: 5,
        updateTriggers: { getFillColor: [selectedSiteId, top3Ids], getRadius: [selectedSiteId, top3Ids], getLineColor: [selectedSiteId, top3Ids], getLineWidth: [selectedSiteId, top3Ids] },
      }));
    }

    // Data centres
    if (dcData.data && visible.datacentres) {
      all.push(new ScatterplotLayer<F<DcProps>>({
        id: "datacentres",
        data: dcData.data.features as unknown as F<DcProps>[],
        getPosition: (f) => f.geometry.coordinates,
        getRadius: (f) => { const mw = f.properties.it_mw; return mw != null ? Math.max(800, Math.min(mw * 60, 6000)) : 1000; },
        getFillColor: [139, 92, 246, 230],
        getLineColor: [255, 255, 255, 200],
        lineWidthMinPixels: 1.5, stroked: true, pickable: true, radiusUnits: "meters",
      }));
    }

    // Rank numbers 1-3 above the recommended sites (drawn last so they stay on top)
    if (visible.sites && top3.length) {
      all.push(new TextLayer<{ rank: string; position: Coord2 }>({
        id: "site_ranks",
        data: top3.map((r, i) => ({ rank: String(i + 1), position: [r.lon, r.lat] as Coord2 })),
        getPosition: (d) => d.position,
        getText: (d) => d.rank,
        getSize: 14,
        fontWeight: 700,
        getColor: [255, 255, 255, 255],
        background: true,
        getBackgroundColor: [19, 105, 106, 245],
        backgroundPadding: [6, 3],
        getPixelOffset: [0, -18],
        parameters: { depthCompare: "always" },
      }));
    }

    return all;
  }, [
    districts.data, sitesData.data, dcData.data, reservoirsData.data,
    stpData.data, substationsData.data, powerLinesData.data, powerPlantsData.data, industrialData.data,
    groundwaterData.data, visible, pressureMap, statusMap, selectedSiteId, top3, top3Ids, flat,
  ]);

  // --- tooltip ---
  const getTooltip = useCallback(({ object }: { object?: PickedObject }) => {
    if (!object) return null;
    const text = tooltipFor(object);
    if (!text) return null;
    return { text, style: { fontSize: "12px", maxWidth: "220px", whiteSpace: "pre-line" } };
  }, []);

  const loading = districts.loading || summary.loading;
  const error   = districts.error   || summary.error;

  // --- recommendation select handler ---
  const handleRecSelect = useCallback((r: SiteVerification) => {
    setSelection({ kind: "site", siteId: r.site_id, name: r.name, lon: r.lon, lat: r.lat });
    flyTo(r.lon, r.lat, 12);
  }, [flyTo]);

  // --- /map?site=ID opens that site ---
  const [params] = useSearchParams();
  const wantedSite = params.get("site");
  const focused = useRef<string | null>(null);
  useEffect(() => {
    if (!wantedSite || focused.current === wantedSite) return;
    const feature = sitesData.data?.features.find((f) => f.properties.id === wantedSite);
    if (!feature) return;
    focused.current = wantedSite;
    const [lon, lat] = feature.geometry.coordinates as Coord2;
    setSelection({ kind: "site", siteId: wantedSite, name: String(feature.properties.name ?? "Site"), lon, lat });
    flyTo(lon, lat, 12);
  }, [wantedSite, sitesData.data, flyTo]);

  const panelOpen = selection !== null;
  const districtRows = useMemo(
    () => Object.fromEntries(((summary.data?.regions as DistrictRow[]) ?? []).map((r) => [r.region_id, r])),
    [summary.data],
  );
  const recList = recs.data && (
    <RecommendationList
      top3={top3}
      caption={saved ? `For ${describeRequirements(saved)}` : "Example: run the company wizard for your own"}
      selectedId={selectedSiteId}
      onSelect={(r) => { setOpenPanel(null); handleRecSelect(r); }}
    />
  );

  return (
    <div>
      <PageHeader title="3D regional map">
        <p className="text-sm text-muted">
          Click a district or site for details. Column height shows resource pressure and flattens when you zoom in.
        </p>
      </PageHeader>

      {error && (
        <p className="mb-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600">
          Map data unavailable: {error}
        </p>
      )}

      {compact && (
        <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Map panels">
          {([["sites", "Top sites"], ["layers", "Layers"], ["legend", "Legend"]] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={openPanel === id}
              onClick={() => { setSelection(null); setOpenPanel((current) => (current === id ? null : id)); }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${openPanel === id ? "border-brand bg-brand text-white" : "border-black/15 bg-white text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div ref={mapRef} className="relative h-[76vh] min-h-[420px] overflow-hidden rounded-xl shadow-md">
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60">
            <span className="text-sm text-gray-500">Loading map…</span>
          </div>
        )}

        {compact ? (
          openPanel && !panelOpen && (
            <div className="absolute left-2 right-2 top-2 z-10 flex max-h-[calc(100%-3rem)] justify-center overflow-y-auto">
              <div className="h-fit max-w-full">
                {openPanel === "sites" && recList}
                {openPanel === "layers" && <LayerPanel visible={visible} onToggle={toggle} />}
                {openPanel === "legend" && <LegendPanel visible={visible} />}
              </div>
            </div>
          )
        ) : (
          <>
            {/* left column: list on top, legend below; they share the height and never overlap */}
            <div className="pointer-events-none absolute bottom-6 left-3 top-3 z-10 flex w-56 flex-col justify-between gap-3">
              <div className="pointer-events-auto shrink-0">{recList}</div>
              <div className="pointer-events-auto min-h-0 overflow-y-auto">
                <LegendPanel visible={visible} />
              </div>
            </div>
            {/* right column: moves aside when the details panel opens */}
            <div className={`pointer-events-none absolute bottom-10 top-3 z-10 flex flex-col items-end justify-between gap-3 transition-all duration-300 ${panelOpen ? "right-[19rem]" : "right-3"}`}>
              <div className="pointer-events-auto min-h-0 overflow-y-auto">
                <LayerPanel visible={visible} onToggle={toggle} />
              </div>
              {!loading && <div className="pointer-events-auto shrink-0"><EvidenceBanner evidence={analystEvidence} /></div>}
            </div>
          </>
        )}

        {/* Details drawer */}
        <DetailsDrawer selection={selection} onClose={closePanel} compact={compact} districtRows={districtRows} />

        <DeckGL
          viewState={viewState}
          onViewStateChange={({ viewState: vs }) => setViewState(vs as MapViewState)}
          controller
          layers={layers}
          onClick={handleClick}
          getTooltip={getTooltip}
        >
          <Map mapStyle={BASEMAP} />
        </DeckGL>
      </div>
    </div>
  );
}
