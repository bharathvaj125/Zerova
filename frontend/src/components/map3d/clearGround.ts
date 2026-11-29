/**
 * Finds ground near a site where the campus drawing covers no building, road, rail or water shown on the
 * background map. It only moves the drawing: it says nothing about who owns that ground or whether it can be
 * built on, and the map can miss things.
 */
type Coord = [number, number];
type Point = [number, number]; // metres east and north of the site

export type Obstacle = "buildings" | "roads" | "water";

interface Shape {
  kind: Obstacle;
  /** closed rings for areas, open paths for lines */
  paths: Point[][];
  area: boolean;
  /** extra clearance in metres: half the drawn width of a road or stream */
  pad: number;
  box: [number, number, number, number];
}

export interface Rect { centre: Point; width: number; height: number; angle: number }

/** What the map's vector tiles return: only the fields used here. */
export interface TileFeature {
  geometry: { type: string; coordinates?: unknown };
  properties: Record<string, unknown> | null;
}

const ROAD_HALF_WIDTH: Record<string, number> = {
  motorway: 16, trunk: 14, primary: 12, secondary: 10, tertiary: 8, minor: 5, service: 3, rail: 6, transit: 6,
};
const CLEARANCE = 6;

export function metresFrom([lon0, lat0]: Coord) {
  const east = 111_320 * Math.cos((lat0 * Math.PI) / 180);
  return {
    toMetres: ([lon, lat]: number[]): Point => [(lon - lon0) * east, (lat - lat0) * 111_320],
    toCoord: ([x, y]: Point): Coord => [lon0 + x / east, lat0 + y / 111_320],
  };
}

export function obstacleShapes(layers: Record<"building" | "water" | "waterway" | "transportation", TileFeature[]>, site: Coord): Shape[] {
  const { toMetres } = metresFrom(site);
  const out: Shape[] = [];
  const add = (kind: Obstacle, paths: number[][][], area: boolean, pad: number) => {
    const moved = paths.map((path) => path.map(toMetres));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const path of moved) for (const [x, y] of path) {
      minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
    // anything far from the site cannot matter
    if (minX > 4000 || maxX < -4000 || minY > 4000 || maxY < -4000) return;
    out.push({ kind, paths: moved, area, pad: pad + CLEARANCE, box: [minX, minY, maxX, maxY] });
  };
  const each = (feature: TileFeature, kind: Obstacle, linePad: number) => {
    const { type, coordinates } = feature.geometry;
    if (type === "Polygon") add(kind, coordinates as number[][][], true, 0);
    else if (type === "MultiPolygon") for (const polygon of coordinates as number[][][][]) add(kind, polygon, true, 0);
    else if (type === "LineString") add(kind, [coordinates as number[][]], false, linePad);
    else if (type === "MultiLineString") for (const path of coordinates as number[][][]) add(kind, [path], false, linePad);
  };
  for (const f of layers.building) each(f, "buildings", 0);
  for (const f of layers.water) each(f, "water", 0);
  for (const f of layers.waterway) if (f.properties?.brunnel !== "tunnel") each(f, "water", f.properties?.class === "river" ? 12 : 4);
  for (const f of layers.transportation) {
    const width = ROAD_HALF_WIDTH[String(f.properties?.class)];
    if (width !== undefined && f.properties?.brunnel !== "tunnel" && f.geometry.type.endsWith("LineString")) each(f, "roads", width);
  }
  return out;
}

/** Does the segment touch the box centred on the origin? (Liang-Barsky) */
function segmentHitsBox([ax, ay]: Point, [bx, by]: Point, halfW: number, halfH: number) {
  let from = 0, to = 1;
  const dx = bx - ax, dy = by - ay;
  for (const [p, q] of [[-dx, ax + halfW], [dx, halfW - ax], [-dy, ay + halfH], [dy, halfH - ay]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) from = Math.max(from, t);
    else to = Math.min(to, t);
    if (from > to) return false;
  }
  return true;
}

/** Even-odd test over all rings, so a courtyard or an island counts as outside. */
function insideRings(rings: Point[][], [x, y]: Point) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

function touches(shape: Shape, rect: Rect) {
  const halfW = rect.width / 2 + shape.pad, halfH = rect.height / 2 + shape.pad;
  const reach = Math.hypot(halfW, halfH);
  const [cx, cy] = rect.centre;
  const [minX, minY, maxX, maxY] = shape.box;
  if (minX > cx + reach || maxX < cx - reach || minY > cy + reach || maxY < cy - reach) return false;
  const cos = Math.cos(-rect.angle), sin = Math.sin(-rect.angle);
  const local = ([x, y]: Point): Point => [(x - cx) * cos - (y - cy) * sin, (x - cx) * sin + (y - cy) * cos];
  for (const path of shape.paths) {
    for (let i = 1; i < path.length; i++) if (segmentHitsBox(local(path[i - 1]), local(path[i]), halfW, halfH)) return true;
  }
  // no edge crosses the box, so the box is either wholly inside the area or wholly outside it
  return shape.area && insideRings(shape.paths, rect.centre);
}

export function covered(shapes: Shape[], rect: Rect): Obstacle[] {
  const kinds = new Set<Obstacle>();
  for (const shape of shapes) if (!kinds.has(shape.kind) && touches(shape, rect)) kinds.add(shape.kind);
  return [...kinds];
}

export function corners({ centre: [cx, cy], width, height, angle }: Rect): Point[] {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const x = (sx * width) / 2, y = (sy * height) / 2;
    return [cx + x * cos - y * sin, cy + x * sin + y * cos];
  });
}

/**
 * The nearest placement that covers nothing. `visible` limits the search to ground whose map tiles are loaded
 * (what is on screen): ground that has not been loaded would look empty.
 */
export function nearestClear(shapes: Shape[], size: { width: number; height: number }, angle: number,
  visible: (corner: Point) => boolean, maxMetres = 900, step = 30): Rect | null {
  const candidates: Point[] = [];
  for (let x = -maxMetres; x <= maxMetres; x += step) {
    for (let y = -maxMetres; y <= maxMetres; y += step) if (Math.hypot(x, y) <= maxMetres) candidates.push([x, y]);
  }
  candidates.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const angles = [angle, angle + Math.PI / 2, 0];
  for (const centre of candidates) {
    for (const turn of angles) {
      const rect = { centre, ...size, angle: turn };
      if (corners(rect).every(visible) && !shapes.some((s) => touches(s, rect))) return rect;
    }
  }
  return null;
}
