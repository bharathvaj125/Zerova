// Owner: Keerthana — 3D interactive map (work split page 6, section A).
// TODO: layer panel with toggles + legends (land use, govt vs private leads, groundwater, reservoirs, STPs,
// substations/lines, power plants, data centres), tooltips, side panel, fly-to, ranked pins.
import { useMemo } from "react";
import DeckGL from "@deck.gl/react";
import { GeoJsonLayer, ScatterplotLayer } from "@deck.gl/layers";
import Map from "react-map-gl/maplibre";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { PageHeader } from "../components/ui";

const BASEMAP = "https://tiles.openfreemap.org/styles/liberty"; // free, no API key
const VIEW = { longitude: 78.42, latitude: 17.42, zoom: 8.6, pitch: 50, bearing: -15 };

type Row = { region_id: string; freshwater_mld: number | null; grid_mw: number | null };

function colour(p: number | null): [number, number, number, number] {
  if (p === null) return [138, 149, 155, 160];
  if (p >= 1) return [214, 69, 69, 200];
  if (p >= 0.8) return [212, 136, 6, 200];
  return [31, 157, 85, 200];
}

export default function MapExplore() {
  const districts = useApi(() => api.layer("districts"));
  const sites = useApi(() => api.layer("sites"));
  const summary = useApi(() => api.analystSummary());

  const pressureByRegion = useMemo(() => {
    const rows = ((summary.data?.regions as Row[]) ?? []);
    return Object.fromEntries(rows.map((r) => [r.region_id, Math.max(r.freshwater_mld ?? 0, r.grid_mw ?? 0) || null]));
  }, [summary.data]);

  const layers = [
    districts.data && new GeoJsonLayer({
      id: "districts",
      data: districts.data as never,
      extruded: true,
      pickable: true,
      getElevation: (f: { properties: { region_id: string } }) => (pressureByRegion[f.properties.region_id] ?? 0.05) * 12000,
      getFillColor: (f: { properties: { region_id: string } }) => colour(pressureByRegion[f.properties.region_id] ?? null),
      getLineColor: [255, 255, 255],
      updateTriggers: { getElevation: pressureByRegion, getFillColor: pressureByRegion },
    }),
    sites.data && new ScatterplotLayer({
      id: "sites",
      data: sites.data.features,
      getPosition: (f: { geometry: { coordinates: [number, number] } }) => f.geometry.coordinates,
      getRadius: 900,
      getFillColor: [19, 105, 106],
      pickable: true,
    }),
  ].filter(Boolean);

  return (
    <div>
      <PageHeader title="3D regional map" owner="Keerthana">
        <p className="text-sm text-muted">District height = resource pressure. Demo geometry and limits are simulated.</p>
      </PageHeader>
      <div className="relative h-[70vh] overflow-hidden rounded-xl">
        <DeckGL initialViewState={VIEW} controller layers={layers}
          getTooltip={({ object }: { object?: { properties?: Record<string, unknown> } }) =>
            object?.properties ? String(object.properties.name ?? "") : null}>
          <Map mapStyle={BASEMAP} />
        </DeckGL>
      </div>
    </div>
  );
}
