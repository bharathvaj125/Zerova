/**
 * ImpactOverlay.tsx
 * The 3D DeckGL + MapLibre map panel for AuthoritySim.
 * Renders the building plus per-tab infrastructure overlays.
 * All data passed as props — no API calls here.
 */
import { useEffect, useState } from "react";
import DeckGL from "@deck.gl/react";
import type { MapViewState } from "@deck.gl/core";
import type { Layer } from "@deck.gl/core";
import Map from "react-map-gl/maplibre";
import type { FeatureCollection, Footprint, Verdict } from "../../types";
import {
  buildingLayer,
  electricityLayers,
  environmentLayers,
  landLayers,
  waterLayers,
  C,
} from "./ImpactLayers";

export type ImpactTab = "overview" | "water" | "electricity" | "land" | "environment";

const BASEMAP = "https://tiles.openfreemap.org/styles/liberty";

// Carbon ceiling for environment tab (MW→tonne scale reference).
// This is a display-scaling constant, not an emissions calculation.
const ENV_CARBON_CEIL = 500_000; // t CO₂/yr — sets the bar at 100%

type Coord2 = [number, number];

export interface ImpactOverlayProps {
  coord:          Coord2;
  footprint:      Footprint | null;
  verdict:        Verdict;
  projPressure:   number | null;  // non-null while timeline active
  activeTab:      ImpactTab;
  regionId:       string;

  // GeoJSON layers — null until loaded
  reservoirs:     FeatureCollection | null;
  stpLayer:       FeatureCollection | null;
  substations:    FeatureCollection | null;
  powerLines:     FeatureCollection | null;
  powerPlants:    FeatureCollection | null;
  sites:          FeatureCollection | null;
  industrialAreas:FeatureCollection | null;
  districts:      FeatureCollection | null;
}

function viewForCoord(coord: Coord2): MapViewState {
  return {
    longitude:          coord[0],
    latitude:           coord[1] - 0.002,
    zoom:               14,
    pitch:              55,
    bearing:            -20,
    transitionDuration: 1000,
  };
}

function wideViewForEnv(coord: Coord2): MapViewState {
  return {
    longitude:          coord[0],
    latitude:           coord[1] - 0.05,
    zoom:               9,
    pitch:              45,
    bearing:            0,
    transitionDuration: 1000,
  };
}

export default function ImpactOverlay(props: ImpactOverlayProps) {
  const { coord, footprint, verdict, projPressure, activeTab, regionId } = props;

  const [viewState, setViewState] = useState<MapViewState>(() => viewForCoord(coord));

  // Fly whenever coord or tab changes.
  useEffect(() => {
    setViewState(
      activeTab === "environment" ? wideViewForEnv(coord) : viewForCoord(coord)
    );
  }, [coord[0], coord[1], activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- building ---
  // visual only (labelled "not to scale"): height follows peak MW, or the pressure while the timeline is in use
  const clamp = (v: number) => Math.min(Math.max(v, 60), 600);
  const buildingH: number =
    projPressure != null ? clamp(projPressure * 400) : clamp((footprint?.peak_mw ?? 0) * 4);

  const buildingC =
    projPressure != null
      ? (() => {
          if (projPressure >= 1.0) return C.building.reject;
          if (projPressure >= 0.8) return C.building.conditional;
          return C.building.approve;
        })()
      : verdict === "approve"       ? C.building.approve
      : verdict === "conditional"   ? C.building.conditional
      : verdict === "reject"        ? C.building.reject
      : C.building.unknown;

  // the ring is the campus area as a circle; the building sits inside it
  const campusRadius = footprint ? Math.max(40, Math.sqrt(footprint.campus_ha * 10_000 / Math.PI)) : 120;
  const building = buildingLayer({ coord, heightMetres: buildingH, radiusMetres: campusRadius * 0.6, colour: buildingC });

  // --- per-tab infrastructure layers ---
  let infraLayers: Layer[] = [];

  if (activeTab === "water") {
    infraLayers = waterLayers({ reservoirs: props.reservoirs, stp: props.stpLayer });
  } else if (activeTab === "electricity") {
    infraLayers = electricityLayers({
      substations: props.substations,
      powerLines:  props.powerLines,
      powerPlants: props.powerPlants,
    });
  } else if (activeTab === "land") {
    infraLayers = landLayers({
      sites:           props.sites,
      industrialAreas: props.industrialAreas,
      campusCoord:     coord,
      campusRadiusM:   campusRadius,
    });
  } else if (activeTab === "environment") {
    infraLayers = environmentLayers({
      districts:   props.districts,
      regionId,
      carbonT:     footprint?.carbon_t ?? null,
      maxCarbonT:  ENV_CARBON_CEIL,
    });
  }
  // "overview" just shows the building

  const allLayers: Layer[] = [building, ...infraLayers];

  return (
    <DeckGL
      viewState={viewState}
      onViewStateChange={({ viewState: vs }) => setViewState(vs as MapViewState)}
      controller
      layers={allLayers}
      getTooltip={({ object }: { object?: { properties?: Record<string, unknown> } }) => {
        const p = object?.properties;
        if (!p) return null;
        const name = (p.name as string | null) ?? (p.id as string | null) ?? null;
        if (!name) return null;
        const lines = [name];
        if (p.kv)       lines.push(`${p.kv} kV`);
        if (p.output_mw != null) lines.push(`${p.output_mw} MW`);
        if (p.operator) lines.push(`Op: ${p.operator}`);
        if (p.evidence) lines.push(`Evidence: ${p.evidence}`);
        return { text: lines.join("\n"), style: { fontSize: "12px", whiteSpace: "pre-line", maxWidth: "200px" } };
      }}
    >
      <Map mapStyle={BASEMAP} />
    </DeckGL>
  );
}
