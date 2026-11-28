/**
 * ImpactLayers.ts
 * Verdict colours, the animated draw rings and the district column used by the authority simulator.
 */
import { GeoJsonLayer, ScatterplotLayer } from "@deck.gl/layers";
import type { FeatureCollection } from "../../types";

type RGBA = [number, number, number, number];
type Coord2 = [number, number];

export const C = {
  building: {
    approve: [31, 157, 85, 255] as RGBA, conditional: [212, 136, 6, 255] as RGBA,
    reject: [214, 69, 69, 255] as RGBA, unknown: [100, 140, 180, 255] as RGBA,
  },
};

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
