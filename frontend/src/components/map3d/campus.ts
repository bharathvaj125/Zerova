/**
 * campus.ts
 * A data-centre campus for the 3D view. The campus outline is to scale (from the proposal's land area);
 * the buildings are an illustration whose count follows the IT load and cooling type, with heights doubled.
 */
import type { Layer } from "@deck.gl/core";
import { ColumnLayer, PolygonLayer, TextLayer } from "@deck.gl/layers";
import type { Footprint, Proposal } from "../../types";

type Rgba = [number, number, number, number];
type Coord = [number, number];

const ON_TOP = { depthCompare: "always" } as const;

/** A point `east` and `north` metres from the origin. */
export function offset([lon, lat]: Coord, east: number, north: number): Coord {
  return [lon + east / (111_320 * Math.cos((lat * Math.PI) / 180)), lat + north / 111_320];
}

function rectangle(origin: Coord, east: number, north: number, width: number, depth: number): Coord[] {
  return [
    offset(origin, east - width / 2, north - depth / 2),
    offset(origin, east + width / 2, north - depth / 2),
    offset(origin, east + width / 2, north + depth / 2),
    offset(origin, east - width / 2, north + depth / 2),
  ];
}

/** Side of the campus drawn as a square of the proposal's area, in metres. */
export function campusSide(footprint: Footprint | null): number {
  return footprint ? Math.max(Math.sqrt(footprint.campus_ha * 10_000), 80) : 300;
}

interface Block { polygon: Coord[]; height: number; colour: Rgba }
interface Tank { position: Coord; radius: number; height: number; colour: Rgba }
interface Label { position: [number, number, number]; text: string }

const darker = ([r, g, b]: Rgba, by: number): Rgba => [Math.round(r * by), Math.round(g * by), Math.round(b * by), 255];

export function campusLayers({ coord, footprint, proposal, colour }: {
  coord: Coord;
  footprint: Footprint | null;
  proposal: Proposal;
  colour: Rgba;          // verdict colour (or timeline pressure colour) for the server halls
}): Layer[] {
  const side = campusSide(footprint);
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
    const width = (zoneWidth / columns) * 0.82;
    const depth = (zoneDepth / rows) * 0.68;
    const east = -side * 0.4 + (zoneWidth / columns) * (column + 0.5);
    const north = side * 0.42 - (zoneDepth / rows) * (row + 0.5);
    halls.push({ polygon: rectangle(coord, east, north, width, depth), height: 34, colour });
    // roof plant, so the hall reads as a building and not a flat tile
    halls.push({ polygon: rectangle(coord, east, north, width * 0.8, depth * 0.3), height: 42, colour: darker(colour, 0.78) });
  }

  // cooling: tall towers where water is evaporated, low chiller rows for air and closed-loop liquid
  const evaporates = proposal.wue >= 0.5;
  const units = Math.min(Math.max(Math.ceil(proposal.it_mw / 12), 2), 8);
  for (let i = 0; i < units; i += 1) {
    const east = side * (0.27 + 0.14 * (i % 2));
    const north = side * (0.4 - 0.11 * Math.floor(i / 2));
    if (evaporates) {
      tanks.push({ position: offset(coord, east, north), radius: side * 0.042, height: 30, colour: [226, 232, 240, 255] });
    } else {
      equipment.push({ polygon: rectangle(coord, east, north, side * 0.1, side * 0.07), height: 12, colour: [203, 213, 225, 255] });
    }
  }

  // substation yard: transformers inside a flat compound
  equipment.push({ polygon: rectangle(coord, side * 0.32, -side * 0.29, side * 0.26, side * 0.24), height: 2, colour: [253, 230, 138, 255] });
  for (const [dx, dy] of [[-0.06, 0.05], [0.06, 0.05], [-0.06, -0.05], [0.06, -0.05]]) {
    equipment.push({ polygon: rectangle(coord, side * (0.32 + dx), -side * (0.29 - dy), side * 0.06, side * 0.045), height: 20, colour: [217, 119, 6, 255] });
  }
  // water tank, only when the design uses water on site
  if ((footprint?.site_water_mld ?? 0) > 0.001) {
    tanks.push({ position: offset(coord, side * 0.33, -side * 0.02), radius: side * 0.065, height: 16, colour: [56, 189, 248, 255] });
  }

  const number = (v: number, digits = 1) => v.toLocaleString(undefined, { maximumFractionDigits: digits });
  const labels: Label[] = footprint ? [
    { position: [...offset(coord, -side * 0.22, side * 0.34), 95], text: `Server halls\n${number(proposal.it_mw)} MW IT` },
    { position: [...offset(coord, side * 0.45, -side * 0.62), 30], text: `Substation\n${number(footprint.peak_mw)} MW peak` },
    { position: [...offset(coord, side * 0.42, side * 0.3), 90], text: `Cooling and water\n${number(footprint.site_water_mld, 3)} MLD` },
  ] : [];

  return [
    new PolygonLayer<{ polygon: Coord[] }>({
      id: "campus-ground",
      data: [{ polygon: rectangle(coord, 0, 0, side, side) }],
      getPolygon: (d) => d.polygon,
      getFillColor: [187, 222, 196, 200],
      getLineColor: [19, 105, 106, 255],
      lineWidthUnits: "pixels",
      getLineWidth: 2.5,
      stroked: true,
      updateTriggers: { getPolygon: side },
    }),
    new PolygonLayer<Block>({
      id: "campus-blocks",
      data: [...halls, ...equipment],
      getPolygon: (d) => d.polygon,
      getFillColor: (d) => d.colour,
      getLineColor: [51, 65, 85, 120],
      extruded: true,
      wireframe: true,
      getElevation: (d) => d.height,
      material: { ambient: 0.55, diffuse: 0.65, shininess: 24, specularColor: [60, 60, 60] },
    }),
    new ColumnLayer<Tank>({
      id: "campus-tanks",
      data: tanks,
      getPosition: (d) => d.position,
      getFillColor: (d) => d.colour,
      getElevation: (d) => d.height,
      radius: tanks[0]?.radius ?? 10,
      radiusUnits: "meters",
      diskResolution: 20,
      extruded: true,
    }),
    new TextLayer<Label>({
      id: "campus-labels",
      data: labels,
      getPosition: (d) => d.position,
      getText: (d) => d.text,
      getSize: 12,
      fontWeight: 700,
      getColor: [15, 23, 42, 255],
      background: true,
      getBackgroundColor: [255, 255, 255, 236],
      backgroundPadding: [7, 4],
      getBorderColor: [19, 105, 106, 120],
      getBorderWidth: 1,
      billboard: true,
      parameters: ON_TOP,
    }),
  ];
}
