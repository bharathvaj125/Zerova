/**
 * LocationPicker.tsx
 * Lets the authority click any spot in Telangana to preview a data centre there.
 */
import { useTheme } from "../../lib/theme";
import { useState } from "react";
import DeckGL from "@deck.gl/react";
import type { MapViewState, PickingInfo } from "@deck.gl/core";
import { GeoJsonLayer, ScatterplotLayer } from "@deck.gl/layers";
import Map from "react-map-gl/maplibre";
import type { FeatureCollection } from "../../types";

const BASEMAP = "https://tiles.openfreemap.org/styles/liberty";
const DARK_BASEMAP = "https://tiles.openfreemap.org/styles/dark";
const START: MapViewState = { longitude: 78.9, latitude: 17.7, zoom: 7, pitch: 0, bearing: 0 };

type Feature = { geometry: { coordinates: [number, number] }; properties: Record<string, unknown> };

export default function LocationPicker({ districts, sites, onPick }: {
  districts: FeatureCollection | null;
  sites: FeatureCollection | null;
  onPick: (lon: number, lat: number) => void;
}) {
  const { dark } = useTheme();
  const [viewState, setViewState] = useState<MapViewState>(START);
  const layers = [
    districts && new GeoJsonLayer({
      id: "pick-districts",
      data: districts as never,
      pickable: true,
      autoHighlight: true,
      highlightColor: [15, 122, 79, 60],
      getFillColor: [15, 122, 79, 15],
      getLineColor: [15, 122, 79, 180],
      lineWidthMinPixels: 1,
    }),
    sites && new ScatterplotLayer<Feature>({
      id: "pick-sites",
      data: sites.features as unknown as Feature[],
      getPosition: (f) => f.geometry.coordinates,
      getRadius: 900,
      radiusMinPixels: 4,
      getFillColor: [15, 122, 79, 230],
      pickable: false,
    }),
  ].filter(Boolean);

  return (
    <DeckGL
      viewState={viewState}
      onViewStateChange={({ viewState: next }) => setViewState(next as MapViewState)}
      controller
      layers={layers}
      getCursor={() => "crosshair"}
      onClick={(info: PickingInfo) => {
        if (info.coordinate) onPick(info.coordinate[0], info.coordinate[1]);
      }}
      getTooltip={({ object }: { object?: Feature }) =>
        object?.properties?.name ? { text: `${String(object.properties.name)} district\nClick to place a data centre here` } : null
      }
    >
      <Map mapStyle={dark ? DARK_BASEMAP : BASEMAP} />
    </DeckGL>
  );
}
