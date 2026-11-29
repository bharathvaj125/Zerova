// The side column of the explore map: lists, keys and details. Nothing here sits on top of the map.
import { Link } from "react-router-dom";
import { EvidenceBadge, VerdictBadge } from "../../ui";
import type { Nearby, Num, SiteVerification } from "../../../types";
import { CONNECTION_STYLE, GROUP_STYLE } from "./config";
import { OwnershipTag } from "../../OwnershipTag";
import { DISTRICT_FACTS } from "../../../lib/districtMeasures";

export interface DistrictRow {
  region_id: string;
  district: string | null;
  name: string;
  pilot: boolean;
  grid_mw: number | null;
  freshwater_mld: number | null;
  reclaimed_mld: number | null;
  land_ha: number | null;
  groundwater_stage_pct: number | null;
  water_stress_label: string | null;
  water_stress_score?: number | null;
  population: number | null;
  facilities: number | null;
  applications: number | null;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-wider text-gray-500">{children}</h3>;
}

/** A line of the map key. With onToggle it also switches that layer on and off. */
export function KeyRow({ swatch, label, shape = "rounded-full", checked, onToggle }: {
  swatch: string; label: string; shape?: string; checked?: boolean; onToggle?: () => void;
}) {
  const mark = <span aria-hidden="true" className={`h-3 w-3 shrink-0 ${shape} ${swatch}`} />;
  if (!onToggle) {
    return <li className="flex items-center gap-2 py-0.5 text-xs text-gray-700">{mark}{label}</li>;
  }
  return (
    <li>
      <label className="flex cursor-pointer items-center gap-2 rounded-md py-1 text-xs text-gray-700 hover:bg-gray-50">
        <input type="checkbox" checked={checked} onChange={onToggle} className="h-3.5 w-3.5 rounded accent-teal-600" />
        {mark}
        {label}
      </label>
    </li>
  );
}

export function SiteList({ sites, topIds, onSelect }: {
  sites: SiteVerification[]; topIds: string[]; onSelect: (site: SiteVerification) => void;
}) {
  return (
    <ul className="space-y-1">
      {sites.map((site) => {
        const rank = topIds.indexOf(site.site_id);
        return (
          <li key={site.site_id}>
            <button type="button" onClick={() => onSelect(site)} className="flex w-full items-start gap-2.5 rounded-lg border border-black/5 px-2.5 py-2 text-left transition-colors hover:border-teal-300 hover:bg-teal-50">
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${GROUP_STYLE[site.group].swatch}`}>
                {rank >= 0 ? rank + 1 : ""}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-ink">{site.name}</span>
                <span className="my-0.5 block"><OwnershipTag ownership={site.land.ownership} evidence={site.site_id.startsWith("demo-") ? "simulated" : "reported"} /></span>
                <span className="block text-[11px] text-gray-500">
                  {site.district}
                  {site.in_region === false && site.distance_km != null ? ` · ${Math.round(site.distance_km)} km away` : ""}
                  {" · "}
                  {site.group === "excluded" ? "not suitable" : site.score === null ? "impact not scored" : `impact ${Math.round(site.score)}`}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === "unknown" || value === "Unknown") return null; // nothing published: leave it out
  return (
    <div className="flex items-start justify-between gap-2 border-b border-black/5 py-1 last:border-0">
      <span className="shrink-0 text-xs text-gray-500">{label}</span>
      <span className="text-right text-xs font-medium text-ink">{value}</span>
    </div>
  );
}

const numberValue = (n: Num) => (n.value === null ? null : (
  <>
    {n.value.toLocaleString()} {n.unit}{" "}
    <EvidenceBadge evidence={n.evidence} />
  </>
));
const words = (value: string) => value.replaceAll("_", " ");

export function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" onClick={onBack} className="mb-2 text-xs font-semibold text-teal-700 hover:underline">
      ← Back to the list
    </button>
  );
}

export function SiteDetails({ site, nearby, loadingNearby }: { site: SiteVerification; nearby: Nearby | null; loadingNearby: boolean }) {
  return (
    <div>
      <h2 className="text-base font-semibold text-ink">{site.name}</h2>
      <p className="text-xs text-gray-500">{site.district}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <span className={`h-3 w-3 rounded-full ${GROUP_STYLE[site.group].swatch}`} />
          {GROUP_STYLE[site.group].label}
        </span>
        {(site.group !== "excluded" || site.verdict === "reject") && <VerdictBadge verdict={site.verdict} />}
      </div>
      <p className="mt-1.5 text-xs text-gray-600">
        {site.score === null ? "Impact not scored" : `Impact score ${Math.round(site.score)} / 100`}
        {site.rank_score !== null ? ` · site fit ${Math.round(site.rank_score)} / 100` : ""}
      </p>
      {site.changes && site.changes.length > 0 && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
          Change needed: {site.changes.join("; ")}
        </p>
      )}

      <div className="mt-3 grid grid-cols-1 gap-1.5">
        <Link to={`/authority?site=${site.site_id}`} className="rounded-lg bg-teal-600 px-3 py-2 text-center text-xs font-semibold text-white hover:bg-teal-700">
          See the building here in 3D
        </Link>
        <div className="flex gap-1.5">
          <Link to={`/compare?sites=${site.site_id}`} className="flex-1 rounded-lg border border-black/10 px-2 py-1.5 text-center text-xs font-semibold text-ink hover:bg-gray-50">Compare</Link>
          <Link to={`/land-route${site.land.ownership === "unknown" ? "" : `?route=${site.land.ownership}`}`} className="flex-1 rounded-lg border border-black/10 px-2 py-1.5 text-center text-xs font-semibold text-ink hover:bg-gray-50">Land route</Link>
        </div>
      </div>

      <SectionTitle>Nearest connections</SectionTitle>
      {loadingNearby && <p className="text-xs text-gray-500">Finding the nearest connections…</p>}
      {nearby && (
        <>
          <ul className="space-y-1">
            {nearby.features.map((f) => (
              <li key={f.kind} className="flex items-start gap-2 text-xs">
                <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${CONNECTION_STYLE[f.kind].swatch}`} />
                <span className="min-w-0 flex-1 text-ink">
                  {CONNECTION_STYLE[f.kind].label}
                  <span className="block text-[11px] text-gray-500">
                    {[f.name, f.kv ? `${f.kv} kV` : null, f.output_mw ? `${f.output_mw} MW` : null].filter(Boolean).join(" · ") || "Name not mapped"}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-ink">{f.km} km</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[11px] leading-4 text-gray-500">Straight-line distances to OpenStreetMap features; the power plant line shows in the Power view. Nearby does not mean connected or allocated.</p>
          {nearby.card_uses_simulated && (
            <p className="mt-1 rounded bg-amber-50 px-2 py-1 text-[11px] leading-4 text-amber-900">
              This demo site's checks below use simulated distances, so they differ from these mapped ones.
            </p>
          )}
        </>
      )}

      <SectionTitle>Land</SectionTitle>
      <div className="rounded-lg bg-gray-50 px-2 py-1">
        <Row label="Zoning" value={words(site.land.zoning)} />
        <Row label="Ownership" value={words(site.land.ownership)} />
        <Row label="Listing" value={words(site.land.listing)} />
        <Row label="Route" value={words(site.land.route)} />
        <Row label="Area" value={numberValue(site.land.area_acres)} />
        <Row label="Price" value={numberValue(site.land.price_cr)} />
      </div>
      {site.land.land_cover && (
        <p className="mt-1 text-[11px] leading-4 text-gray-500">
          Satellite land cover (ESA 2021): mostly {site.land.land_cover.dominant.toLowerCase()}
          {site.land.land_cover.flag ? `. Check: ${site.land.land_cover.flag}` : ""}
        </p>
      )}
      {site.land.nature && (
        <>
          <SectionTitle>Nature warnings</SectionTitle>
          {site.land.nature.flags.length > 0 ? (
            <ul className="space-y-1">
              {site.land.nature.flags.map((flag) => <li key={flag} className="rounded bg-amber-50 px-2 py-1 text-[11px] leading-4 text-amber-900">{flag}</li>)}
            </ul>
          ) : (
            <p className="text-[11px] leading-4 text-gray-600">Nothing mapped within our warning distances.</p>
          )}
          <p className="mt-1 text-[11px] leading-4 text-gray-500">From OpenStreetMap, which can miss features. No warning does not mean the site is clear, and the distances are not legal buffers.</p>
        </>
      )}
      <SectionTitle>Water</SectionTitle>
      <div className="rounded-lg bg-gray-50 px-2 py-1">
        <Row label="Groundwater" value={words(site.water.groundwater)} />
        <Row label="Extraction" value={numberValue(site.water.groundwater_stage_pct)} />
        <Row label="Reservoir" value={numberValue(site.water.reservoir_km)} />
        <Row label="Sewage plant" value={numberValue(site.water.stp_km)} />
        <Row label="Treated surplus" value={numberValue(site.water.treated_surplus_mld)} />
        <Row label="Bulk supply" value={words(site.water.bulk_supply)} />
      </div>
      <SectionTitle>Power</SectionTitle>
      <div className="rounded-lg bg-gray-50 px-2 py-1">
        <Row label="Connection" value={words(site.power.connection)} />
        <Row label="Substation" value={numberValue(site.power.substation_km)} />
        <Row label="Voltage" value={numberValue(site.power.substation_kv)} />
        <Row label="District generation" value={numberValue(site.power.district_generation_mw)} />
      </div>
      <p className="mt-2 text-[11px] leading-4 text-gray-500">Items nobody has published are left out. Confirm them with the land provider or utility.</p>
      <SectionTitle>Why this result</SectionTitle>
      <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-gray-700">
        {site.reasons.filter(Boolean).map((reason) => <li key={reason}>{reason}</li>)}
      </ul>
    </div>
  );
}

export function DistrictDetails({ row, canOpenDistrict }: { row: DistrictRow; canOpenDistrict: boolean }) {
  const used = (v: number | null) => (v === null ? null : `${(v * 100).toFixed(1)}% of limit`);
  const facts = DISTRICT_FACTS[row.region_id];
  const rows: [string, string | number | null | undefined][] = [
    ["Groundwater extraction", row.groundwater_stage_pct === null ? null : `${row.groundwater_stage_pct}%`],
    ["Water stress (WRI)", row.water_stress_label],
    ["Population", row.population === null ? null : Math.round(row.population).toLocaleString()],
    ["Area", facts ? `${Math.round(facts.area_km2).toLocaleString()} km²` : null],
    ["Substations mapped", facts?.substations],
    ["Highest voltage mapped", facts?.max_kv ? `${facts.max_kv} kV` : null],
    ["Power plants mapped", facts?.power_plants],
    ["Reservoirs and lakes mapped", facts?.reservoirs],
    ["Sewage plants mapped", facts?.stp],
    ["Listed data centres", row.facilities ?? 0],
    ["Groundwater left for new use (CGWB)", facts?.groundwater_available_mld != null ? `${facts.groundwater_available_mld.toLocaleString()} MLD` : null],
    ["Vacant TGIIC plots", facts?.vacant_plot_ha != null ? `${facts.vacant_plot_ha.toLocaleString()} ha` : null],
    ...(facts?.estimated
      ? ([
          ["Spare grid power (our estimate)", facts.spare_grid_mw != null ? `${facts.spare_grid_mw.toLocaleString()} MW` : null],
          ["Spare freshwater (our estimate)", facts.spare_freshwater_mld != null ? `${facts.spare_freshwater_mld} MLD` : null],
          ["Spare treated water (our estimate)", facts.spare_reclaimed_mld != null ? `${facts.spare_reclaimed_mld} MLD` : null],
        ] as [string, string | null][])
      : ([
          ["Grid limit used (simulated)", used(row.grid_mw)],
          ["Freshwater limit used (simulated)", used(row.freshwater_mld)],
          ["Treated water limit used (simulated)", used(row.reclaimed_mld)],
          ["Land limit used (simulated)", used(row.land_ha)],
        ] as [string, string | null][])),
  ];
  return (
    <div>
      <h2 className="text-base font-semibold text-ink">{row.district ?? row.name}</h2>
      <p className="mb-2 text-xs text-gray-500">{row.pilot ? "Pilot district: capacity limits are simulated" : "Capacity figures are estimated by Zerova and are not official"}</p>
      <div className="rounded-lg bg-gray-50 px-2 py-1">
        {rows.filter(([, v]) => v !== null && v !== undefined).map(([label, v]) => <Row key={label} label={label} value={v as string | number} />)}
      </div>
      {canOpenDistrict && (
        <Link to={`/public?district=${row.region_id}`} className="mt-3 inline-block text-xs font-semibold text-teal-700 hover:underline">
          See what is coming to this district
        </Link>
      )}
    </div>
  );
}

export function FeatureDetails({ title, properties }: { title: string; properties: Record<string, unknown> }) {
  const labels: Record<string, string> = { kv: "Voltage (kV)", output_mw: "Output (MW)", it_mw: "IT load (MW)", source: "Fuel" };
  const entries = Object.entries(properties).filter(([k, v]) => !["id", "source_id", "region_id", "name"].includes(k) && v !== null && v !== "");
  return (
    <div>
      <h2 className="text-base font-semibold text-ink">{(properties.name as string) || "Unnamed feature"}</h2>
      <p className="mb-2 text-xs text-gray-500">{title}</p>
      <div className="rounded-lg bg-gray-50 px-2 py-1">
        {entries.map(([k, v]) => <Row key={k} label={labels[k] ?? words(k)} value={String(v)} />)}
        {properties.it_mw === null && <Row label="IT load (MW)" value="Not published" />}
      </div>
    </div>
  );
}
