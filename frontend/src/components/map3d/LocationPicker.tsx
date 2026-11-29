/**
 * LocationPicker.tsx
 * Lets the user pick a Telangana district, see all available listed sites in that district,
 * and select an exact site to inspect its 3D impact and nearby power/water connections.
 */
import { useTheme } from "../../lib/theme";
import { useMemo, useState } from "react";
import DeckGL from "@deck.gl/react";
import { FlyToInterpolator, type MapViewState, type PickingInfo } from "@deck.gl/core";
import { GeoJsonLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import Map from "react-map-gl/maplibre";
import type { FeatureCollection } from "../../types";

const BASEMAP = "https://tiles.openfreemap.org/styles/liberty";
const DARK_BASEMAP = "https://tiles.openfreemap.org/styles/dark";
const START: MapViewState = { longitude: 78.9, latitude: 17.7, zoom: 7, pitch: 0, bearing: 0 };

export interface PickedSite {
  id: string;
  name: string;
  region_id: string;
  district: string;
  ownership: string;
  zoning: string;
  sold?: boolean;
}

interface SiteFeature {
  geometry: { coordinates: [number, number] };
  properties: PickedSite;
}

interface DistrictFeature {
  geometry: unknown;
  properties: {
    id?: string;
    region_id?: string;
    name?: string;
    centroid?: [number, number];
  };
}

export default function LocationPicker({ districts, sites, onPickSite }: {
  districts: FeatureCollection | null;
  sites: FeatureCollection | null;
  onPickSite: (site: PickedSite) => void;
}) {
  const { dark } = useTheme();
  const [viewState, setViewState] = useState<MapViewState>(START);
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);

  const districtList = useMemo(() => {
    const feats = (districts?.features ?? []) as unknown as DistrictFeature[];
    return feats
      .map((f) => ({
        regionId: f.properties.region_id ?? f.properties.id ?? "",
        name: f.properties.name ?? "",
        centroid: f.properties.centroid,
      }))
      .filter((d) => d.regionId && d.name)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [districts]);

  const allSites = useMemo(
    () => ((sites?.features ?? []) as unknown as SiteFeature[]).filter((f) => !f.properties.sold),
    [sites],
  );

  const visibleSites = useMemo(
    () => (selectedRegion ? allSites.filter((s) => s.properties.region_id === selectedRegion) : allSites),
    [allSites, selectedRegion],
  );

  const focusDistrict = (regionId: string | null) => {
    setSelectedRegion(regionId);
    if (!regionId) {
      setViewState({
        ...START,
        transitionDuration: 700,
        transitionInterpolator: new FlyToInterpolator(),
      } as MapViewState);
      return;
    }
    const found = districtList.find((d) => d.regionId === regionId);
    const inDistrict = allSites.filter((s) => s.properties.region_id === regionId);
    const target: [number, number] | undefined =
      inDistrict[0]?.geometry.coordinates ?? found?.centroid;
    if (target) {
      setViewState({
        longitude: target[0],
        latitude: target[1],
        zoom: inDistrict.length > 0 ? 10.4 : 9.4,
        pitch: 0,
        bearing: 0,
        transitionDuration: 750,
        transitionInterpolator: new FlyToInterpolator(),
      } as MapViewState);
    }
  };

  const selectedDistrictName = districtList.find((d) => d.regionId === selectedRegion)?.name ?? null;

  const layers = [
    districts && new GeoJsonLayer({
      id: "pick-districts",
      data: districts as never,
      pickable: true,
      autoHighlight: true,
      highlightColor: [19, 105, 106, 65],
      getFillColor: (f: unknown) => {
        const rid = (f as DistrictFeature)?.properties?.region_id ?? (f as DistrictFeature)?.properties?.id;
        return selectedRegion && rid === selectedRegion ? [19, 105, 106, 55] : [19, 105, 106, 12];
      },
      getLineColor: (f: unknown) => {
        const rid = (f as DistrictFeature)?.properties?.region_id ?? (f as DistrictFeature)?.properties?.id;
        return selectedRegion && rid === selectedRegion ? [19, 105, 106, 255] : [19, 105, 106, 140];
      },
      lineWidthMinPixels: 1.5,
      updateTriggers: { getFillColor: selectedRegion, getLineColor: selectedRegion },
    }),
    sites && new ScatterplotLayer<SiteFeature>({
      id: "pick-sites",
      data: visibleSites,
      getPosition: (f) => f.geometry.coordinates,
      getRadius: selectedRegion ? 1400 : 1100,
      radiusMinPixels: selectedRegion ? 8 : 6,
      radiusMaxPixels: 14,
      getFillColor: [19, 105, 106, 240],
      stroked: true,
      getLineColor: [255, 255, 255, 255],
      lineWidthMinPixels: 2,
      pickable: true,
      autoHighlight: true,
      highlightColor: [217, 119, 6, 200],
      updateTriggers: { data: visibleSites.length, getRadius: selectedRegion },
    }),
    Boolean(selectedRegion && visibleSites.length > 0) && new TextLayer<SiteFeature>({
      id: "pick-site-labels",
      data: visibleSites,
      getPosition: (f) => f.geometry.coordinates,
      getText: (f) => f.properties.name,
      getSize: 12,
      fontWeight: 700,
      getColor: [23, 38, 46, 255],
      background: true,
      getBackgroundColor: [255, 255, 255, 235],
      backgroundPadding: [6, 3],
      getPixelOffset: [0, -16],
      billboard: true,
    }),
  ].filter(Boolean);

  const districtsWithSites = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of allSites) counts[s.properties.region_id] = (counts[s.properties.region_id] ?? 0) + 1;
    return districtList.filter((d) => (counts[d.regionId] ?? 0) > 0).map((d) => ({ ...d, count: counts[d.regionId] }));
  }, [allSites, districtList]);

  return (
    <div className="relative h-full w-full">
      <DeckGL
        viewState={viewState}
        onViewStateChange={({ viewState: next }) => setViewState(next as MapViewState)}
        controller
        layers={layers}
        getCursor={({ isDragging, isHovering }) => (isDragging ? "grabbing" : isHovering ? "pointer" : "grab")}
        onClick={(info: PickingInfo) => {
          const obj = info.object as SiteFeature | DistrictFeature | undefined;
          if (!obj) return;
          if (info.layer?.id === "pick-sites" && "id" in (obj as SiteFeature).properties) {
            onPickSite((obj as SiteFeature).properties);
            return;
          }
          if (info.layer?.id === "pick-districts") {
            const rid = (obj as DistrictFeature).properties.region_id ?? (obj as DistrictFeature).properties.id ?? null;
            if (rid) focusDistrict(rid);
          }
        }}
        getTooltip={({ object, layer }: PickingInfo) => {
          if (!object) return null;
          if (layer?.id === "pick-sites") {
            const p = (object as SiteFeature).properties;
            return { text: `${p.name}\n${p.zoning} · ${p.ownership} — click to simulate` };
          }
          if (layer?.id === "pick-districts") {
            const p = (object as DistrictFeature).properties;
            const rid = p.region_id ?? p.id;
            const count = allSites.filter((s) => s.properties.region_id === rid).length;
            return {
              text: `${String(p.name ?? "District")}\n${count > 0 ? `${count} available site${count > 1 ? "s" : ""} — click to zoom` : "No listed sites yet"}`,
            };
          }
          return null;
        }}
      >
        <Map mapStyle={dark ? DARK_BASEMAP : BASEMAP} />
      </DeckGL>

      {/* Top-left guidance & district dropdown */}
      <div className="absolute left-3 top-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-md">
        <span className="font-semibold text-ink">
          {selectedDistrictName ? `${selectedDistrictName} (${visibleSites.length} sites)` : "Click a district on the map"}
        </span>
        <select
          aria-label="Filter by district"
          value={selectedRegion ?? ""}
          onChange={(e) => focusDistrict(e.target.value || null)}
          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-ink outline-none focus:border-brand"
        >
          <option value="">All Telangana districts</option>
          {districtList.map((d) => (
            <option key={d.regionId} value={d.regionId}>
              {d.name} ({allSites.filter((s) => s.properties.region_id === d.regionId).length})
            </option>
          ))}
        </select>
        {selectedRegion && (
          <button
            type="button"
            onClick={() => focusDistrict(null)}
            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-brand hover:bg-brand-light"
          >
            All districts
          </button>
        )}
      </div>

      {/* Bottom/side list of exact available sites in the chosen district */}
      {selectedRegion && (
        <div className="absolute bottom-3 left-3 right-3 z-10 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg sm:right-auto sm:w-80">
          {visibleSites.length > 0 ? (
            <>
              <p className="mb-2 text-xs font-semibold text-ink">
                Available sites in {selectedDistrictName} ({visibleSites.length})
              </p>
              <ul className="space-y-1.5">
                {visibleSites.map((s) => (
                  <li key={s.properties.id}>
                    <button
                      type="button"
                      onClick={() => onPickSite(s.properties)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-xs transition hover:border-brand hover:bg-brand-light/60"
                    >
                      <span className="min-w-0">
                        <strong className="block truncate text-ink">{s.properties.name}</strong>
                        <span className="text-[11px] capitalize text-muted">
                          {s.properties.zoning.replace("_", "-")} · {s.properties.ownership}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold text-brand">Select →</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="text-xs">
              <p className="font-semibold text-ink">No listed industrial sites in {selectedDistrictName} yet.</p>
              <p className="mt-1 text-[11px] text-muted">Pick a district with verified sites:</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {districtsWithSites.map((d) => (
                  <button
                    key={d.regionId}
                    type="button"
                    onClick={() => focusDistrict(d.regionId)}
                    className="rounded-full border border-brand px-2.5 py-0.5 text-[11px] font-semibold text-brand hover:bg-brand-light"
                  >
                    {d.name} ({d.count})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
