/**
 * campus.ts
 * A data-centre campus for the 3D view. The campus area is to scale (from the proposal's land area);
 * its true shape is not known, so it is drawn as a rectangle, turned so the substation yard faces the
 * nearest mapped substation. Buildings are an illustration: their floor area follows the IT load (and goes
 * to more storeys when the land is too small), cooling follows the cooling type, heights are exaggerated.
 */
import type { Layer } from "@deck.gl/core";
import { ColumnLayer, PolygonLayer } from "@deck.gl/layers";
import type { Footprint, Proposal } from "../../types";

type Rgba = [number, number, number, number];
type Coord = [number, number];

/** A point `east` and `north` metres from the origin. */
export function offset([lon, lat]: Coord, east: number, north: number): Coord {
  return [lon + east / (111_320 * Math.cos((lat * Math.PI) / 180)), lat + north / 111_320];
}

/** Assumed building floor area for each MW of IT load. Used only to size the drawing. */
export const HALL_M2_PER_MW = 400;
const PITCH_M2 = 105 * 68;
/** Share of the campus the halls can cover on one storey in this layout. */
const HALL_COVER = 0.58 * 0.84 * 0.82 * 0.68;
export const STRETCH = 1.2; // drawn a little longer than it is wide, with the same area
const YARD = { east: 0.32, north: -0.29 };

/** Measures behind the drawing, shown beside the map. */
export function campusFacts(footprint: Footprint | null, itMw: number) {
  const side = campusSide(footprint);
  const hallM2 = itMw * HALL_M2_PER_MW;
  const crowding = hallM2 / (side * side * HALL_COVER);
  return {
    length: Math.round(side * STRETCH),
    width: Math.round(side / STRETCH),
    pitches: (side * side) / PITCH_M2,
    hallM2: Math.round(hallM2),
    floors: Math.max(1, Math.ceil(crowding - 0.001)),
    crowding,
  };
}

/** Angle that turns the layout so the substation yard points at `target`. Zero (north up) without one. */
export function campusAngle(coord: Coord, target: Coord | null): number {
  if (!target) return 0;
  const east = (target[0] - coord[0]) * Math.cos((coord[1] * Math.PI) / 180);
  const north = target[1] - coord[1];
  return Math.atan2(north, east) - Math.atan2(YARD.north / STRETCH, YARD.east * STRETCH);
}

/** Side of the campus drawn as a square of the proposal's area, in metres. */
export function campusSide(footprint: Footprint | null): number {
  return footprint ? Math.max(Math.sqrt(footprint.campus_ha * 10_000), 80) : 300;
}

interface Block { polygon: Coord[]; height: number; colour: Rgba }
interface Tank { position: Coord; radius: number; height: number; colour: Rgba }

const darker = ([r, g, b]: Rgba, by: number): Rgba => [Math.round(r * by), Math.round(g * by), Math.round(b * by), 255];

export function campusLayers({ coord, footprint, proposal, colour, angle = 0 }: {
  coord: Coord;
  footprint: Footprint | null;
  proposal: Proposal;
  colour: Rgba;          // verdict colour (or timeline pressure colour) for the server halls
  angle?: number;
}): Layer[] {
  const side = campusSide(footprint);
  const facts = campusFacts(footprint, proposal.it_mw);
  const at = (east: number, north: number): Coord => {
    const x = east * STRETCH;
    const y = north / STRETCH;
    return offset(coord, x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle));
  };
  const rectangle = (east: number, north: number, width: number, depth: number): Coord[] => [
    at(east - width / 2, north - depth / 2),
    at(east + width / 2, north - depth / 2),
    at(east + width / 2, north + depth / 2),
    at(east - width / 2, north + depth / 2),
  ];
  // hall footprint follows the IT load; once the ground is full the halls get taller instead
  const fill = Math.max(Math.sqrt(Math.min(facts.crowding, 1)), 0.4);
  const hallHeight = 20 * Math.min(facts.floors, 5);
  const halls: Block[] = [];
  const equipment: Block[] = [];
  const tanks: Tank[] = [];

  // server halls: one for every 15 MW of IT load, in one or two columns on the western part of the campus
  const hallCount = Math.min(Math.max(Math.ceil(proposal.it_mw / 15), 1), 8);
  const columns = hallCount > 3 ? 2 : 1;
  const rows = Math.ceil(hallCount / columns);
  const zoneWidth = side * 0.58;
  const zoneDepth = side * 0.84;
  for (let i = 0; i < hallCount; i += 1) {
    const column = i % columns;
    const row = Math.floor(i / columns);
    const width = (zoneWidth / columns) * 0.82 * fill;
    const depth = (zoneDepth / rows) * 0.68 * fill;
    const east = -side * 0.4 + (zoneWidth / columns) * (column + 0.5);
    const north = side * 0.42 - (zoneDepth / rows) * (row + 0.5);
    halls.push({ polygon: rectangle(east, north, width, depth), height: hallHeight, colour });
    // roof plant, so the hall reads as a building and not a flat tile
    halls.push({ polygon: rectangle(east, north, width * 0.8, depth * 0.3), height: hallHeight + 8, colour: darker(colour, 0.78) });
  }

  // cooling: tall towers where water is evaporated, low chiller rows for air and closed-loop liquid
  const evaporates = proposal.wue >= 0.5;
  const units = Math.min(Math.max(Math.ceil(proposal.it_mw / 12), 2), 8);
  for (let i = 0; i < units; i += 1) {
    const east = side * (0.27 + 0.14 * (i % 2));
    const north = side * (0.4 - 0.11 * Math.floor(i / 2));
    if (evaporates) {
      tanks.push({ position: at(east, north), radius: side * 0.042, height: 30, colour: [226, 232, 240, 255] });
    } else {
      equipment.push({ polygon: rectangle(east, north, side * 0.1, side * 0.07), height: 12, colour: [203, 213, 225, 255] });
    }
  }

  // substation yard: transformers inside a flat compound
  equipment.push({ polygon: rectangle(side * YARD.east, side * YARD.north, side * 0.26, side * 0.24), height: 2, colour: [253, 230, 138, 255] });
  for (const [dx, dy] of [[-0.06, 0.05], [0.06, 0.05], [-0.06, -0.05], [0.06, -0.05]]) {
    equipment.push({ polygon: rectangle(side * (YARD.east + dx), side * (YARD.north + dy), side * 0.06, side * 0.045), height: 20, colour: [217, 119, 6, 255] });
  }
  // water tank, only when the design uses water on site
  if ((footprint?.site_water_mld ?? 0) > 0.001) {
    tanks.push({ position: at(side * 0.33, -side * 0.02), radius: side * 0.065, height: 16, colour: [56, 189, 248, 255] });
  }

  const PAD_HEIGHT = 1.5;

  return [
    new PolygonLayer<{ polygon: Coord[] }>({
      id: "campus-ground",
      data: [{ polygon: rectangle(0, 0, side, side) }],
      getPolygon: (d) => d.polygon,
      // Solid opaque site pad cleanly covers underlying map roads inside the campus boundary
      getFillColor: [212, 236, 220, 255],
      getLineColor: [15, 122, 79, 255],
      lineWidthUnits: "pixels",
      getLineWidth: 2.5,
      stroked: true,
      extruded: true,
      getElevation: PAD_HEIGHT,
      updateTriggers: { getPolygon: [side, angle] },
    }),
    // one football pitch (105 x 68 m) beside the campus, to compare sizes by eye
    new PolygonLayer<{ polygon: Coord[] }>({
      id: "campus-pitch",
      data: [{ polygon: [[-52, -34], [53, -34], [53, 34], [-52, 34]].map(([x, y]) => offset(coord, x, y - side * 0.82 - 80)) }],
      getPolygon: (d) => d.polygon,
      getFillColor: [22, 163, 74, 225],
      getLineColor: [255, 255, 255, 255],
      lineWidthUnits: "pixels",
      getLineWidth: 2,
      stroked: true,
      extruded: true,
      getElevation: 0.8,
      updateTriggers: { getPolygon: side },
    }),
    new PolygonLayer<Block>({
      id: "campus-blocks",
      data: [...halls, ...equipment],
      getPolygon: (d) => d.polygon,
      getFillColor: (d) => d.colour,
      getLineColor: [51, 65, 85, 140],
      extruded: true,
      wireframe: true,
      getElevation: (d) => d.height + PAD_HEIGHT,
      material: { ambient: 0.55, diffuse: 0.65, shininess: 24, specularColor: [60, 60, 60] },
    }),
    new ColumnLayer<Tank>({
      id: "campus-tanks",
      data: tanks,
      getPosition: (d) => d.position,
      getFillColor: (d) => d.colour,
      getElevation: (d) => d.height + PAD_HEIGHT,
      radius: tanks[0]?.radius ?? 10,
      radiusUnits: "meters",
      diskResolution: 20,
      extruded: true,
    }),
  ];
}
