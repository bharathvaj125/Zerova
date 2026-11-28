// Owner: Keerthana — 3D interactive map (work split page 6, section A).
// One map, five questions: where could it go, water, power, land, and how full each district is.
import { useTheme } from "../lib/theme";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import DeckGL from "@deck.gl/react";
import { FlyToInterpolator, WebMercatorViewport, type MapViewState, type PickingInfo } from "@deck.gl/core";
import Map from "react-map-gl/maplibre";
import { api, DEMO_PROPOSAL, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { useUser } from "../context/auth";
import { canPlan } from "../lib/access";
import { useElementWidth } from "../hooks/useElementWidth";
import { describeRequirements, loadRequirements } from "../lib/requirements";
import { PageHeader } from "../components/ui";
import type { FeatureCollection, LayerName, Nearby, Requirements, Resource, SiteVerification } from "../types";
import {
  FUEL_STYLE, GROUNDWATER_STYLE, GROUP_STYLE, IMPACT_RESOURCES, KV_STYLE, MODES, MODE_CONNECTIONS, OWNER_STYLE,
  ZONING_STYLE, CONNECTION_STYLE, type LonLat, type Mode,
} from "../components/map3d/explore/config";
import { exploreLayers, type PilotColumn } from "../components/map3d/explore/layers";
import {
  BackButton, DistrictDetails, FeatureDetails, KeyRow, SectionTitle, SiteDetails, SiteList, type DistrictRow,
} from "../components/map3d/explore/panels";

// A pale street map, so the coloured data on top is easy to read.
const BASEMAP = "https://tiles.openfreemap.org/styles/positron";
const DARK_BASEMAP = "https://tiles.openfreemap.org/styles/dark";
const STATE_VIEW: MapViewState = { longitude: 79.1, latitude: 17.85, zoom: 6.4, pitch: 0, bearing: 0 };
// Used for the site list until the company has run the wizard.
const EXAMPLE_REQUIREMENTS: Requirements = {
  region: null, it_mw: DEMO_PROPOSAL.it_mw, dc_type: DEMO_PROPOSAL.dc_type, cooling: "hybrid", tenure: "either",
};
const TOP_SITES = 3;

type Selection =
  | { kind: "site"; id: string }
  | { kind: "district"; id: string }
  | { kind: "feature"; title: string; properties: Record<string, unknown> }
  | null;

const FEATURE_TITLES: Record<string, string> = {
  sold: "Sold site (no longer offered)", reservoirs: "Reservoir", stp: "Sewage treatment plant", substations: "Substation", power_lines: "Transmission line",
  power_plants: "Power plant", industrial_areas: "Mapped industrial area", datacentres: "Existing data centre",
};

// each map layer is downloaded once, the first time a view needs it
const layerCache = new globalThis.Map<LayerName, Promise<FeatureCollection>>();
function useLayer(name: LayerName, wanted: boolean): FeatureCollection | null {
  const [data, setData] = useState<FeatureCollection | null>(null);
  useEffect(() => {
    if (!wanted || data) return;
    let alive = true;
    let request = layerCache.get(name);
    if (!request) {
      request = api.layer(name);
      layerCache.set(name, request);
      request.catch(() => layerCache.delete(name));
    }
    request.then((d) => { if (alive) setData(d); }).catch(() => {});
    return () => { alive = false; };
  }, [name, wanted, data]);
  return wanted ? data : null;
}

/** Corner points of a district outline. */
function outline(geometry: { coordinates: unknown }): LonLat[] {
  const points: LonLat[] = [];
  const walk = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (typeof node[0] === "number") points.push(node as LonLat);
    else node.forEach(walk);
  };
  walk(geometry.coordinates);
  return points;
}

function keep(fc: FeatureCollection | null, everything: boolean, wanted: (p: Record<string, unknown>) => boolean) {
  return !fc || everything ? fc : { ...fc, features: fc.features.filter((f) => wanted(f.properties)) };
}

export default function MapExplore() {
  const { dark } = useTheme();
  const role = useUser().role;
  const planner = canPlan(role); // candidate sites and their checks are for companies and the authority
  const modes = planner ? MODES : [...MODES].filter((m) => m.id === "impact" || m.id === "water" || m.id === "power").sort((a, b) => Number(b.id === "impact") - Number(a.id === "impact"));
  const [params] = useSearchParams();
  const wantedSite = planner ? params.get("site") : null;
  // /map?view=water|power|land|impact opens that view directly
  const wantedView = modes.find((m) => m.id === params.get("view"))?.id;
  const [mode, setMode] = useState<Mode>(wantedView ?? modes[0].id);
  const [selection, setSelection] = useState<Selection>(wantedSite ? { kind: "site", id: wantedSite } : null);
  const [viewState, setViewState] = useState<MapViewState>(STATE_VIEW);
  const [impactResource, setImpactResource] = useState<"worst" | Resource>("worst");
  const [show, setShow] = useState({
    unsuitable: true, datacentres: !planner, reservoirs: true, stp: true,
    lines: true, substations: true, plants: true, small: false, industrial: false,
  });
  const flip = (key: keyof typeof show) => setShow((s) => ({ ...s, [key]: !s[key] }));

  const [layoutRef, layoutWidth] = useElementWidth();
  const wide = layoutWidth !== null && layoutWidth >= 860;
  const mapBox = useRef<HTMLDivElement>(null);

  // ---- data ----
  const [saved] = useState(loadRequirements);
  const recs = useApi<SiteVerification[]>(() => (planner ? api.recommend(saved ?? EXAMPLE_REQUIREMENTS) : Promise.resolve([])), []);
  const summary = useApi(() => api.analystSummary(), []);
  const allSites = useApi(() => (planner ? api.layer("sites") : Promise.resolve(null)), []);
  const soldSites = useMemo(() => (allSites.data
    ? { ...allSites.data, features: allSites.data.features.filter((f) => f.properties.sold) }
    : null), [allSites.data]);
  const regions = useApi(() => api.regions(), []);
  const districts = useLayer("districts", true);
  const groundwater = useLayer("groundwater", mode === "water");
  const reservoirs = useLayer("reservoirs", mode === "water" && show.reservoirs);
  const stp = useLayer("stp", mode === "water" && show.stp);
  const powerLines = useLayer("power_lines", mode === "power" && show.lines);
  const substations = useLayer("substations", mode === "power" && show.substations);
  const powerPlants = useLayer("power_plants", mode === "power" && show.plants);
  const industrial = useLayer("industrial_areas", mode === "land" && show.industrial);
  const datacentres = useLayer("datacentres", mode !== "impact" && show.datacentres);

  // by default only what a data centre could use: 132 kV and above, and plants of 10 MW or more
  const mainLines = useMemo(() => keep(powerLines, show.small, (p) => Number(p.kv) >= 132), [powerLines, show.small]);
  const mainSubstations = useMemo(() => keep(substations, show.small, (p) => Number(p.kv) >= 132), [substations, show.small]);
  const mainPlants = useMemo(() => keep(powerPlants, show.small, (p) => Number(p.output_mw) >= 10), [powerPlants, show.small]);

  const sites = useMemo(() => recs.data ?? [], [recs.data]);
  const topIds = useMemo(() => sites.filter((s) => s.group !== "excluded").slice(0, TOP_SITES).map((s) => s.site_id), [sites]);
  const shownSites = useMemo(() => sites.filter((s) => show.unsuitable || s.group !== "excluded"), [sites, show.unsuitable]);
  const selectedSite = selection?.kind === "site" ? sites.find((s) => s.site_id === selection.id) ?? null : null;
  const selectedSiteId = selectedSite?.site_id ?? null;

  const nearbyRequest = useApi<Nearby | null>(
    () => (selectedSiteId && !USE_MOCK ? api.nearby(selectedSiteId) : Promise.resolve(null)),
    [selectedSiteId],
  );
  // never show the previous site's lines while the next ones load
  const nearby = nearbyRequest.data && nearbyRequest.data.site_id === selectedSiteId ? nearbyRequest.data : null;
  const connections = useMemo(
    () => (nearby ? nearby.features.filter((f) => MODE_CONNECTIONS[mode].includes(f.kind)) : []),
    [nearby, mode],
  );

  const districtRows = useMemo(
    () => Object.fromEntries(((summary.data?.regions as DistrictRow[] | undefined) ?? []).map((r) => [r.region_id, r])),
    [summary.data],
  );
  const pilotColumns = useMemo<PilotColumn[]>(() => {
    const centroids = Object.fromEntries((regions.data ?? []).map((r) => [String(r.id), r.centroid as LonLat]));
    return Object.values(districtRows).filter((r) => r.pilot && centroids[r.region_id]).map((r) => {
      const values = (impactResource === "worst"
        ? [r.grid_mw, r.freshwater_mld, r.reclaimed_mld, r.land_ha]
        : [r[impactResource]]).filter((v): v is number => v !== null);
      return { region_id: r.region_id, name: r.district ?? r.name, centroid: centroids[r.region_id], pressure: values.length ? Math.max(...values) : null };
    }).sort((a, b) => (b.pressure ?? -1) - (a.pressure ?? -1));
  }, [districtRows, regions.data, impactResource]);

  // ---- camera ----
  const moveTo = useCallback((next: Partial<MapViewState>) => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setViewState((v) => ({ ...v, ...next, transitionDuration: still ? 0 : 900, transitionInterpolator: new FlyToInterpolator() }));
  }, []);

  const fit = useCallback((points: LonLat[], options: { pitch?: number; maxZoom?: number } = {}) => {
    const box = mapBox.current?.getBoundingClientRect();
    if (!box || !points.length) return;
    const lons = points.map((p) => p[0]);
    const lats = points.map((p) => p[1]);
    // wider side margins, because labels sit beside the points
    const across = Math.min(150, box.width / 5);
    const down = Math.min(80, box.height / 6);
    const padding = { left: across, right: across, top: down, bottom: down };
    const fitted = new WebMercatorViewport({ width: box.width, height: box.height }).fitBounds(
      [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]],
      { padding },
    );
    moveTo({
      longitude: fitted.longitude, latitude: fitted.latitude,
      zoom: Math.min(fitted.zoom, options.maxZoom ?? 12.5), pitch: options.pitch ?? 0, bearing: 0,
    });
  }, [moveTo]);

  const fitSites = useCallback(() => {
    const preferred = sites.filter((s) => s.in_region !== false && s.group !== "excluded");
    const list = preferred.length ? preferred : sites;
    fit(list.map((s) => [s.lon, s.lat]), { maxZoom: 11 });
  }, [sites, fit]);

  const wholeState = useCallback(() => {
    if (!districts) return;
    fit(districts.features.flatMap((f) => outline(f.geometry)), { maxZoom: 7.6 });
  }, [districts, fit]);

  // frame whatever the visitor is looking at, whenever the view or the selection changes
  const selectedDistrictId = selection?.kind === "district" ? selection.id : null;
  const ready = layoutWidth !== null && (!planner || sites.length > 0) && districts !== null;
  useEffect(() => {
    if (!ready) return;
    if (mode === "impact") {
      const pilots = new Set(pilotColumns.map((c) => c.region_id));
      const points = districts!.features.filter((f) => pilots.has(String(f.properties.region_id))).flatMap((f) => outline(f.geometry));
      if (points.length) fit(points, { pitch: 50, maxZoom: 8.6 });
    } else if (selectedSite) {
      const near = connections.filter((c) => c.km <= 40).map((c): LonLat => [c.lon, c.lat]);
      if (near.length) fit([[selectedSite.lon, selectedSite.lat], ...near], { pitch: 30, maxZoom: 13.2 });
      else moveTo({ longitude: selectedSite.lon, latitude: selectedSite.lat, zoom: 12.5, pitch: 30, bearing: 0 });
    } else if (selectedDistrictId) {
      const feature = districts!.features.find((f) => f.properties.region_id === selectedDistrictId);
      if (feature) fit(outline(feature.geometry), { maxZoom: 10 });
    } else if (mode === "water" || mode === "power") {
      wholeState();
    } else {
      fitSites();
    }
    // the camera follows the choices below, not every data refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, mode, selectedSiteId, selectedDistrictId, nearby, pilotColumns.length, wide]);

  // ---- clicks ----
  const selectSite = useCallback((site: SiteVerification) => setSelection({ kind: "site", id: site.site_id }), []);
  const chooseMode = (next: Mode) => {
    setMode(next);
    if (next === "impact" || selection?.kind === "feature") setSelection(null);
  };
  const handleClick = (info: PickingInfo) => {
    const layerId = info.layer?.id;
    if (!layerId || !info.object) return;
    if (layerId === "sites") {
      selectSite(info.object as SiteVerification);
    } else if (layerId === "districts" || layerId === "groundwater" || layerId === "pilot-columns") {
      setSelection({ kind: "district", id: (info.object as { properties: { region_id: string } }).properties.region_id });
    } else if (FEATURE_TITLES[layerId]) {
      setSelection({ kind: "feature", title: FEATURE_TITLES[layerId], properties: (info.object as { properties: Record<string, unknown> }).properties });
    }
  };

  const tooltip = ({ object, layer }: PickingInfo) => {
    if (!object || !layer) return null;
    let text: string | null = null;
    if (layer.id === "sites") {
      const s = object as SiteVerification;
      text = `${s.name}\n${GROUP_STYLE[s.group].label}\nClick for details`;
    } else if (layer.id === "connection-ends") {
      const c = object as { kind: keyof typeof CONNECTION_STYLE; name: string | null; km: number };
      text = `${c.name ?? CONNECTION_STYLE[c.kind].label}\n${c.km} km, straight line`;
    } else {
      const p = (object as { properties?: Record<string, unknown> }).properties;
      if (!p) return null;
      const name = String(p.name ?? FEATURE_TITLES[layer.id] ?? "Feature");
      if (layer.id === "groundwater") text = `${name}\nGroundwater ${String(p.category).replace("_", "-")}${p.stage_pct != null ? ` (${p.stage_pct}% used)` : ""}`;
      else if (layer.id === "districts" || layer.id === "pilot-columns") text = `${name} district`;
      else text = [name, p.kv ? `${p.kv} kV` : null, p.output_mw ? `${p.output_mw} MW` : null, p.operator].filter(Boolean).join("\n");
    }
    return { text, style: { fontSize: "12px", maxWidth: "240px", whiteSpace: "pre-line", borderRadius: "8px" } };
  };

  const layers = exploreLayers({
    mode, districts, groundwater, reservoirs, stp, substations: mainSubstations, powerLines: mainLines,
    powerPlants: mainPlants, industrial, datacentres,
    sold: soldSites, sites: mode === "impact" ? [] : shownSites, topIds, selectedSite, selectedDistrict: selectedDistrictId,
    connections, pilotColumns,
  });

  const current = MODES.find((m) => m.id === mode)!;
  const failed = recs.error || summary.error || regions.error;
  const localSites = sites.filter((s) => s.in_region !== false);
  const otherSites = sites.filter((s) => s.in_region === false && s.group !== "excluded").slice(0, 4);
  const controlButton = "rounded-md border border-black/10 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink shadow-sm hover:bg-gray-50";

  // ---- side column ----
  const details = selectedSite ? (
    <SiteDetails site={selectedSite} nearby={nearby} loadingNearby={nearbyRequest.loading} />
  ) : selection?.kind === "district" && districtRows[selection.id] ? (
    <DistrictDetails row={districtRows[selection.id]} canOpenDistrict={role !== "company"} />
  ) : selection?.kind === "feature" ? (
    <FeatureDetails title={selection.title} properties={selection.properties} />
  ) : null;

  const overview = (
    <>
      <h2 className="text-base font-semibold text-ink">{current.question}</h2>
      <p className="mt-1 text-xs leading-5 text-gray-600">{current.explanation}</p>

      {mode === "sites" && (
        <>
          <p className="mt-2 rounded-lg bg-gray-50 px-2.5 py-2 text-[11px] leading-4 text-gray-600">
            {saved ? "For " : "Example requirements. For your own, run the company wizard. "}
            {saved ? describeRequirements(saved) : ""}
          </p>
          <SectionTitle>Key and filters</SectionTitle>
          <ul>
            <KeyRow swatch={GROUP_STYLE.viable.swatch} label={GROUP_STYLE.viable.label} />
            <KeyRow swatch={GROUP_STYLE.to_confirm.swatch} label={GROUP_STYLE.to_confirm.label} />
            <KeyRow swatch={GROUP_STYLE.needs_change.swatch} label={GROUP_STYLE.needs_change.label} />
            <KeyRow swatch="bg-slate-800 border-2 border-red-400" label="Sold: approved for another project" />
            <KeyRow swatch={GROUP_STYLE.excluded.swatch} label="Show unsuitable sites" checked={show.unsuitable} onToggle={() => flip("unsuitable")} />
            <KeyRow swatch="bg-violet-500" label="Show existing data centres" checked={show.datacentres} onToggle={() => flip("datacentres")} />
          </ul>
          <SectionTitle>Sites, best first</SectionTitle>
          {recs.loading && <p className="text-xs text-gray-500">Checking sites…</p>}
          <SiteList sites={localSites.filter((s) => s.group !== "excluded")} topIds={topIds} onSelect={selectSite} />
          {!recs.loading && localSites.every((s) => s.group === "excluded") && (
            <p className="text-xs text-gray-600">No listed site in your district fits. Nearby alternatives are below.</p>
          )}
          {otherSites.length > 0 && (
            <>
              <SectionTitle>Other districts</SectionTitle>
              <SiteList sites={otherSites} topIds={topIds} onSelect={selectSite} />
            </>
          )}
        </>
      )}

      {mode === "water" && (
        <>
          <SectionTitle>Groundwater use (CGWB 2024)</SectionTitle>
          <ul>{Object.values(GROUNDWATER_STYLE).map((s) => <KeyRow key={s.label} swatch={s.swatch} label={s.label} shape="rounded-sm" />)}</ul>
          <SectionTitle>Sources of water</SectionTitle>
          <ul>
            <KeyRow swatch={CONNECTION_STYLE.reservoir.swatch} label="Reservoirs" checked={show.reservoirs} onToggle={() => flip("reservoirs")} />
            <KeyRow swatch={CONNECTION_STYLE.stp.swatch} label="Sewage treatment plants" checked={show.stp} onToggle={() => flip("stp")} />
            <KeyRow swatch="bg-violet-500" label="Existing data centres" checked={show.datacentres} onToggle={() => flip("datacentres")} />
          </ul>
          {planner && <ul className="mt-2"><KeyRow swatch="bg-white border-2 border-slate-900" label="Listed site" /></ul>}
          <p className="mt-3 text-xs text-gray-600">Click a district for its figures{planner ? ", or a site dot to draw its nearest water sources" : ""}.</p>
        </>
      )}

      {mode === "power" && (
        <>
          <SectionTitle>Show</SectionTitle>
          <ul>
            <KeyRow swatch="bg-orange-600" shape="rounded-sm" label="Transmission lines" checked={show.lines} onToggle={() => flip("lines")} />
            <KeyRow swatch="bg-white border-2 border-amber-600" label="Substations" checked={show.substations} onToggle={() => flip("substations")} />
            <KeyRow swatch="bg-amber-900" label="Power plants (size follows output)" checked={show.plants} onToggle={() => flip("plants")} />
            <KeyRow swatch="bg-slate-400" label="Also lower voltages and plants under 10 MW" checked={show.small} onToggle={() => flip("small")} />
          </ul>
          <SectionTitle>Voltage</SectionTitle>
          <ul>{KV_STYLE.map((s) => <KeyRow key={s.label} swatch={s.swatch} label={s.label} shape="rounded-sm" />)}</ul>
          <SectionTitle>Power plant fuel</SectionTitle>
          <ul>{Object.values(FUEL_STYLE).map((s) => <KeyRow key={s.label} swatch={s.swatch} label={s.label} />)}</ul>
          <ul className="mt-2">
            <KeyRow swatch="bg-violet-500" label="Existing data centres" checked={show.datacentres} onToggle={() => flip("datacentres")} />
            {planner && <KeyRow swatch="bg-white border-2 border-slate-900" label="Listed site" />}
          </ul>
          {planner && <p className="mt-3 text-xs text-gray-600">Click a site dot to draw its nearest substation and power plant.</p>}
        </>
      )}

      {mode === "land" && (
        <>
          <SectionTitle>Zoning (dot colour)</SectionTitle>
          <ul>{Object.values(ZONING_STYLE).map((s) => <KeyRow key={s.label} swatch={s.swatch} label={s.label} />)}</ul>
          <SectionTitle>Ownership (ring)</SectionTitle>
          <ul>{Object.values(OWNER_STYLE).map((s) => <KeyRow key={s.label} swatch={s.swatch} label={s.label} />)}</ul>
          <ul className="mt-2">
            <KeyRow swatch="bg-stone-500" label="Show other mapped industrial areas" checked={show.industrial} onToggle={() => flip("industrial")} />
          </ul>
          <p className="mt-3 text-[11px] leading-4 text-gray-500">
            Zoning is shown for the listed sites only. We hold no district-wide zoning map, so open land around them is not classified.
          </p>
        </>
      )}

      {mode === "impact" && (
        <>
          <label htmlFor="impact-resource" className="mt-3 block text-[11px] font-semibold uppercase tracking-wider text-gray-500">Column shows</label>
          <select id="impact-resource" value={impactResource} onChange={(e) => setImpactResource(e.target.value as "worst" | Resource)} className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-ink">
            {IMPACT_RESOURCES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <ul className="mt-3 space-y-1">
            {pilotColumns.map((c) => (
              <li key={c.region_id}>
                <button type="button" onClick={() => { setSelection({ kind: "district", id: c.region_id }); }} className="flex w-full items-center gap-2 rounded-lg border border-black/5 px-2.5 py-2 text-left hover:border-teal-300 hover:bg-teal-50">
                  <span className={`h-3 w-3 shrink-0 rounded-sm ${c.pressure === null ? "bg-slate-400" : c.pressure >= 1 ? "bg-red-500" : c.pressure >= 0.8 ? "bg-amber-500" : "bg-green-600"}`} />
                  <span className="flex-1 text-xs font-semibold text-ink">{c.name}</span>
                  <span className="text-xs tabular-nums text-ink">{c.pressure === null ? "Unknown" : `${Math.round(c.pressure * 100)}% used`}</span>
                </button>
              </li>
            ))}
          </ul>
          <ul className="mt-3">
            <KeyRow swatch="bg-green-600" shape="rounded-sm" label="Below 80%" />
            <KeyRow swatch="bg-amber-500" shape="rounded-sm" label="80% to under 100%: warning" />
            <KeyRow swatch="bg-red-500" shape="rounded-sm" label="100% or more: over the limit" />
          </ul>
        </>
      )}
    </>
  );

  const purpose = planner
    ? "Use it before choosing land: see which sites fit, what water, power and land surround them, and how full each district already is."
    : "See what surrounds your district: water, power, existing data centres and how much of each district's limits is already used.";

  return (
    <div>
      <PageHeader title="3D regional map">
        <p className="text-sm text-ink">{purpose}</p>
        <p className="text-sm text-muted">Choose a question, then click {planner ? "a site or district" : "a district"}. Drag to move, scroll to zoom, right-drag to tilt and turn.</p>
      </PageHeader>

      {failed && <p className="mb-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600">Map data unavailable: {failed}</p>}

      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Map view">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            onClick={() => chooseMode(m.id)}
            className={`rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${mode === m.id ? "border-brand bg-brand text-white" : "border-black/10 bg-white text-ink hover:bg-gray-50"}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div ref={layoutRef} className={wide ? "flex items-stretch gap-3" : "flex flex-col gap-3"}>
        <aside
          aria-label="Map details"
          className={`rounded-xl border border-black/10 bg-white p-3 shadow-sm ${wide ? "h-[74vh] min-h-[480px] w-80 shrink-0 overflow-y-auto" : "order-2"}`}
        >
          {details ? (
            <>
              <BackButton onBack={() => setSelection(null)} />
              {details}
            </>
          ) : overview}
        </aside>

        <div ref={mapBox} className={`relative overflow-hidden rounded-xl border border-black/10 shadow-sm ${wide ? "h-[74vh] min-h-[480px] min-w-0 flex-1" : "order-1 h-[58vh] min-h-[340px]"}`}>
          <DeckGL
            viewState={viewState}
            onViewStateChange={({ viewState: next }) => setViewState(next as MapViewState)}
            controller={{ doubleClickZoom: true, touchRotate: true }}
            layers={layers}
            onClick={handleClick}
            getTooltip={tooltip}
            getCursor={({ isDragging, isHovering }) => (isDragging ? "grabbing" : isHovering ? "pointer" : "grab")}
            pickingRadius={6}
          >
            <Map mapStyle={dark ? DARK_BASEMAP : BASEMAP} />
          </DeckGL>

          {(recs.loading || !districts) && !failed && (
            <p className="absolute left-3 top-3 rounded-lg bg-white/95 px-3 py-2 text-xs font-medium text-gray-600 shadow">Loading map data…</p>
          )}

          {/* camera controls: the only thing drawn over the map */}
          <div className="absolute right-3 top-3 flex flex-col items-end gap-1.5">
            <div className="flex gap-1.5">
              <button type="button" aria-label="Zoom in" onClick={() => moveTo({ zoom: Math.min(viewState.zoom + 1, 18) })} className={`${controlButton} w-8`}>+</button>
              <button type="button" aria-label="Zoom out" onClick={() => moveTo({ zoom: Math.max(viewState.zoom - 1, 4) })} className={`${controlButton} w-8`}>−</button>
              <button type="button" aria-pressed={(viewState.pitch ?? 0) > 5} onClick={() => moveTo((viewState.pitch ?? 0) > 5 ? { pitch: 0, bearing: 0 } : { pitch: 50 })} className={controlButton}>
                {(viewState.pitch ?? 0) > 5 ? "Flat" : "Tilt"}
              </button>
            </div>
            {mode !== "impact" && planner && (
              <button type="button" onClick={() => { setSelection(null); fitSites(); }} className={controlButton}>All sites</button>
            )}
            <button type="button" onClick={() => { setSelection(null); wholeState(); }} className={controlButton}>Whole state</button>
          </div>
        </div>
      </div>

      <p className="mt-2 text-[11px] leading-4 text-gray-500">
        OSM © OpenStreetMap contributors (ODbL 1.0). Boundaries © geoBoundaries (ODbL 1.0). Groundwater: CGWB 2024. Pilot district limits are simulated.
      </p>
    </div>
  );
}
