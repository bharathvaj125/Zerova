// deck.gl layers for the explore map. Markers are sized in screen pixels, so they stay readable at every zoom.
import type { Layer } from "@deck.gl/core";
import { GeoJsonLayer, PathLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import type { FeatureCollection, NearbyFeature, SiteVerification } from "../../../types";
import {
  CONNECTION_STYLE, GROUNDWATER_STYLE, GROUP_STYLE, OWNER_STYLE, ZONING_STYLE, fuelStyle, kvStyle,
  type LonLat, type Mode, type Rgba,
} from "./config";

type Feature = { geometry: { type: string; coordinates: never }; properties: Record<string, never> };
const features = (fc: FeatureCollection) => fc.features as unknown as Feature[];
const point = (f: Feature) => f.geometry.coordinates as unknown as LonLat;
const ON_TOP = { depthCompare: "always" } as const;

export interface DistrictColumn {
  region_id: string;
  name: string;
  centroid: LonLat;
  value: number | null;
  /** column height as a share of the tallest, 0 to 1 */
  share: number;
  colour: Rgba;
  text: string;
  labelled: boolean;
}

export const columnHeight = (share: number) => 1500 + Math.max(0, Math.min(share, 1)) * 52000;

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
  waterways: FeatureCollection | null;
  forests: FeatureCollection | null;
  protectedAreas: FeatureCollection | null;
  datacentres: FeatureCollection | null;
  sites: SiteVerification[];
  /** Sites already approved for someone: shown, never suggested. */
  sold: FeatureCollection | null;
  topIds: string[];
  selectedSite: SiteVerification | null;
  selectedDistrict: string | null;
  connections: NearbyFeature[];
  districtColumns: DistrictColumn[];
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
      highlightColor: [15, 122, 79, 35],
      getFillColor: (f: { properties: { region_id: string } }) =>
        (f.properties.region_id === input.selectedDistrict ? [15, 122, 79, 40] : [15, 122, 79, 1]) as Rgba,
      getLineColor: [15, 122, 79, 130],
      lineWidthMinPixels: 1,
      updateTriggers: { getFillColor: input.selectedDistrict },
    }));
  }

  // ---- 3D: every district rises with the chosen measure ----
  if (mode === "impact" && input.districts) {
    const columns = new Map(input.districtColumns.map((c) => [c.region_id, c]));
    const column = (f: { properties: { region_id: string } }) => columns.get(f.properties.region_id);
    const labelled = input.districtColumns.filter((c) => c.labelled);
    layers.push(new GeoJsonLayer({
      id: "district-columns",
      data: input.districts as never,
      extruded: true,
      pickable: true,
      autoHighlight: true,
      highlightColor: [255, 255, 255, 60],
      getElevation: (f: { properties: { region_id: string } }) => columnHeight(column(f)?.share ?? 0),
      getFillColor: (f: { properties: { region_id: string } }) => column(f)?.colour ?? ([148, 163, 184, 160] as Rgba),
      getLineColor: [255, 255, 255, 180],
      lineWidthMinPixels: 1,
      material: { ambient: 0.6, diffuse: 0.6, shininess: 20, specularColor: [40, 40, 40] },
      updateTriggers: { getElevation: input.districtColumns, getFillColor: input.districtColumns },
      transitions: { getElevation: 700, getFillColor: 500 },
    }));
    layers.push(new TextLayer<DistrictColumn>({
      id: "district-labels",
      data: labelled,
      getPosition: (c) => [c.centroid[0], c.centroid[1], columnHeight(c.share) + 1500],
      getText: (c) => `${c.name} ${c.text}`,
      getSize: 12,
      fontWeight: 700,
      characterSet: "auto",
      getColor: [15, 23, 42, 255],
      background: true,
      getBackgroundColor: [255, 255, 255, 235],
      backgroundPadding: [6, 3],
      getBorderColor: [15, 23, 42, 60],
      getBorderWidth: 1,
      billboard: true,
      parameters: ON_TOP,
      updateTriggers: { getPosition: input.districtColumns, getText: input.districtColumns },
    }));
    return layers;
  }

  // ---- nature: shapes sit under the dots ----
  const areas = (id: string, data: FeatureCollection | null, fill: Rgba, edge: Rgba) => data && layers.push(new GeoJsonLayer({
    id, data: data as never, pickable: true, getFillColor: fill, getLineColor: edge, lineWidthMinPixels: 1,
  }));
  if (mode === "land") {
    areas("forests", input.forests, [22, 101, 52, 80], [22, 101, 52, 180]);
    areas("protected_areas", input.protectedAreas, [217, 119, 6, 55], [180, 83, 9, 230]);
  }
  if (mode === "water" && input.waterways) {
    layers.push(new PathLayer<Feature>({
      id: "waterways", data: features(input.waterways), getPath: (f) => f.geometry.coordinates,
      getColor: (f) => (String(f.properties.kind) === "river" ? [29, 78, 216, 230] : [14, 116, 144, 190]),
      getWidth: (f) => (String(f.properties.kind) === "river" ? 2.6 : 1.4), widthUnits: "pixels", pickable: true, autoHighlight: true,
    }));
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

  if (input.sold && input.sold.features.length && (mode === "sites" || mode === "land")) {
    layers.push(new ScatterplotLayer<Feature>({
      id: "sold", data: features(input.sold), getPosition: point, radiusUnits: "pixels", getRadius: 8,
      getFillColor: [30, 41, 59, 255], stroked: true, getLineColor: [248, 113, 113, 255], lineWidthUnits: "pixels",
      getLineWidth: 3, pickable: true, parameters: ON_TOP,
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

  return layers;
}
