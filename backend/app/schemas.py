"""API contract (Pydantic). Mirrors frontend/src/types.ts — change both together."""
from typing import Literal, Optional

from pydantic import BaseModel, Field

Evidence = Literal["reported", "estimated", "assumed", "simulated", "unknown"]
Status = Literal["ok", "warning", "breach", "unknown"]
Verdict = Literal["approve", "conditional", "reject", "unconfirmed"]
Cooling = Literal["air", "evaporative", "hybrid", "liquid", "custom"]
DcType = Literal["ai", "cloud", "enterprise", "edge"]
Resource = Literal["grid_mw", "freshwater_mld", "reclaimed_mld", "land_ha"]


class Num(BaseModel):
    value: Optional[float] = None
    unit: str
    evidence: Evidence = "unknown"
    source_id: Optional[str] = None
    scope: Optional[str] = None  # e.g. "state average" when no district figure exists


class Proposal(BaseModel):
    region_id: str
    site_id: Optional[str] = None
    dc_type: DcType = "ai"
    it_mw: float = Field(gt=0)
    utilization: float = Field(ge=0, le=1)
    cooling: Cooling = "custom"
    pue_annual: float = Field(ge=1)
    pue_peak: float = Field(ge=1)
    wue: float = Field(ge=0)
    reclaimed_share: float = Field(default=0, ge=0, le=1)
    campus_acres: float = Field(ge=0)
    start_year: int = 2027
    phases: Literal[1, 2] = 1


class Footprint(BaseModel):
    it_mwh: float
    facility_mwh: float
    peak_mw: float
    carbon_t: float
    site_water_m3: float
    site_water_mld: float
    freshwater_mld: float
    reclaimed_mld: float
    generation_water_m3: float
    generation_water_mld: float
    campus_ha: float
    generation_land_ha_year: float


class ResourceCheck(BaseModel):
    resource: Resource
    limit: Num
    baseline: Num
    after: Num
    pressure_before: Optional[float]
    pressure_after: Optional[float]
    status: Status
    score: Optional[float]


class SimulateResult(BaseModel):
    proposal: Proposal
    footprint: Footprint
    checks: list[ResourceCheck]
    binding: Optional[str]
    score: Optional[float]
    verdict: Verdict
    headroom_mw: Num
    jobs: Num
    people_equivalent: int
    notes: list[str] = []


class FixOption(BaseModel):
    label: str
    changes: list[str]
    proposal: Proposal
    checks: list[ResourceCheck]
    score: Optional[float]
    verdict: Verdict
    change_cost: int
    ai_explanation: str


class LandCover(BaseModel):
    """ESA WorldCover 2021 around the site. Physical land cover, not legal zoning."""
    dominant: str
    shares: dict[str, float]
    radius_m: int
    flag: Optional[str] = None
    evidence: Evidence = "estimated"
    source_id: Optional[str] = None


class NatureCheck(BaseModel):
    """Straight-line distance to the nearest mapped river or canal, forest and protected area. 0 means inside."""
    waterway_km: Num
    waterway_name: Optional[str] = None
    forest_km: Num
    forest_name: Optional[str] = None
    protected_km: Num
    protected_name: Optional[str] = None
    flags: list[str] = []


class LandCheck(BaseModel):
    zoning: Literal["industrial", "it_ites", "agricultural", "residential", "conservation", "unknown"]
    ownership: Literal["government", "private", "unknown"]
    listing: Literal["available", "allotted", "lead", "unknown"]
    route: Literal["apply_allotment", "negotiate_owner", "not_permitted", "to_confirm"]
    area_acres: Num
    price_cr: Num
    land_cover: Optional[LandCover] = None
    nature: Optional[NatureCheck] = None


class WaterCheck(BaseModel):
    groundwater: Literal["safe", "semi_critical", "critical", "over_exploited", "unknown"]
    groundwater_stage_pct: Num
    reservoir_km: Num
    reservoir_name: Optional[str] = None
    stp_km: Num
    stp_name: Optional[str] = None
    treated_surplus_mld: Num
    bulk_supply: Literal["available", "to_confirm", "unknown"]
    water_stress: Optional[str] = None  # WRI Aqueduct baseline water stress label for the district


class PowerCheck(BaseModel):
    substation_km: Num
    substation_kv: Num
    substation_name: Optional[str] = None
    district_generation_mw: Num
    connection: Literal["likely", "to_confirm", "unknown"]
    grid_factor: Num


class SiteFit(BaseModel):
    """0-100 parts of the ranking. None means unknown."""
    environment: Optional[float] = None
    power_access: Optional[float] = None
    water_access: Optional[float] = None
    evidence_known: Optional[float] = None


class SiteVerification(BaseModel):
    site_id: str
    name: str
    region_id: str
    district: str
    lat: float
    lon: float
    land: LandCheck
    water: WaterCheck
    power: PowerCheck
    group: Literal["viable", "to_confirm", "needs_change", "excluded"]
    rank_score: Optional[float]
    reasons: list[str]
    # preliminary engine screening of this company's facility on this site (not an authority decision)
    verdict: Verdict = "unconfirmed"
    score: Optional[float] = None
    score_evidence: Evidence = "unknown"
    proposal: Optional[Proposal] = None
    footprint: Optional[Footprint] = None  # of that proposal
    fit: Optional[SiteFit] = None
    changes: list[str] = []  # design changes already applied to `proposal` (group needs_change)
    requested_verdict: Optional[Verdict] = None  # the result for the design exactly as asked
    requested_score: Optional[float] = None
    in_region: bool = True
    distance_km: Optional[float] = None  # from the centre of the chosen district


class Requirements(BaseModel):
    region: Optional[str] = None
    min_acres: Optional[float] = None
    max_price_cr: Optional[float] = None
    tenure: Literal["buy", "lease", "either"] = "either"
    it_mw: Optional[float] = None
    water_mld: Optional[float] = None
    water_source: Literal["any", "freshwater", "treated", "mixed"] = "any"
    dc_type: DcType = "ai"
    cooling: Cooling = "hybrid"
    start_year: Optional[int] = Field(default=None, ge=2026, le=2055)  # from the required availability date


class ProjectionRequest(BaseModel):
    proposal: Proposal
    growth: Literal["low", "base", "high"] = "base"


Role = Literal["company", "authority", "public", "analyst"]


class User(BaseModel):
    username: str
    role: Role
    name: str
    organisation: Optional[str] = None
    district_id: Optional[str] = None
    demo: bool = False


class SignIn(BaseModel):
    username: str = Field(min_length=1, max_length=60)
    password: str = Field(min_length=1, max_length=200)


class SignUp(BaseModel):
    role: Literal["company", "public"]  # authority and analyst accounts are not self-service
    username: str = Field(min_length=3, max_length=40, pattern=r"^\s*[A-Za-z0-9._-]+\s*$")
    password: str = Field(min_length=8, max_length=200)
    name: str = Field(min_length=2, max_length=80)
    organisation: Optional[str] = Field(default=None, max_length=120)
    district_id: Optional[str] = None


class Session(BaseModel):
    token: str
    user: User


class Choice(BaseModel):
    """One water or cooling option for a facility at a place."""
    key: str
    kind: Literal["design", "water", "cooling"]
    label: str
    proposal: Proposal
    score: Optional[float]
    verdict: Verdict
    binding: Optional[str] = None
    checks: list[ResourceCheck]
    freshwater_mld: float
    reclaimed_mld: float
    peak_mw: float
    note: Optional[str] = None
    recommended: bool = False


class Application(BaseModel):
    id: str
    company: str
    # the request arrives offline; the authority records what it has checked
    land_verified: bool = False
    reference: Optional[str] = None  # the authority's file or document number
    site_id: Optional[str]
    proposal: Proposal
    status: Literal["submitted", "under_review", "approved", "conditional", "rejected"] = "submitted"
    score: Optional[float] = None
    verdict: Optional[Verdict] = None
    conditions: list[str] = []
    submitted_proposal: Optional[Proposal] = None  # the original, kept when a modified design is approved
    submitted_at: str
    evidence: Evidence = "simulated"


class ApplicationCreate(BaseModel):
    """A request the authority received offline and is entering."""
    company: str = Field(min_length=2, max_length=120)
    land_verified: bool = False
    reference: Optional[str] = Field(default=None, max_length=80)
    site_id: Optional[str] = None
    proposal: Proposal


class ApplicationDecision(BaseModel):
    status: Literal["under_review", "approved", "conditional", "rejected"]
    conditions: list[str] = []
    land_verified: Optional[bool] = None  # set when the authority has checked the land purchase
    # the design being approved, when it differs from what the company submitted (for example an applied fix)
    proposal: Optional[Proposal] = None


class Feedback(BaseModel):
    district: Optional[str] = None
    message: str
    contact: Optional[str] = None
