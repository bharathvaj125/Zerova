/**
 * ImpactOverlay.tsx
 * The 3D map of the authority simulator, with three views:
 *   campus      - the proposed data centre on its land
 *   connections - where its power and water would come from
 *   district    - what it does to the district's tightest limit
 * All data is passed in as props: no API calls here.
 */
import { useTheme } from "../../lib/theme";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DeckGL from "@deck.gl/react";
import { FlyToInterpolator, WebMercatorViewport, type Layer, type MapViewState } from "@deck.gl/core";
import { PathLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import Map, { type MapRef } from "react-map-gl/maplibre";
import type { FeatureCollection, Footprint, NearbyFeature, Proposal, Verdict } from "../../types";
import { STRETCH, campusAngle, campusFacts, campusLayers, campusSide } from "./campus";
import { covered, metresFrom, nearestClear, obstacleShapes, type Obstacle, type Rect, type TileFeature } from "./clearGround";
import { CONNECTION_STYLE } from "./explore/config";
import { C, districtPressureLayer, drawRingLayers } from "./ImpactLayers";

export type ImpactTab = "overview" | "water" | "electricity" | "land" | "environment";
export type ViewMode = "campus" | "connections" | "district";

const BASEMAP = "https://tiles.openfreemap.org/styles/liberty";
const DARK_BASEMAP = "https://tiles.openfreemap.org/styles/dark";
/** Features further than this are named in the list but left out of the camera framing. */
const FRAME_WITHIN_KM = 40;

type Coord2 = [number, number];

export interface ImpactOverlayProps {
  coord: Coord2;
  proposal: Proposal;
  footprint: Footprint | null;
  verdict: Verdict;
  projPressure: number | null;      // non-null while the timeline is in use
  mode: ViewMode;
  activeTab: ImpactTab;
  regionId: string;
  districts: FeatureCollection | null;
  districtPressure: number | null;
  /** Shown on the district column, for example "Rangareddy: Freshwater 113% of limit". */
  districtLabel: string;
  connections: NearbyFeature[];
}

/** The connections that matter for the chosen tab. */
export function connectionsFor(tab: ImpactTab, features: NearbyFeature[]): NearbyFeature[] {
  const wanted: NearbyFeature["kind"][] = tab === "water" ? ["reservoir", "stp"]
    : tab === "electricity" ? ["substation", "power_plant"]
      : ["substation", "reservoir", "stp"];
  return features.filter((f) => wanted.includes(f.kind));
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 0..1 repeating clock for rings and flow dots; stays still when the visitor prefers reduced motion. */
function useClock(running: boolean): number {
  const [phase, setPhase] = useState(0.35);
  useEffect(() => {
    if (!running || reducedMotion()) return;
    const timer = window.setInterval(() => setPhase((p) => (p + 0.025) % 1), 80);
    return () => window.clearInterval(timer);
  }, [running]);
  return phase;
}

interface Placement {
  key: string;
  status: "checking" | "clear" | "moved" | "none" | "unchecked";
  rect?: Rect;
  /** what the outline covers on the site point itself */
  over?: Obstacle[];
  movedM?: number;
  pitchClear?: boolean;
}

function placementText(placed: Placement, atSite: boolean): string {
  const over = placed.over?.length ? `mapped ${placed.over.join(", ").replace(/, ([^,]*)$/, " and $1")}` : "";
  if (placed.status === "checking") return "Checking the map for buildings, roads and water. Showing the outline only.";
  if (placed.status === "unchecked") return "The map could not be checked here, so only the outline is shown.";
  if (placed.status === "none") return `No open space of this size was found nearby on screen${over ? `: on the site point it would cover ${over}` : ""}. Showing the outline only.`;
  if (atSite) return over ? `The outline on the site point covers ${over}.` : "The outline on the site point covers no mapped building, road or water.";
  const clear = "covering no building, road or water shown on this map, which can miss some";
  if (placed.status === "clear") return `The drawing is on the site point, ${clear}.`;
  return `The drawing is moved ${placed.movedM} m from the site point to ground ${clear}. Scores still use the site point.`;
}

export default function ImpactOverlay(props: ImpactOverlayProps) {
  const { dark } = useTheme();
  const { coord, proposal, footprint, verdict, projPressure, mode, activeTab, regionId } = props;
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapRef | null>(null);
  // where the campus can be drawn without covering anything on the map; atSite shows its outline on the site point
  const [placement, setPlacement] = useState<Placement>({ key: "", status: "checking" });
  const [atSite, setAtSite] = useState(false);
  const side = campusSide(footprint);

  const shown = useMemo(() => connectionsFor(activeTab, props.connections), [activeTab, props.connections]);
  const substation = props.connections.find((f) => f.kind === "substation") ?? null;
  const angle = campusAngle(coord, substation ? [substation.lon, substation.lat] : null);
  const facts = campusFacts(footprint, proposal.it_mw);

  // --- placement ---
  const placeKey = mode === "campus" && footprint ? [coord[0], coord[1], Math.round(side), Math.round(angle * 100)].join("|") : "";
  const placed: Placement = placement.key === placeKey ? placement : { key: placeKey, status: "checking" };
  const onOpenGround = !atSite && (placed.status === "clear" || placed.status === "moved") && placed.rect !== undefined;
  const drawCoord: Coord2 = onOpenGround ? metresFrom(coord).toCoord(placed.rect!.centre) : coord;
  const drawAngle = onOpenGround ? placed.rect!.angle : angle;

  useEffect(() => {
    setAtSite(false);
    if (!placeKey) return;
    let tries = 0;
    let lastView = "";
    const finish = (result: Omit<Placement, "key">) => {
      window.clearInterval(timer);
      setPlacement({ key: placeKey, ...result });
    };
    const timer = window.setInterval(() => {
      tries += 1;
      if (tries > 60) return finish({ status: "unchecked" });
      const map = mapRef.current?.getMap();
      if (!map) return;
      // wait for the camera to stop moving and for the tiles under it to arrive
      const view = `${map.getCenter().toArray().join()}|${map.getZoom()}`;
      if (map.isMoving() || (lastView && view !== lastView)) {
        lastView = view;
        return;
      }
      lastView = view;
      // the map starts at a default 300 x 150 before it is laid out; what is "on screen" is wrong until it fits its box
      const frameSize = box.current?.getBoundingClientRect();
      const mapSize = map.getContainer();
      if (!frameSize || Math.abs(mapSize.clientWidth - frameSize.width) > 4 || Math.abs(mapSize.clientHeight - frameSize.height) > 4
        || Math.abs(map.getCanvas().clientWidth - frameSize.width) > 4) {
        map.resize();
        lastView = "";
        return;
      }
      if (!map.getSource("openmaptiles") || !map.areTilesLoaded() || map.getZoom() < 13.5) return;
      const read = (sourceLayer: string) => map.querySourceFeatures("openmaptiles", { sourceLayer }) as unknown as TileFeature[];
      const tiles = { building: read("building"), water: read("water"), waterway: read("waterway"), transportation: read("transportation") };
      // no roads at all means the map data is not there to check against
      if (!tiles.transportation.length) return;
      const shapes = obstacleShapes(tiles, coord);
      const size = { width: side * STRETCH, height: side / STRETCH };
      const { clientWidth: wide, clientHeight: high } = map.getContainer();
      const { toCoord } = metresFrom(coord);
      // only ground that is on screen has been loaded; also keep clear of the two text boxes
      const visible = (corner: [number, number]) => {
        const { x, y } = map.project(toCoord(corner));
        const underText = wide > 640 && x < 340 && (y > high - 115 || y < 110);
        return x > wide * 0.03 && x < wide * 0.97 && y > high * 0.04 && y < high * 0.96 && !underText;
      };
      const over = covered(shapes, { centre: [0, 0], ...size, angle });
      const rect = nearestClear(shapes, size, angle, visible);
      if (!rect) {
        // pull back once and search a wider area; buildings are only in the tiles from zoom 14
        if (map.getZoom() > 14.3) {
          lastView = "";
          setViewState((v) => ({ ...v, zoom: Math.max(v.zoom - 0.9, 14.1), transitionDuration: 0 }));
          return;
        }
        return finish({ status: "none", over });
      }
      const movedM = Math.round(Math.hypot(...rect.centre) / 10) * 10;
      const pitch = { centre: [rect.centre[0], rect.centre[1] - side * 0.82 - 80] as [number, number], width: 105, height: 68, angle: 0 };
      finish({ status: movedM < 20 ? "clear" : "moved", rect, over, movedM, pitchClear: covered(shapes, pitch).length === 0 });
    }, 180);
    return () => window.clearInterval(timer);
  }, [placeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- camera ---
  const homeView = useCallback((): Partial<MapViewState> => {
    const size = box.current?.getBoundingClientRect();
    const width = size?.width || 700;
    const height = size?.height || 480;
    if (mode === "district") {
      return { longitude: coord[0], latitude: coord[1], zoom: 7.9, pitch: 45, bearing: 0 };
    }
    if (mode === "connections") {
      const points: Coord2[] = [coord, ...shown.filter((f) => f.km <= FRAME_WITHIN_KM).map((f): Coord2 => [f.lon, f.lat])];
      if (points.length > 1) {
        const lons = points.map((p) => p[0]);
        const lats = points.map((p) => p[1]);
        const fitted = new WebMercatorViewport({ width, height }).fitBounds(
          [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]],
          // wide side margins: the labels sit beside the end points
          { padding: { left: Math.min(200, width * 0.27), right: Math.min(200, width * 0.27), top: Math.min(80, height / 5), bottom: Math.min(110, height / 4) } },
        );
        return { longitude: fitted.longitude, latitude: fitted.latitude, zoom: Math.min(fitted.zoom, 13.5), pitch: 35, bearing: 0 };
      }
      return { longitude: coord[0], latitude: coord[1], zoom: 12, pitch: 35, bearing: 0 };
    }
    // campus: frame wide enough on the first shot so nearby clear ground is already in view
    const metresPerPixel = Math.max(side * 1.55, 720) / (Math.min(width, height) * 0.65);
    const zoom = Math.log2((156_543.03 * Math.cos((coord[1] * Math.PI) / 180)) / metresPerPixel) - 1;
    return { longitude: coord[0], latitude: coord[1], zoom: Math.min(Math.max(zoom, 12.5), 16.5), pitch: 52, bearing: -18 };
  }, [mode, coord, shown, side]);

  const [viewState, setViewState] = useState<MapViewState>(() => ({ longitude: coord[0], latitude: coord[1], zoom: 15.5, pitch: 55, bearing: -25 }));
  const frame = useCallback((animate: boolean) => {
    setViewState((v) => ({
      longitude: v.longitude, latitude: v.latitude, zoom: v.zoom, pitch: v.pitch, bearing: v.bearing, ...homeView(),
      ...(animate && !reducedMotion() ? { transitionDuration: 900, transitionInterpolator: new FlyToInterpolator() } : {}),
    } as MapViewState));
  }, [homeView]);

  // Reframe when the place, view, campus size or the set of lines changes. Only a change of view is
  // animated: a move made while the map is still starting up would be lost part-way.
  const lastMode = useRef<ViewMode | null>(null);
  useEffect(() => {
    const switched = lastMode.current !== null && lastMode.current !== mode;
    lastMode.current = mode;
    frame(switched);
  }, [coord[0], coord[1], mode, side, shown.map((f) => f.kind).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- colours ---
  const colour = projPressure != null
    ? (projPressure >= 1 ? C.building.reject : projPressure >= 0.8 ? C.building.conditional : C.building.approve)
    : verdict === "approve" ? C.building.approve
      : verdict === "conditional" ? C.building.conditional
        : verdict === "reject" ? C.building.reject
          : C.building.unknown;

  const phase = useClock(mode !== "district");

  // Rebuilt only when their own inputs change: the clock ticks many times a second.
  const campus = useMemo<Layer[]>(
    () => {
      if (mode !== "campus") return [];
      const drawn = campusLayers({ coord: drawCoord, footprint, proposal, angle: drawAngle, colour: [colour[0], colour[1], colour[2], 255] });
      if (!onOpenGround) {
        // just the campus edge, flat and empty, so whatever is under it can be seen
        return drawn.filter((layer) => layer.id === "campus-ground")
          .map((layer) => layer.clone({ id: "campus-outline", extruded: false, filled: false, getLineWidth: 4 } as never));
      }
      const solid = drawn.filter((layer) => layer.id !== "campus-pitch" || placed.pitchClear);
      if (placed.status !== "moved") return solid;
      return [
        ...solid,
        new PathLayer<{ path: Coord2[] }>({
          id: "campus-moved-line", data: [{ path: [coord, drawCoord] }], getPath: (d) => d.path,
          getColor: [217, 119, 6, 255], getWidth: 2.5, widthUnits: "pixels", parameters: { depthCompare: "always" },
        }),
        new ScatterplotLayer<{ position: Coord2 }>({
          id: "campus-site-point", data: [{ position: coord }], getPosition: (d) => d.position, radiusUnits: "pixels", getRadius: 7,
          getFillColor: [217, 119, 6, 255], stroked: true, getLineColor: [255, 255, 255, 255], lineWidthUnits: "pixels",
          getLineWidth: 3, parameters: { depthCompare: "always" },
        }),
        new TextLayer<{ position: Coord2 }>({
          id: "campus-site-label", data: [{ position: coord }], getPosition: (d) => d.position, getText: () => "Site point",
          getSize: 12, fontWeight: 700, getPixelOffset: [0, 18], getColor: [15, 23, 42, 255], background: true,
          getBackgroundColor: [255, 255, 255, 235], backgroundPadding: [5, 3], billboard: true, parameters: { depthCompare: "always" },
        }),
      ];
    },
    [mode, coord[0], coord[1], drawCoord[0], drawCoord[1], drawAngle, onOpenGround, placed.status, placed.pitchClear, footprint, proposal, colour], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const district = useMemo<Layer[]>(
    () => (mode !== "district" ? [] : [
      ...districtPressureLayer({ districts: props.districts, regionId, pressure: props.districtPressure }),
      new TextLayer<{ position: [number, number, number]; text: string }>({
        id: "district-label",
        data: [{ position: [coord[0], coord[1], Math.min(props.districtPressure ?? 0.05, 3) * 3500 + 800], text: props.districtLabel }],
        getPosition: (d) => d.position,
        getText: (d) => d.text,
        getSize: 14,
        fontWeight: 700,
        getColor: [15, 23, 42, 255],
        background: true,
        getBackgroundColor: [255, 255, 255, 238],
        backgroundPadding: [9, 6],
        getBorderColor: [15, 23, 42, 80],
        getBorderWidth: 1,
        billboard: true,
        parameters: { depthCompare: "always" },
        updateTriggers: { getText: props.districtLabel, getPosition: props.districtPressure },
      }),
    ]),
    [mode, props.districts, regionId, props.districtPressure, props.districtLabel, coord[0], coord[1]], // eslint-disable-line react-hooks/exhaustive-deps
  );

  let layers: Layer[] = district;

  if (mode === "campus") {
    layers = [
      ...drawRingLayers({
        coord: drawCoord, baseRadiusM: side * 0.62, phase,
        water: activeTab !== "electricity", power: activeTab !== "water",
      }),
      ...campus,
    ];
  }

  if (mode === "connections") {
    const onTop = { depthCompare: "always" } as const;
    const power = (kind: NearbyFeature["kind"]) => kind === "substation" || kind === "power_plant";
    // dots travel towards the data centre along each line, showing what it would draw
    const flow = shown.flatMap((f) => [0, 0.33, 0.66].map((step) => {
      const t = (phase + step) % 1;
      return { kind: f.kind, position: [f.lon + (coord[0] - f.lon) * t, f.lat + (coord[1] - f.lat) * t] as Coord2 };
    }));
    layers = [
      new PathLayer<NearbyFeature>({
        id: "sim-lines", data: shown, getPath: (f) => [[f.lon, f.lat], coord],
        getColor: (f) => CONNECTION_STYLE[f.kind].colour, getWidth: 3.5, widthUnits: "pixels", capRounded: true, parameters: onTop,
      }),
      new ScatterplotLayer<{ kind: NearbyFeature["kind"]; position: Coord2 }>({
        id: "sim-flow", data: flow, getPosition: (d) => d.position, radiusUnits: "pixels", getRadius: 4.5,
        getFillColor: [255, 255, 255, 255], stroked: true, getLineColor: (d) => CONNECTION_STYLE[d.kind].colour,
        lineWidthUnits: "pixels", getLineWidth: 2, parameters: onTop,
      }),
      new ScatterplotLayer<NearbyFeature>({
        id: "sim-ends", data: shown, getPosition: (f) => [f.lon, f.lat], radiusUnits: "pixels", getRadius: 9,
        getFillColor: (f) => CONNECTION_STYLE[f.kind].colour, stroked: true, getLineColor: [255, 255, 255, 255],
        lineWidthUnits: "pixels", getLineWidth: 3, pickable: true, parameters: onTop,
      }),
      new ScatterplotLayer<{ position: Coord2 }>({
        id: "sim-centre", data: [{ position: coord }], getPosition: (d) => d.position, radiusUnits: "pixels", getRadius: 13,
        getFillColor: [colour[0], colour[1], colour[2], 255], stroked: true, getLineColor: [255, 255, 255, 255],
        lineWidthUnits: "pixels", getLineWidth: 4, parameters: onTop,
      }),
    ];
  }

  const button = "rounded-md border border-black/10 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink shadow-sm hover:bg-gray-50";

  return (
    <div ref={box} className="absolute inset-0">
      <DeckGL
        viewState={viewState}
        onViewStateChange={({ viewState: vs }) => setViewState(vs as MapViewState)}
        controller={{ touchRotate: true }}
        layers={layers}
        getCursor={({ isDragging }) => (isDragging ? "grabbing" : "grab")}
        getTooltip={({ object }: { object?: { name?: string | null; kind?: NearbyFeature["kind"]; km?: number } }) =>
          object?.kind && object.km !== undefined
            ? { text: `${object.name ?? CONNECTION_STYLE[object.kind].label}\n${object.km} km, straight line`, style: { fontSize: "12px", whiteSpace: "pre-line", borderRadius: "8px" } }
            : null}
      >
        <Map ref={mapRef} mapStyle={dark ? DARK_BASEMAP : BASEMAP} />
      </DeckGL>
      {mode === "campus" && footprint && (
        <div className="absolute left-3 top-3 max-w-[min(18rem,calc(100%-13.5rem))] rounded-xl border border-amber-300 bg-amber-50/95 px-3 py-2 text-[11px] leading-4 text-amber-900 shadow-md max-sm:top-14 max-sm:max-w-[calc(100%-1.5rem)]" data-campus-notice={placed.status} role="status">
          <p><strong>Not a verified plot.</strong> {placementText(placed, atSite)}</p>
          {(placed.status === "moved" || placed.status === "clear") && (
            <button type="button" role="switch" aria-checked={atSite} onClick={() => setAtSite((v) => !v)} className="mt-1.5 rounded-md border border-amber-400 bg-white px-2 py-1 text-xs font-semibold text-ink hover:bg-amber-100">
              {atSite ? "Show the campus drawing" : "Show the outline on the site point"}
            </button>
          )}
        </div>
      )}
      {mode === "campus" && footprint && (
        <div className="pointer-events-none absolute bottom-3 left-3 max-w-[min(20rem,calc(100%-1.5rem))] rounded-xl border border-black/10 bg-white/95 px-3 py-2 text-[11px] leading-4 text-ink shadow-md" data-campus-facts>
          <p className="text-sm font-bold">{proposal.campus_acres} acres · {proposal.it_mw} MW</p>
          <p>About {facts.length} m × {facts.width} m, or {facts.pitches.toFixed(1)} football pitches{onOpenGround && placed.pitchClear ? " (the green one is drawn for scale)" : ""}.</p>
          <p>Buildings about {facts.hallM2.toLocaleString()} m²{facts.floors > 1 ? <strong className="text-amber-700">, needing about {facts.floors} storeys: the land is tight for this load</strong> : ", on one storey"}.</p>
          <p className="hidden text-muted sm:block">{!substation ? "No mapped substation here." : drawAngle === angle ? `Substation yard faces the nearest mapped substation, ${substation.km} km from the site point.` : `Turned to fit the open ground. Nearest mapped substation: ${substation.km} km from the site point.`} Shape and buildings are illustrative.</p>
        </div>
      )}
      {/* camera controls */}
      <div className="absolute right-3 top-3 flex gap-1.5">
        <button type="button" aria-label="Zoom in" onClick={() => setViewState((v) => ({ ...v, zoom: Math.min(v.zoom + 1, 19) }))} className={`${button} w-8`}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => setViewState((v) => ({ ...v, zoom: Math.max(v.zoom - 1, 5) }))} className={`${button} w-8`}>−</button>
        <button type="button" onClick={() => setViewState((v) => ({ ...v, bearing: (v.bearing ?? 0) + 45, transitionDuration: 300 }))} className={button}>Rotate</button>
        <button type="button" onClick={() => frame(true)} className={button}>Recentre</button>
      </div>
    </div>
  );
}
