// API contract. Mirrors backend/app/schemas.py — ask Bharathvaj before changing.

export type Evidence = "reported" | "estimated" | "assumed" | "simulated" | "unknown";
export type Status = "ok" | "warning" | "breach" | "unknown";
export type Verdict = "approve" | "conditional" | "reject" | "unconfirmed";
export type Cooling = "air" | "evaporative" | "hybrid" | "liquid" | "custom";
export type DcType = "ai" | "cloud" | "enterprise" | "edge";
export type Resource = "grid_mw" | "freshwater_mld" | "reclaimed_mld" | "land_ha";
export type Role = "company" | "authority" | "public" | "analyst";

export interface Num {
  value: number | null;
  unit: string;
  evidence: Evidence;
  source_id?: string | null;
  scope?: string | null; // e.g. "state average" when no district figure exists
}

export interface Proposal {
  region_id: string;
  site_id?: string | null;
  dc_type: DcType;
  it_mw: number;
  utilization: number;
  cooling: Cooling;
  pue_annual: number;
  pue_peak: number;
  wue: number;
  reclaimed_share: number; // 0..1
  campus_acres: number;
  start_year: number;
  phases: 1 | 2;
}

export interface Footprint {
  it_mwh: number;
  facility_mwh: number;
  peak_mw: number;
  carbon_t: number;
  site_water_m3: number;
  site_water_mld: number;
  freshwater_mld: number;
  reclaimed_mld: number;
  generation_water_m3: number;
  generation_water_mld: number;
  campus_ha: number;
  generation_land_ha_year: number;
}

export interface ResourceCheck {
  resource: Resource;
  limit: Num;
  baseline: Num;
  after: Num;
  pressure_before: number | null;
  pressure_after: number | null;
  status: Status;
  score: number | null;
}

export interface SimulateResult {
  proposal: Proposal;
  footprint: Footprint;
  checks: ResourceCheck[];
  binding: Resource | null;
  score: number | null;
  verdict: Verdict;
  headroom_mw: Num;
  jobs: Num;
  people_equivalent: number;
  notes: string[];
}

export interface FixOption {
  label: string;
  changes: string[];
  proposal: Proposal;
  checks: ResourceCheck[];
  score: number | null;
  verdict: Verdict;
  change_cost: number;
  ai_explanation: string;
}

/** ESA WorldCover 2021 around the site. Physical land cover, not legal zoning. */
export interface LandCover {
  dominant: string;
  shares: Record<string, number>;
  radius_m: number;
  flag?: string | null;
  evidence: Evidence;
  source_id?: string | null;
}

export interface NatureCheck {
  waterway_km: Num;
  waterway_name: string | null;
  forest_km: Num;
  forest_name: string | null;
  protected_km: Num;
  protected_name: string | null;
  flags: string[];
}

export interface LandCheck {
  land_cover?: LandCover | null;
  nature?: NatureCheck | null;
  zoning: "industrial" | "it_ites" | "agricultural" | "residential" | "conservation" | "unknown";
  ownership: "government" | "private" | "unknown";
  listing: "available" | "allotted" | "lead" | "unknown";
  route: "apply_allotment" | "negotiate_owner" | "not_permitted" | "to_confirm";
  area_acres: Num;
  price_cr: Num;
}

export interface WaterCheck {
  groundwater: "safe" | "semi_critical" | "critical" | "over_exploited" | "unknown";
  groundwater_stage_pct: Num;
  reservoir_km: Num;
  reservoir_name?: string | null;
  stp_km: Num;
  stp_name?: string | null;
  treated_surplus_mld: Num;
  bulk_supply: "available" | "to_confirm" | "unknown";
  water_stress?: string | null; // WRI Aqueduct baseline water stress label for the district
}

export interface PowerCheck {
  substation_km: Num;
  substation_kv: Num;
  substation_name?: string | null;
  district_generation_mw: Num;
  connection: "likely" | "to_confirm" | "unknown";
  grid_factor: Num;
}

/** 0-100 parts of the ranking. null means unknown. */
export interface SiteFit {
  environment: number | null;
  power_access: number | null;
  water_access: number | null;
  evidence_known: number | null;
}

export interface SiteVerification {
  site_id: string;
  name: string;
  region_id: string;
  district: string;
  lat: number;
  lon: number;
  land: LandCheck;
  water: WaterCheck;
  power: PowerCheck;
  /** needs_change: passes only with the design change listed in `changes` (already applied to `proposal`). */
  group: "viable" | "to_confirm" | "needs_change" | "excluded";
  rank_score: number | null;
  reasons: string[];
  /** Preliminary engine screening of this facility on this site. Not an authority decision. */
  verdict: Verdict;
  score: number | null;
  score_evidence: Evidence;
  /** The proposal that was screened; send it with api.submitApplication. */
  proposal: Proposal | null;
  /** Footprint of that proposal. */
  footprint?: Footprint | null;
  fit?: SiteFit | null;
  changes?: string[];
  /** Result for the design exactly as the company asked for it. */
  requested_verdict?: Verdict | null;
  requested_score?: number | null;
  in_region?: boolean;
  /** From the centre of the chosen district. */
  distance_km?: number | null;
}

export interface Requirements {
  region?: string | null;
  min_acres?: number | null;
  max_price_cr?: number | null;
  tenure?: "buy" | "lease" | "either";
  it_mw?: number | null;
  water_mld?: number | null;
  water_source?: "any" | "freshwater" | "treated" | "mixed";
  dc_type?: DcType;
  cooling?: Cooling;
  /** Year the site is needed, taken from the wizard's availability date. */
  start_year?: number | null;
  /** Kept by the wizard only (the engine uses start_year). */
  available_from?: string | null;
}

export interface Projection {
  years: number[];
  growth: "low" | "base" | "high";
  series: Record<Resource, (number | null)[]>;
  p10: Record<Resource, (number | null)[]>;
  p90: Record<Resource, (number | null)[]>;
  first: Record<Resource, { warning: number | null; breach: number | null; unknown: boolean }>;
  evidence: Evidence;
  note: string;
}

export interface User {
  username: string;
  role: Role;
  name: string;
  organisation?: string | null;
  district_id?: string | null;
  demo: boolean;
}

export interface Session {
  token: string;
  user: User;
}

export interface SignUpRequest {
  role: "company" | "public";
  username: string;
  password: string;
  name: string;
  organisation?: string | null;
  district_id?: string | null;
}

/** A shared demo login listed on the sign-in screen. */
export interface DemoAccount {
  role: Role;
  username: string;
  password: string;
  name: string;
  organisation: string | null;
  district_id: string | null;
  blurb: string;
}

/** One water or cooling option for a facility at a place. */
export interface Choice {
  key: string;
  kind: "design" | "water" | "cooling";
  label: string;
  proposal: Proposal;
  score: number | null;
  verdict: Verdict;
  binding?: string | null;
  checks: ResourceCheck[];
  freshwater_mld: number;
  reclaimed_mld: number;
  peak_mw: number;
  note?: string | null;
  recommended: boolean;
}

export interface Application {
  id: string;
  /** The authority has checked the land purchase. Needed before approval. */
  land_verified?: boolean;
  /** The authority's file or document number for the offline request. */
  reference?: string | null;
  company: string;
  site_id: string | null;
  proposal: Proposal;
  status: "submitted" | "under_review" | "approved" | "conditional" | "rejected";
  score: number | null;
  verdict: Verdict | null;
  conditions: string[];
  /** The original proposal, kept when the authority approves a modified design. */
  submitted_proposal?: Proposal | null;
  submitted_at: string;
  evidence: Evidence;
}

export interface PublicView {
  region_id: string;
  name: string;
  district: string | null;
  pilot: boolean;
  ledger: Record<"operating" | "under_construction" | "announced", {
    listings: number; campuses: number; reported_it_mw: number | null;
    campuses_without_mw: number; reported_buildout_it_mw: number | null;
  }>;
  committed?: { applications: string[]; grid_mw: number; freshwater_mld: number; reclaimed_mld: number; land_ha: number } | null;
  jobs_disclosed: number | null;
  groundwater_stage_pct: Num | null;
  population: { value: number | null; year?: number; evidence: Evidence; source_id?: string } | null;
  water_stress: { score?: number; category?: number; label?: string; raw?: number; evidence: Evidence; source_id?: string } | null;
  projects: {
    name: string; operator?: string | null; status: string; it_mw: number | null; jobs: number | null;
    investment_cr?: number | null; evidence: Evidence; source_url?: string | null; people_equivalent?: number;
    /** Only for applications made through this platform. */
    application_id?: string; conditions?: string[]; site_water_mld?: number; peak_mw?: number; campus_ha?: number;
    investment_note?: string | null;
  }[];
  resources: Record<Resource, { used: number | null; limit: number | null; pressure: number | null; status: Status; evidence: Evidence }>;
  /** The same totals without applications approved here. */
  resources_before_approvals?: PublicView["resources"];
  litres_per_person_per_day: number;
  note: string;
}

/** A mapped feature a site would connect to. Straight-line distance. */
export interface NearbyFeature {
  kind: "substation" | "reservoir" | "stp" | "power_plant";
  name: string | null;
  lon: number;
  lat: number;
  km: number;
  kv?: number | null;
  output_mw?: number | null;
  evidence: Evidence;
}

export interface Nearby {
  site_id: string;
  lat: number;
  lon: number;
  features: NearbyFeature[];
  /** True when the site's cards show hand-entered demo distances instead of these mapped ones. */
  card_uses_simulated: boolean;
}

/** Screening of any clicked point. The land there is not verified. */
export interface PointCheck {
  nearby?: NearbyFeature[];
  region_id: string;
  district: string;
  lat: number;
  lon: number;
  pilot: boolean;
  land: LandCheck;
  water: WaterCheck;
  power: PowerCheck;
}

export interface Suggestion {
  simulation: SimulateResult;
  options: FixOption[];
  advice: { text: string; source: "ai" | "template"; model: string | null };
}

export type LayerName =
  | "districts" | "telangana" | "sites" | "datacentres" | "substations" | "power_plants"
  | "power_lines" | "reservoirs" | "stp" | "industrial_areas" | "groundwater" | "waterways" | "forests" | "protected_areas";

export type FeatureCollection = {
  type: "FeatureCollection";
  features: { type: "Feature"; geometry: { type: string; coordinates: unknown }; properties: Record<string, unknown> }[];
};
