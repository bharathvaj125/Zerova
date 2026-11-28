/**
 * ImpactLayers.ts
 * Pure layer-factory functions — no React, no hooks.
 * Each function takes already-loaded GeoJSON FeatureCollections and returns
 * a typed deck.gl Layer array for the requested impact dimension.
 * All data must come from the caller (loaded via api.layer()); nothing is
 * fetched or computed here.
 */
import { ColumnLayer, GeoJsonLayer, ScatterplotLayer, PathLayer } from "@deck.gl/layers";
import type { FeatureCollection } from "../../types";

type RGBA = [number, number, number, number];
type Coord2 = [number, number];

// ---- shared colour palette ------------------------------------------------
export const C = {
  water:    [56,  189, 248, 210] as RGBA,
  waterLo:  [14,  165, 233, 150] as RGBA,
  stp:      [6,   182, 212, 200] as RGBA,
  elecLine: [250, 204,  21, 200] as RGBA,
  elecHigh: [255, 100,  40, 220] as RGBA,
  elecMid:  [255, 180,   0, 210] as RGBA,
  elecLo:   [220, 220,  80, 190] as RGBA,
  plant:    { coal: [120, 80, 50, 220] as RGBA, hydro: [40, 140, 200, 220] as RGBA, solar: [250, 200, 0, 220] as RGBA, default: [160, 160, 160, 200] as RGBA },
  land:     [140, 180, 100, 180] as RGBA,
  building: { approve: [31, 157, 85, 230] as RGBA, conditional: [212, 136, 6, 230] as RGBA, reject: [214, 69, 69, 230] as RGBA, unknown: [100, 140, 180, 200] as RGBA },
  white60:  [255, 255, 255, 60] as RGBA,
  white160: [255, 255, 255, 160] as RGBA,
};

// ---- building layer (shared by all tabs) ----------------------------------

export function buildingLayer(opts: {
  coord:         Coord2;
  heightMetres:  number;
  radiusMetres:  number;
  colour:        RGBA;
}) {
  type Datum = { position: Coord2; height: number; colour: RGBA };
  const data: Datum[] = [{ position: opts.coord, height: opts.heightMetres, colour: opts.colour }];

  return new ColumnLayer<Datum>({
    id:             "dc-building",
    data,
    getPosition:    (d) => d.position,
    getElevation:   (d) => d.height,
    getFillColor:   (d) => d.colour,
    getLineColor:   C.white60,
    diskResolution: 6,
    radius:         opts.radiusMetres,
    extruded:       true,
    pickable:       false,
    updateTriggers: { getElevation: opts.heightMetres, getFillColor: opts.colour },
    transitions: {
      getElevation: { duration: 900, enter: () => [0] },
      getFillColor: { duration: 600 },
    },
  });
}

// ---- water impact layers --------------------------------------------------

type WaterFeat = { geometry: { type: "Point"; coordinates: Coord2 }; properties: Record<string, unknown> };

export function waterLayers(opts: {
  reservoirs: FeatureCollection | null;
  stp:        FeatureCollection | null;
}) {
  const layers = [];

  if (opts.reservoirs) {
    layers.push(
      new ScatterplotLayer<WaterFeat>({
        id:              "water-reservoirs",
        data:            opts.reservoirs.features as unknown as WaterFeat[],
        getPosition:     (f) => f.geometry.coordinates,
        getRadius:       900,
        getFillColor:    C.water,
        getLineColor:    C.waterLo,
        lineWidthMinPixels: 1.5,
        stroked:         true,
        pickable:        true,
      })
    );
  }

  if (opts.stp) {
    layers.push(
      new ScatterplotLayer<WaterFeat>({
        id:              "water-stp",
        data:            opts.stp.features as unknown as WaterFeat[],
        getPosition:     (f) => f.geometry.coordinates,
        getRadius:       650,
        getFillColor:    C.stp,
        getLineColor:    [8, 145, 178, 240] as RGBA,
        lineWidthMinPixels: 1,
        stroked:         true,
        pickable:        true,
      })
    );
  }

  return layers;
}

// ---- electricity impact layers -------------------------------------------

type ElecPointFeat = { geometry: { type: "Point"; coordinates: Coord2 }; properties: { kv?: number | null; source?: string | null; output_mw?: number | null } };
type ElecLineFeat  = { geometry: { type: "LineString"; coordinates: Coord2[] }; properties: { kv?: number | null } };

function lineColour(kv: number | null): RGBA {
  if (!kv)       return C.elecLo;
  if (kv >= 400) return C.elecHigh;
  if (kv >= 220) return C.elecMid;
  return C.elecLine;
}

function plantColour(source: string | null | undefined): RGBA {
  if (source === "coal")  return C.plant.coal;
  if (source === "hydro") return C.plant.hydro;
  if (source === "solar") return C.plant.solar;
  return C.plant.default;
}

export function electricityLayers(opts: {
  substations: FeatureCollection | null;
  powerLines:  FeatureCollection | null;
  powerPlants: FeatureCollection | null;
}) {
  const layers = [];

  if (opts.powerLines) {
    layers.push(
      new PathLayer<ElecLineFeat>({
        id:            "elec-lines",
        data:          opts.powerLines.features as unknown as ElecLineFeat[],
        getPath:       (f) => f.geometry.coordinates,
        getColor:      (f) => lineColour(f.properties.kv ?? null),
        getWidth:      (f) => { const kv = f.properties.kv; return !kv ? 1 : kv >= 400 ? 3 : kv >= 220 ? 2 : 1; },
        widthUnits:    "pixels",
        pickable:      true,
      })
    );
  }

  if (opts.substations) {
    layers.push(
      new ScatterplotLayer<ElecPointFeat>({
        id:              "elec-substations",
        data:            opts.substations.features as unknown as ElecPointFeat[],
        getPosition:     (f) => f.geometry.coordinates,
        getRadius:       700,
        getFillColor:    [250, 204, 21, 220] as RGBA,
        getLineColor:    [180, 130, 0, 240] as RGBA,
        lineWidthMinPixels: 1,
        stroked:         true,
        pickable:        true,
      })
    );
  }

  if (opts.powerPlants) {
    layers.push(
      new ScatterplotLayer<ElecPointFeat>({
        id:              "elec-plants",
        data:            opts.powerPlants.features as unknown as ElecPointFeat[],
        getPosition:     (f) => f.geometry.coordinates,
        getRadius:       (f) => { const mw = f.properties.output_mw; return mw ? Math.min(300 + Number(mw) * 0.6, 5000) : 700; },
        getFillColor:    (f) => plantColour(f.properties.source as string | null),
        getLineColor:    [60, 60, 60, 160] as RGBA,
        lineWidthMinPixels: 1,
        stroked:         true,
        pickable:        true,
        radiusUnits:     "meters",
      })
    );
  }

  return layers;
}

// ---- animated draw rings --------------------------------------------------

/** Rings that spread from the building to show water and power being drawn. Visual only, not to scale. */
export function drawRingLayers(opts: {
  coord: Coord2;
  baseRadiusM: number;
  phase: number;          // 0..1, advances while the map is open
  water: boolean;
  power: boolean;
}) {
  const rings = [
    ...(opts.water ? [{ id: "water", colour: [14, 165, 233] as const, offset: 0 }] : []),
    ...(opts.power ? [{ id: "power", colour: [245, 158, 11] as const, offset: 0.5 }] : []),
  ];
  return rings.map(({ id, colour, offset }) => {
    const t = (opts.phase + offset) % 1;
    return new ScatterplotLayer<{ position: Coord2 }>({
      id: `draw-ring-${id}`,
      data: [{ position: opts.coord }],
      getPosition: (d) => d.position,
      getRadius: opts.baseRadiusM * (0.8 + t * 1.8),
      filled: false,
      stroked: true,
      getLineColor: [colour[0], colour[1], colour[2], Math.round(235 * (1 - t))] as RGBA,
      lineWidthUnits: "pixels",
      getLineWidth: 3,
      pickable: false,
      updateTriggers: { getRadius: t, getLineColor: t },
    });
  });
}

// ---- district column (district view) ---------------------------------------

/** The proposal's district as a column: height and colour follow the resource pressure shown. */
export function districtPressureLayer(opts: {
  districts: FeatureCollection | null;
  regionId: string;
  pressure: number | null;
}) {
  if (!opts.districts) return [];
  const p = opts.pressure;
  const colour: RGBA = p == null ? [138, 149, 155, 170]
    : p >= 1 ? [214, 69, 69, 190] : p >= 0.8 ? [212, 136, 6, 190] : [31, 157, 85, 190];
  const mine = {
    ...opts.districts,
    features: opts.districts.features.filter((f) => f.properties.region_id === opts.regionId),
  };
  return [
    new GeoJsonLayer({
      id: "district-pressure",
      data: mine as never,
      extruded: true,
      getElevation: Math.min(p ?? 0.05, 3) * 3500,  // capped so the whole district stays in view
      getFillColor: colour,
      getLineColor: [255, 255, 255, 120],
      lineWidthMinPixels: 1,
      updateTriggers: { getElevation: p, getFillColor: p },
      transitions: { getElevation: { duration: 500, enter: () => [0] }, getFillColor: { duration: 400 } },
    }),
  ];
}

// ---- land impact layers ---------------------------------------------------

export function landLayers(opts: {
  sites:          FeatureCollection | null;
  industrialAreas:FeatureCollection | null;
  campusCoord:    Coord2;
  campusRadiusM:  number;  // radius driven by campus_ha from footprint; caller computes
}) {
  const layers = [];

  // Campus footprint ring — a ScatterplotLayer in unfilled stroke mode
  layers.push(
    new ScatterplotLayer({
      id:              "land-campus-ring",
      data:            [{ position: opts.campusCoord }],
      getPosition:     (d: { position: Coord2 }) => d.position,
      getRadius:       opts.campusRadiusM,
      getFillColor:    [0, 0, 0, 0] as RGBA,
      getLineColor:    [251, 191, 36, 255] as RGBA,
      lineWidthMinPixels: 2.5,
      stroked:         true,
      filled:          false,
      pickable:        false,
      updateTriggers:  { getRadius: opts.campusRadiusM },
      transitions:     { getRadius: { duration: 800 } },
    })
  );

  if (opts.industrialAreas) {
    layers.push(
      new ScatterplotLayer<{ geometry: { coordinates: Coord2 }; properties: Record<string, unknown> }>({
        id:              "land-industrial",
        data:            opts.industrialAreas.features as unknown as { geometry: { coordinates: Coord2 }; properties: Record<string, unknown> }[],
        getPosition:     (f) => f.geometry.coordinates,
        getRadius:       600,
        getFillColor:    C.land,
        getLineColor:    [100, 80, 60, 180] as RGBA,
        lineWidthMinPixels: 1,
        stroked:         true,
        pickable:        true,
      })
    );
  }

  if (opts.sites) {
    layers.push(
      new ScatterplotLayer<{ geometry: { coordinates: Coord2 }; properties: Record<string, unknown> }>({
        id:              "land-sites",
        data:            opts.sites.features as unknown as { geometry: { coordinates: Coord2 }; properties: Record<string, unknown> }[],
        getPosition:     (f) => f.geometry.coordinates,
        getRadius:       900,
        getFillColor:    [19, 150, 150, 200] as RGBA,
        getLineColor:    C.white160,
        lineWidthMinPixels: 1,
        stroked:         true,
        pickable:        true,
      })
    );
  }

  return layers;
}

// ---- environment impact layers -------------------------------------------
// Visualise carbon pressure as a GeoJSON extrusion of the district.

export function environmentLayers(opts: {
  districts:       FeatureCollection | null;
  regionId:        string;
  carbonT:         number | null;      // from footprint.carbon_t
  maxCarbonT:      number;             // scale ceiling (caller supplies constant)
}) {
  if (!opts.districts) return [];

  // Map carbon tonnes to a simple 0–1 fraction for colour/height.
  // Ceiling is caller-supplied; we do NOT calculate emissions here.
  const fraction = opts.carbonT != null ? Math.min(opts.carbonT / opts.maxCarbonT, 1) : 0;

  // one neutral highlight: there is no sourced scale that would justify "low" or "high" colours
  const highlight: RGBA = [19, 105, 106, 180];

  return [
    new GeoJsonLayer({
      id:          "env-districts",
      data:        opts.districts as never,
      extruded:    true,
      pickable:    true,
      getElevation:(f: { properties: { region_id: string } }) =>
        f.properties.region_id === opts.regionId
          ? Math.max(100, fraction * 8000)
          : 200,
      getFillColor:(f: { properties: { region_id: string } }) =>
        f.properties.region_id === opts.regionId
          ? highlight
          : [180, 180, 180, 60] as RGBA,
      getLineColor:[255, 255, 255, 40] as RGBA,
      lineWidthMinPixels: 1,
      updateTriggers: { getElevation: [opts.regionId, fraction], getFillColor: [opts.regionId, fraction] },
      transitions: {
        getElevation: { duration: 900, enter: () => [0] },
        getFillColor: { duration: 600 },
      },
    }),
  ];
}
