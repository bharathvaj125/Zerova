// What each map view shows, and the colours that mean something on it.
import type { NearbyFeature, Resource, SiteVerification } from "../../../types";

export type Mode = "sites" | "water" | "power" | "land" | "impact";
export type Rgba = [number, number, number, number];
export type LonLat = [number, number];

export const MODES: { id: Mode; label: string; question: string; explanation: string }[] = [
  {
    id: "sites", label: "Find a site", question: "Where could my data centre go?",
    explanation: "Each dot is a listed site, coloured by how it fits your requirements. Pick one to see what it would connect to.",
  },
  {
    id: "water", label: "Water", question: "Is there enough water, and from where?",
    explanation: "Districts are coloured by how heavily groundwater is already used. Dots show reservoirs and sewage plants that could supply treated water.",
  },
  {
    id: "power", label: "Power", question: "Can it be connected to the grid?",
    explanation: "Transmission lines, substations and power plants. A nearby substation does not mean capacity is available: confirm with TSTRANSCO.",
  },
  {
    id: "land", label: "Land", question: "What kind of land is it, and who owns it?",
    explanation: "Listed sites coloured by zoning. The ring shows ownership: government land needs an allotment, private land a negotiation.",
  },
  {
    id: "impact", label: "District impact (3D)", question: "How full is each district already?",
    explanation: "Column height and colour show how much of a district's limit is used, including projects approved here. Only the four pilot districts have limits, and they are simulated.",
  },
];

export const GROUP_STYLE: Record<SiteVerification["group"], { colour: Rgba; swatch: string; label: string }> = {
  viable:       { colour: [31, 157, 85, 255],   swatch: "bg-green-600",  label: "Ready to apply" },
  to_confirm:   { colour: [212, 136, 6, 255],   swatch: "bg-amber-500",  label: "To confirm" },
  needs_change: { colour: [234, 88, 12, 255],   swatch: "bg-orange-600", label: "Works with a design change" },
  excluded:     { colour: [148, 163, 184, 235], swatch: "bg-slate-400",  label: "Not suitable" },
};

export const GROUNDWATER_STYLE: Record<string, { colour: Rgba; swatch: string; label: string }> = {
  safe:           { colour: [56, 132, 255, 70],   swatch: "bg-blue-500",   label: "Safe (70% or less)" },
  semi_critical:  { colour: [234, 179, 8, 110],   swatch: "bg-yellow-500", label: "Semi-critical (70-90%)" },
  critical:       { colour: [234, 88, 12, 130],   swatch: "bg-orange-600", label: "Critical (90-100%)" },
  over_exploited: { colour: [214, 69, 69, 150],   swatch: "bg-red-500",    label: "Over-exploited (over 100%)" },
  unknown:        { colour: [148, 163, 184, 70],  swatch: "bg-slate-400",  label: "Unknown" },
};

export const ZONING_STYLE: Record<string, { colour: Rgba; swatch: string; label: string }> = {
  industrial:   { colour: [101, 163, 13, 255],  swatch: "bg-lime-600",    label: "Industrial" },
  it_ites:      { colour: [37, 99, 235, 255],   swatch: "bg-blue-600",    label: "IT / ITES" },
  agricultural: { colour: [202, 138, 4, 255],   swatch: "bg-yellow-600",  label: "Agricultural (not permitted)" },
  residential:  { colour: [219, 39, 119, 255],  swatch: "bg-pink-600",    label: "Residential (not permitted)" },
  conservation: { colour: [6, 95, 70, 255],     swatch: "bg-emerald-800", label: "Conservation (not permitted)" },
  unknown:      { colour: [148, 163, 184, 255], swatch: "bg-slate-400",   label: "Not published" },
};

export const OWNER_STYLE: Record<string, { colour: Rgba; swatch: string; label: string }> = {
  government: { colour: [15, 23, 42, 255],    swatch: "bg-slate-900",   label: "Dark ring: government" },
  private:    { colour: [147, 51, 234, 255],  swatch: "bg-purple-600",  label: "Purple ring: private" },
  unknown:    { colour: [255, 255, 255, 255], swatch: "bg-white border border-slate-400", label: "White ring: not published" },
};

export const CONNECTION_STYLE: Record<NearbyFeature["kind"], { colour: Rgba; swatch: string; label: string }> = {
  substation:  { colour: [217, 119, 6, 255],  swatch: "bg-amber-600", label: "Substation" },
  reservoir:   { colour: [2, 132, 199, 255],  swatch: "bg-sky-600",   label: "Reservoir" },
  stp:         { colour: [13, 148, 136, 255], swatch: "bg-teal-600",  label: "Sewage treatment plant" },
  power_plant: { colour: [124, 58, 237, 255], swatch: "bg-violet-600", label: "Power plant" },
};

/** Which connections matter in each view. */
export const MODE_CONNECTIONS: Record<Mode, NearbyFeature["kind"][]> = {
  sites: ["substation", "reservoir", "stp"],
  water: ["reservoir", "stp"],
  power: ["substation", "power_plant"],
  land: [],
  impact: [],
};

export const KV_STYLE: { min: number; colour: Rgba; width: number; swatch: string; label: string }[] = [
  { min: 400, colour: [220, 38, 38, 230],  width: 3,   swatch: "bg-red-600",    label: "400 kV and above" },
  { min: 220, colour: [234, 88, 12, 220],  width: 2.2, swatch: "bg-orange-600", label: "220 kV" },
  { min: 132, colour: [202, 138, 4, 200],  width: 1.6, swatch: "bg-yellow-600", label: "132 kV" },
  { min: 0,   colour: [148, 163, 184, 150], width: 1,  swatch: "bg-slate-400",  label: "Below 132 kV or not tagged" },
];
export const kvStyle = (kv: number | null | undefined) => KV_STYLE.find((s) => (kv ?? 0) >= s.min) ?? KV_STYLE[KV_STYLE.length - 1];

export const FUEL_STYLE: Record<string, { colour: Rgba; swatch: string; label: string }> = {
  coal:  { colour: [120, 53, 15, 230],   swatch: "bg-amber-900",  label: "Coal" },
  hydro: { colour: [2, 132, 199, 230],   swatch: "bg-sky-600",    label: "Hydro" },
  solar: { colour: [250, 204, 21, 240],  swatch: "bg-yellow-400", label: "Solar" },
  other: { colour: [100, 116, 139, 220], swatch: "bg-slate-500",  label: "Other or not tagged" },
};
export const fuelStyle = (source: unknown) => FUEL_STYLE[String(source)] ?? FUEL_STYLE.other;

export const IMPACT_RESOURCES: { id: "worst" | Resource; label: string }[] = [
  { id: "worst", label: "Tightest resource" },
  { id: "grid_mw", label: "Grid power" },
  { id: "freshwater_mld", label: "Freshwater" },
  { id: "reclaimed_mld", label: "Treated water" },
  { id: "land_ha", label: "Land" },
];

export function pressureColour(p: number | null): Rgba {
  if (p === null) return [148, 163, 184, 200];
  if (p >= 1) return [214, 69, 69, 215];
  if (p >= 0.8) return [212, 136, 6, 215];
  return [31, 157, 85, 215];
}
