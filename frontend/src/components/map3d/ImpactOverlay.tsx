/**
 * ImpactOverlay.tsx
 * The 3D map of the authority simulator, with three views:
 *   campus      - the proposed data centre on its land
 *   connections - where its power and water would come from
 *   district    - what it does to the district's tightest limit
 * All data is passed in as props: no API calls here.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DeckGL from "@deck.gl/react";
import { FlyToInterpolator, WebMercatorViewport, type Layer, type MapViewState } from "@deck.gl/core";
import { PathLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import Map from "react-map-gl/maplibre";
import type { FeatureCollection, Footprint, NearbyFeature, Proposal, Verdict } from "../../types";
import { campusLayers, campusSide } from "./campus";
import { CONNECTION_STYLE } from "./explore/config";
import { C, districtPressureLayer, drawRingLayers } from "./ImpactLayers";

export type ImpactTab = "overview" | "water" | "electricity" | "land" | "environment";
export type ViewMode = "campus" | "connections" | "district";

const BASEMAP = "https://tiles.openfreemap.org/styles/liberty";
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
    const timer = window.setInterval(() => setPhase((p) => (p + 0.02) % 1), 60);
    return () => window.clearInterval(timer);
  }, [running]);
  return phase;
}

export default function ImpactOverlay(props: ImpactOverlayProps) {
  const { coord, proposal, footprint, verdict, projPressure, mode, activeTab, regionId } = props;
  const box = useRef<HTMLDivElement>(null);
  const side = campusSide(footprint);
  const shown = useMemo(() => connectionsFor(activeTab, props.connections), [activeTab, props.connections]);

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
    // campus: choose the zoom at which the campus fills about half of the smaller side of the map
    const metresPerPixel = side / (Math.min(width, height) * 0.5);
    const zoom = Math.log2((156_543.03 * Math.cos((coord[1] * Math.PI) / 180)) / metresPerPixel) - 1;
    return { longitude: coord[0], latitude: coord[1], zoom: Math.min(Math.max(zoom, 13), 17.5), pitch: 55, bearing: -25 };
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
    () => (mode === "campus" ? campusLayers({ coord, footprint, proposal, colour: [colour[0], colour[1], colour[2], 255] }) : []),
    [mode, coord[0], coord[1], footprint, proposal, colour], // eslint-disable-line react-hooks/exhaustive-deps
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
        coord, baseRadiusM: side * 0.62, phase,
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
    const need = (f: NearbyFeature) => (!footprint ? "" : power(f.kind)
      ? `\n${footprint.peak_mw.toLocaleString(undefined, { maximumFractionDigits: 1 })} MW needed`
      : f.kind === "reservoir" ? `\n${footprint.freshwater_mld.toFixed(3)} MLD needed`
        : footprint.reclaimed_mld > 0 ? `\n${footprint.reclaimed_mld.toFixed(3)} MLD needed` : "\nNot used here");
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
      new TextLayer<NearbyFeature>({
        id: "sim-line-labels", data: shown, getPosition: (f) => [f.lon, f.lat],
        getText: (f) => `${CONNECTION_STYLE[f.kind].label.replace("Sewage treatment plant", "Sewage plant")} ${f.km} km${need(f)}`,
        getSize: 12, fontWeight: 700, getColor: (f) => CONNECTION_STYLE[f.kind].colour, background: true,
        getBackgroundColor: [255, 255, 255, 242], backgroundPadding: [7, 4],
        getBorderColor: (f) => CONNECTION_STYLE[f.kind].colour, getBorderWidth: 1,
        getTextAnchor: (f) => (f.lon < coord[0] ? "end" : "start"),
        getPixelOffset: (f) => [f.lon < coord[0] ? -15 : 15, f.lat < coord[1] ? 24 : -24],
        parameters: onTop,
        updateTriggers: { getText: footprint, getTextAnchor: coord, getPixelOffset: coord },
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
        <Map mapStyle={BASEMAP} />
      </DeckGL>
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
