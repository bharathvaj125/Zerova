// deck.gl layers for the explore map. Markers are sized in screen pixels, so they stay readable at every zoom.
import type { Layer } from "@deck.gl/core";
import { GeoJsonLayer, PathLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import type { FeatureCollection, NearbyFeature, SiteVerification } from "../../../types";
import {
  CONNECTION_STYLE, GROUNDWATER_STYLE, GROUP_STYLE, OWNER_STYLE, ZONING_STYLE, fuelStyle, kvStyle, pressureColour,
  type LonLat, type Mode, type Rgba,
} from "./config";

type Feature = { geometry: { type: string; coordinates: never }; properties: Record<string, never> };
const features = (fc: FeatureCollection) => fc.features as unknown as Feature[];
const point = (f: Feature) => f.geometry.coordinates as unknown as LonLat;
const ON_TOP = { depthCompare: "always" } as const;

export interface PilotColumn {
  region_id: string;
  name: string;
  centroid: LonLat;
  pressure: number | null;
}

export const columnHeight = (p: number | null) => Math.min(p ?? 0.08, 1.6) * 14000;

export interface LayerInput {
  mode: Mode;
  districts: FeatureCollection | null;
  groundwater: FeatureCollection | null;
  reservoirs: FeatureCollection | null;
  stp: FeatureCollection | null;
  substations: FeatureCollection | null;
  powerLines: FeatureCollection | null;
  powerPlants: FeatureCollection | null;
  industrial: FeatureCollection | null;
  datacentres: FeatureCollection | null;
  sites: SiteVerification[];
  topIds: string[];
  selectedSite: SiteVerification | null;
  selectedDistrict: string | null;
  connections: NearbyFeature[];
  pilotColumns: PilotColumn[];
}

export function exploreLayers(input: LayerInput): Layer[] {
  const { mode, selectedSite } = input;
  const layers: Layer[] = [];

  // ---- districts: outlines only, so the street map stays readable ----
  if (mode === "water" && input.groundwater) {
    layers.push(new GeoJsonLayer({
      id: "groundwater",
      data: input.groundwater as never,
      pickable: true,
      autoHighlight: true,
      highlightColor: [15, 23, 42, 30],
      getFillColor: (f: { properties: { category: string } }) =>
        (GROUNDWATER_STYLE[f.properties.category] ?? GROUNDWATER_STYLE.unknown).colour,
      getLineColor: [255, 255, 255, 230],
      lineWidthMinPixels: 1,
    }));
  } else if (input.districts) {
    layers.push(new GeoJsonLayer({
      id: "districts",
      data: input.districts as never,
      pickable: true,
      autoHighlight: true,
      highlightColor: [19, 105, 106, 35],
      getFillColor: (f: { properties: { region_id: string } }) =>
        (f.properties.region_id === input.selectedDistrict ? [19, 105, 106, 40] : [19, 105, 106, 1]) as Rgba,
      getLineColor: [19, 105, 106, 130],
      lineWidthMinPixels: 1,
      updateTriggers: { getFillColor: input.selectedDistrict },
    }));
  }

  // ---- 3D: the pilot districts rise with how much of their limit is used ----
  if (mode === "impact" && input.districts) {
    const columns = new Map(input.pilotColumns.map((c) => [c.region_id, c]));
    const pilots = {
      ...input.districts,
      features: input.districts.features.filter((f) => columns.has(String(f.properties.region_id))),
    };
    layers.push(new GeoJsonLayer({
      id: "pilot-columns",
      data: pilots as never,
      extruded: true,
      pickable: true,
      getElevation: (f: { properties: { region_id: string } }) => columnHeight(columns.get(f.properties.region_id)?.pressure ?? null),
      getFillColor: (f: { properties: { region_id: string } }) => pressureColour(columns.get(f.properties.region_id)?.pressure ?? null),
      getLineColor: [255, 255, 255, 180],
      lineWidthMinPixels: 1,
      material: { ambient: 0.6, diffuse: 0.6, shininess: 20, specularColor: [40, 40, 40] },
      updateTriggers: { getElevation: input.pilotColumns, getFillColor: input.pilotColumns },
      transitions: { getElevation: 700, getFillColor: 500 },
    }));
    layers.push(new TextLayer<PilotColumn>({
      id: "pilot-labels",
      data: input.pilotColumns,
      getPosition: (c) => [c.centroid[0], c.centroid[1], columnHeight(c.pressure) + 600],
      getText: (c) => `${c.name}\n${c.pressure === null ? "Unknown" : `${Math.round(c.pressure * 100)}% used`}`,
      getSize: 13,
      fontWeight: 700,
      getColor: [15, 23, 42, 255],
      background: true,
      getBackgroundColor: [255, 255, 255, 235],
      backgroundPadding: [7, 4],
      getBorderColor: [15, 23, 42, 60],
      getBorderWidth: 1,
      billboard: true,
      parameters: ON_TOP,
      updateTriggers: { getPosition: input.pilotColumns, getText: input.pilotColumns },
    }));
    return layers;
  }

  // ---- water ----
  if (mode === "water") {
    const dots = (id: string, fc: FeatureCollection | null, colour: Rgba, radius: number) => fc && layers.push(new ScatterplotLayer<Feature>({
      id, data: features(fc), getPosition: point, radiusUnits: "pixels", getRadius: radius,
      getFillColor: colour, stroked: true, getLineColor: [255, 255, 255, 230], lineWidthUnits: "pixels", getLineWidth: 1,
      pickable: true, autoHighlight: true,
    }));
    dots("reservoirs", input.reservoirs, CONNECTION_STYLE.reservoir.colour, 4);
    dots("stp", input.stp, CONNECTION_STYLE.stp.colour, 5.5);
  }

  // ---- power ----
  if (mode === "power") {
    if (input.powerLines) {
      layers.push(new PathLayer<Feature>({
        id: "power_lines",
        data: features(input.powerLines),
        getPath: (f) => f.geometry.coordinates,
        getColor: (f) => kvStyle(f.properties.kv).colour,
        getWidth: (f) => kvStyle(f.properties.kv).width,
        widthUnits: "pixels",
        pickable: true,
        autoHighlight: true,
      }));
    }
    if (input.substations) {
      layers.push(new ScatterplotLayer<Feature>({
        id: "substations",
        data: features(input.substations),
        getPosition: point,
        radiusUnits: "pixels",
        getRadius: (f) => ((f.properties.kv as unknown as number) >= 220 ? 5 : (f.properties.kv as unknown as number) >= 132 ? 4 : 2.5),
        getFillColor: [255, 255, 255, 245],
        stroked: true,
        getLineColor: (f) => kvStyle(f.properties.kv).colour,
        lineWidthUnits: "pixels",
        getLineWidth: 2,
        pickable: true,
        autoHighlight: true,
      }));
    }
    if (input.powerPlants) {
      layers.push(new ScatterplotLayer<Feature>({
        id: "power_plants",
        data: features(input.powerPlants),
        getPosition: point,
        radiusUnits: "pixels",
        getRadius: (f) => Math.min(4 + Math.sqrt((f.properties.output_mw as unknown as number) || 0) / 4, 16),
        getFillColor: (f) => fuelStyle(f.properties.source).colour,
        stroked: true,
        getLineColor: [255, 255, 255, 230],
        lineWidthUnits: "pixels",
        getLineWidth: 1.5,
        pickable: true,
        autoHighlight: true,
      }));
    }
  }

  // ---- land ----
  if (mode === "land" && input.industrial) {
    layers.push(new ScatterplotLayer<Feature>({
      id: "industrial_areas", data: features(input.industrial), getPosition: point,
      radiusUnits: "pixels", getRadius: 4, getFillColor: [120, 113, 108, 150], pickable: true, autoHighlight: true,
    }));
  }

  if (input.datacentres) {
    layers.push(new ScatterplotLayer<Feature>({
      id: "datacentres", data: features(input.datacentres), getPosition: point,
      radiusUnits: "pixels", getRadius: 4.5, getFillColor: [139, 92, 246, 220], stroked: true,
      getLineColor: [255, 255, 255, 230], lineWidthUnits: "pixels", getLineWidth: 1, pickable: true, autoHighlight: true,
    }));
  }

  // ---- what the chosen site would connect to ----
  if (selectedSite && input.connections.length) {
    const from: LonLat = [selectedSite.lon, selectedSite.lat];
    layers.push(new PathLayer<NearbyFeature>({
      id: "connections", data: input.connections, getPath: (c) => [from, [c.lon, c.lat]],
      getColor: (c) => CONNECTION_STYLE[c.kind].colour, getWidth: 3.5, widthUnits: "pixels", capRounded: true,
      parameters: ON_TOP,
    }));
    layers.push(new ScatterplotLayer<NearbyFeature>({
      id: "connection-ends", data: input.connections, getPosition: (c) => [c.lon, c.lat], radiusUnits: "pixels",
      getRadius: 8, getFillColor: (c) => CONNECTION_STYLE[c.kind].colour, stroked: true,
      getLineColor: [255, 255, 255, 255], lineWidthUnits: "pixels", getLineWidth: 2.5, pickable: true, parameters: ON_TOP,
    }));
  }

  // ---- candidate sites, drawn last so they stay on top ----
  const radius = (s: SiteVerification) => (s.site_id === selectedSite?.site_id ? 13 : input.topIds.includes(s.site_id) ? 11 : 7.5);
  const fill = (s: SiteVerification): Rgba =>
    mode === "land" ? (ZONING_STYLE[s.land.zoning] ?? ZONING_STYLE.unknown).colour
      : mode === "sites" ? GROUP_STYLE[s.group].colour
        : [255, 255, 255, 255];  // water and power views: sites must not look like their own data dots
  const ring = (s: SiteVerification): Rgba =>
    s.site_id === selectedSite?.site_id ? [250, 204, 21, 255]
      : mode === "land" ? (OWNER_STYLE[s.land.ownership] ?? OWNER_STYLE.unknown).colour
        : mode === "sites" ? [255, 255, 255, 255]
          : [15, 23, 42, 255];
  layers.push(new ScatterplotLayer<SiteVerification>({
    id: "sites",
    data: input.sites,
    getPosition: (s) => [s.lon, s.lat],
    radiusUnits: "pixels",
    getRadius: radius,
    getFillColor: fill,
    stroked: true,
    getLineColor: ring,
    lineWidthUnits: "pixels",
    getLineWidth: (s) => (s.site_id === selectedSite?.site_id ? 4 : mode === "land" ? 3 : 2),
    pickable: true,
    autoHighlight: true,
    parameters: ON_TOP,
    updateTriggers: {
      getRadius: [selectedSite?.site_id, input.topIds], getFillColor: mode,
      getLineColor: [selectedSite?.site_id, mode], getLineWidth: [selectedSite?.site_id, mode],
    },
  }));
  if (mode === "sites") {
    layers.push(new TextLayer<SiteVerification>({
      id: "site-ranks",
      data: input.sites.filter((s) => input.topIds.includes(s.site_id)),
      getPosition: (s) => [s.lon, s.lat],
      getText: (s) => String(input.topIds.indexOf(s.site_id) + 1),
      getSize: 12,
      fontWeight: 800,
      getColor: [255, 255, 255, 255],
      parameters: ON_TOP,
      updateTriggers: { getText: input.topIds },
    }));
  }

  // connection labels go above everything, pushed away from the site so a short line stays readable
  if (selectedSite && input.connections.length) {
    const west = (c: NearbyFeature) => c.lon < selectedSite.lon;
    const south = (c: NearbyFeature) => c.lat < selectedSite.lat;
    layers.push(new TextLayer<NearbyFeature>({
      id: "connection-labels", data: input.connections, getPosition: (c) => [c.lon, c.lat],
      getText: (c) => `${CONNECTION_STYLE[c.kind].label.replace("Sewage treatment plant", "Sewage plant")} ${c.km} km`,
      getSize: 12, fontWeight: 700, getColor: (c) => CONNECTION_STYLE[c.kind].colour, background: true,
      getBackgroundColor: [255, 255, 255, 242], backgroundPadding: [6, 3],
      getBorderColor: (c) => CONNECTION_STYLE[c.kind].colour, getBorderWidth: 1,
      getTextAnchor: (c) => (west(c) ? "end" : "start"),
      getPixelOffset: (c) => [west(c) ? -14 : 14, south(c) ? 22 : -22],
      parameters: ON_TOP,
      updateTriggers: { getTextAnchor: selectedSite.site_id, getPixelOffset: selectedSite.site_id },
    }));
  }

  return layers;
}
