// One list of district measures, shared by the 3D map and the dashboards.
// Everything above the limits exists for all 33 districts. Capacity limits exist for the pilot four only.
import { groundwaterClass, pressureColour } from "../components/viz";
import facts from "../data/districtFacts.json";

export interface DistrictFacts {
  area_km2: number;
  substations: number;
  substations_220kv: number;
  max_kv: number | null;
  power_plants: number;
  reservoirs: number;
  stp: number;
  industrial_estates: number;
}

export const DISTRICT_FACTS = facts as Record<string, DistrictFacts>;

export interface MeasureRow {
  region_id: string;
  groundwater_stage_pct: number | null;
  water_stress_score?: number | null;
  population: number | null;
  facilities: number | null;
  grid_mw: number | null;
  freshwater_mld: number | null;
  reclaimed_mld: number | null;
  land_ha: number | null;
}

export type MeasureKey =
  | "groundwater" | "water_stress" | "density" | "substations" | "power_plants" | "reservoirs" | "stp" | "facilities"
  | "grid_mw" | "freshwater_mld" | "reclaimed_mld" | "land_ha";

export interface Measure {
  key: MeasureKey;
  label: string;
  unit: string;
  /** a share of a simulated capacity limit: pilot districts only */
  limit: boolean;
  help: string;
  source: string;
  value: (r: MeasureRow) => number | null;
  /** green, amber or red where higher is worse; one green shade scale for plain counts */
  colour: (value: number, max: number) => string;
}

const percent = (v: number | null) => (v === null ? null : Math.round(v * 1000) / 10);
const shade = (value: number, max: number) => `hsl(162 70% ${Math.round(62 - 34 * (max > 0 ? value / max : 0))}%)`;
const fact = (key: keyof DistrictFacts) => (r: MeasureRow) => DISTRICT_FACTS[r.region_id]?.[key] ?? null;
const OSM = "OpenStreetMap. A zero means none is mapped, not that none exists.";

const limitMeasure = (key: "grid_mw" | "freshwater_mld" | "reclaimed_mld" | "land_ha", label: string, help: string): Measure => ({
  key, label, unit: "%", limit: true, help, source: "Simulated pilot limits",
  value: (r) => percent(r[key]), colour: (v) => pressureColour(v / 100),
});

export const MEASURES: Measure[] = [
  {
    key: "groundwater", label: "Groundwater use", unit: "%", limit: false, source: "CGWB 2024",
    help: "Stage of extraction. Above 100% more is pumped out than is recharged.",
    value: (r) => r.groundwater_stage_pct, colour: (v) => groundwaterClass(v).colour,
  },
  {
    key: "water_stress", label: "Water stress", unit: " / 5", limit: false, source: "WRI Aqueduct 4.0",
    help: "Baseline water stress score from 0 to 5. Higher means more competition for water.",
    value: (r) => r.water_stress_score ?? null,
    colour: (v) => (v >= 4 ? "#e5484d" : v >= 3 ? "#f2703d" : v >= 2 ? "#e8930c" : "#1fa866"),
  },
  {
    key: "density", label: "People per km²", unit: "", limit: false, source: "WorldPop 2025 estimate",
    help: "How many people live close to whatever is built.",
    value: (r) => {
      const area = DISTRICT_FACTS[r.region_id]?.area_km2;
      return r.population === null || !area ? null : Math.round(r.population / area);
    },
    colour: shade,
  },
  { key: "substations", label: "Substations", unit: "", limit: false, source: OSM, help: "Mapped substations. A substation does not mean spare capacity.", value: fact("substations"), colour: shade },
  { key: "power_plants", label: "Power plants", unit: "", limit: false, source: OSM, help: "Mapped power plants of any size.", value: fact("power_plants"), colour: shade },
  { key: "reservoirs", label: "Reservoirs and lakes", unit: "", limit: false, source: OSM, help: "Mapped reservoirs. This says nothing about water that can be allotted.", value: fact("reservoirs"), colour: shade },
  { key: "stp", label: "Sewage plants", unit: "", limit: false, source: OSM, help: "Mapped sewage treatment plants, a possible source of treated water.", value: fact("stp"), colour: shade },
  { key: "facilities", label: "Data centres", unit: "", limit: false, source: "Public inventories and OpenStreetMap", help: "Data centres listed in the district.", value: (r) => r.facilities ?? 0, colour: shade },
  limitMeasure("grid_mw", "Grid limit used", "Share of the district's grid limit already used."),
  limitMeasure("freshwater_mld", "Freshwater limit used", "Share of the drinking-grade water limit already used."),
  limitMeasure("reclaimed_mld", "Treated water limit used", "Share of the treated wastewater supply already used."),
  limitMeasure("land_ha", "Land limit used", "Share of the industrial land limit already used."),
];

export const LIMIT_NOTE = "We found no public figure for district power, water or land capacity, so these limits are simulated for four pilot districts only.";
