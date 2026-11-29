"""Zerova API. Run from backend/:  uvicorn app.main:app --reload --port 8000   (docs at /docs)"""
import os
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from . import auth, store
from .constants import COOLING_PRESETS, DC_TYPE_PRESETS, FACTORS, LITRES_PER_PERSON_PER_DAY
from .data_loader import get_region, get_site, list_regions, list_sites, load
from .engine.choices import choices
from .engine.footprint import footprint
from .engine.ledger import committed, committed_region, summarise
from .engine.montecarlo import sensitivity
from .engine.optimise import optimise
from .engine.pressure import pressure, status
from .engine.projection import projection
from .engine.recommend import recommend
from .engine.simulate import simulate
from .engine.suggest_ai import advise, ai_enabled
from .engine.verify import groundwater_category, nearby, region_at, route_for_site, verify_point, verify_site
from .schemas import (Application, ApplicationCreate, Choice, ApplicationDecision, Feedback, Footprint, FixOption,
                      ProjectionRequest, Proposal, Requirements, Session, SignIn, SignUp, SimulateResult,
                      SiteVerification, User)

# Render deploys only when something under backend/ changes. After a data-only change (data/), bump this version.
app = FastAPI(title="Zerova API", version="1.3.0")
origins = os.environ.get("ZEROVA_CORS_ORIGINS", "*").split(",")
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])
store.init()
auth.seed()

# who may call what (see auth.py)
PLANNERS = Depends(auth.require("company", "authority"))
PUBLIC_STATUSES = ("under_review", "approved", "conditional")

LAYERS = {"districts", "telangana", "substations", "power_plants", "power_lines", "reservoirs", "stp",
          "industrial_areas", "waterways", "forests", "protected_areas"}


@app.get("/api/health")
def health():
    return {"ok": True, "ai": ai_enabled()}


@app.post("/api/auth/signin", response_model=Session)
def post_signin(body: SignIn):
    user = auth.sign_in(body.username, body.password)
    return {"token": auth.issue_token(user), "user": user}


@app.post("/api/auth/signup", response_model=Session)
def post_signup(body: SignUp):
    if body.district_id:
        try:
            get_region(body.district_id)
        except KeyError:
            raise HTTPException(422, "Unknown district")
    user = auth.sign_up(body)
    return {"token": auth.issue_token(user), "user": user}


@app.get("/api/auth/me", response_model=User)
def get_me(user: User = Depends(auth.current_user)):
    return user


@app.get("/api/auth/demo-accounts")
def get_demo_accounts():
    return auth.demo_accounts()


@app.get("/api/presets")
def presets():
    return {"cooling": COOLING_PRESETS, "dc_types": DC_TYPE_PRESETS, "factors": FACTORS, "evidence": "assumed"}


@app.get("/api/regions")
def regions():
    return list_regions()


@app.get("/api/facilities")
def facilities(region_id: str | None = None):
    return [f for f in load("facilities.json") if region_id is None or f.get("region_id") == region_id]


@app.get("/api/sites")
def sites():
    sold = store.sold_sites()
    return [{**s, "sold": s["id"] in sold} for s in list_sites()]


def _points(items, keys):
    return {"type": "FeatureCollection", "features": [
        {"type": "Feature", "geometry": {"type": "Point", "coordinates": [i["lon"], i["lat"]]},
         "properties": {k: i.get(k) for k in keys}} for i in items if i.get("lat") is not None]}


@app.get("/api/layers/{name}")
def layer(name: str):
    if name == "sites":
        sold = store.sold_sites()
        return _points([{**s, "ownership": s["land"]["ownership"], "zoning": s["land"]["zoning"],
                         "sold": s["id"] in sold} for s in list_sites()],
                       ("id", "name", "region_id", "district", "ownership", "zoning", "evidence", "sold"))
    if name == "groundwater":
        stages = {r["id"]: r.get("groundwater_stage_pct") or {} for r in list_regions()}
        return {"type": "FeatureCollection", "features": [
            {"type": "Feature", "geometry": f["geometry"], "properties": {
                "region_id": f["properties"]["region_id"], "name": f["properties"].get("name"),
                "stage_pct": stages.get(f["properties"]["region_id"], {}).get("value"),
                "category": groundwater_category(stages.get(f["properties"]["region_id"], {}).get("value")),
                "evidence": stages.get(f["properties"]["region_id"], {}).get("evidence", "unknown")}}
            for f in load("districts.geojson")["features"]]}
    if name == "datacentres":
        return _points(load("facilities.json"),
                       ("id", "name", "operator", "status", "it_mw", "jobs", "district", "region_id", "evidence"))
    if name not in LAYERS:
        raise HTTPException(404, f"Unknown layer '{name}'")
    try:
        return load(f"{name}.geojson")
    except FileNotFoundError:
        return {"type": "FeatureCollection", "features": [], "note": "Layer not available yet"}


@app.post("/api/footprint", response_model=Footprint)
def post_footprint(p: Proposal):
    return footprint(p)


@app.post("/api/recommend", response_model=list[SiteVerification], dependencies=[PLANNERS])
def post_recommend(req: Requirements):
    return recommend(req, region_of=_region_lookup(), sold=frozenset(store.sold_sites()))


@app.post("/api/choices", response_model=list[Choice], dependencies=[PLANNERS])
def post_choices(p: Proposal):
    _check_region(p)
    return choices(p, region_of=_region_lookup(p))


@app.get("/api/sites/{site_id}/verify", dependencies=[PLANNERS])
def get_verify(site_id: str):
    try:
        site = get_site(site_id)
    except KeyError:
        raise HTTPException(404, "Unknown site")
    land, water, power = verify_site(site)
    return {"site_id": site_id, "name": site["name"], "district": site["district"],
            "land": land, "water": water, "power": power}


@app.get("/api/verify-point", dependencies=[PLANNERS])
def get_verify_point(lat: float, lon: float):
    """Water and power screening for any clicked point. The land there is not verified."""
    region_id = region_at(lon, lat)
    if region_id is None:
        raise HTTPException(404, "That point is outside the Telangana districts we hold")
    region = get_region(region_id)
    land, water, power = verify_point(lon, lat, region["id"])
    return {"region_id": region["id"], "district": region.get("district") or region.get("name"),
            "lat": lat, "lon": lon, "pilot": region.get("pilot", False),
            "land": land, "water": water, "power": power, "nearby": nearby(lon, lat)}


@app.get("/api/sites/{site_id}/nearby", dependencies=[PLANNERS])
def get_site_nearby(site_id: str):
    try:
        site = get_site(site_id)
    except KeyError:
        raise HTTPException(404, "Unknown site")
    # some demo sites carry hand-entered (simulated) distances, which differ from the mapped features
    simulated = any(key in site.get(part, {}) for part, key in
                    (("power", "substation_km"), ("water", "reservoir_km"), ("water", "stp_km")))
    return {"site_id": site_id, "lat": site["lat"], "lon": site["lon"],
            "features": nearby(site["lon"], site["lat"]), "card_uses_simulated": simulated}


def _region_lookup(proposal: Proposal | None = None, exclude_id: str | None = None):
    """get_region that adds approved applications to the baseline (the ledger)."""
    apps = store.list_applications()

    def lookup(region_id: str) -> dict:
        region = get_region(region_id)
        mine = committed(apps, region["id"], lambda rid: get_region(rid)["id"], exclude_id, proposal)
        return committed_region(region, mine)

    return lookup


def _check_region(p: Proposal):
    try:
        get_region(p.region_id)
    except KeyError:
        raise HTTPException(404, f"Unknown region_id '{p.region_id}'")


@app.post("/api/simulate", response_model=SimulateResult, dependencies=[PLANNERS])
def post_simulate(p: Proposal, include_pending: bool = False):
    _check_region(p)
    return simulate(p, include_pending=include_pending, land_route=route_for_site(p.site_id),
                    region_of=_region_lookup(p))


@app.post("/api/optimise", response_model=list[FixOption], dependencies=[PLANNERS])
def post_optimise(p: Proposal):
    _check_region(p)
    return optimise(p, region_of=_region_lookup(p), land_route=route_for_site(p.site_id))


@app.post("/api/suggest", dependencies=[PLANNERS])
def post_suggest(p: Proposal):
    """Fix options plus AI-written advice for the authority (template text when AI is off)."""
    _check_region(p)
    lookup = _region_lookup(p)
    route = route_for_site(p.site_id)
    sim = simulate(p, land_route=route, region_of=lookup)
    options = optimise(p, region_of=lookup, land_route=route)
    return {"simulation": sim, "options": options, "advice": advise(sim, options)}


@app.post("/api/projection", dependencies=[PLANNERS])
def post_projection(req: ProjectionRequest):
    _check_region(req.proposal)
    return projection(req.proposal, req.growth, region_of=_region_lookup(req.proposal))


@app.post("/api/sensitivity", dependencies=[PLANNERS])
def post_sensitivity(p: Proposal):
    return sensitivity(p)


# Requests reach the authority offline, after the land and capacity procedures. Only the authority
# enters, reads and decides them; companies get site advice and do not apply through this platform.
AUTHORITY_ONLY = [Depends(auth.require("authority"))]


def _refuse_if_sold(site_id: str | None, own_id: str | None = None) -> None:
    holder = store.sold_sites().get(site_id) if site_id else None
    if holder is not None and holder.id != own_id:
        raise HTTPException(409, f"This site is already sold: {holder.company} was approved on it ({holder.id})")


@app.get("/api/applications", response_model=list[Application], dependencies=AUTHORITY_ONLY)
def list_applications():
    return store.list_applications()


@app.get("/api/applications/{app_id}", response_model=Application, dependencies=AUTHORITY_ONLY)
def get_application(app_id: str):
    a = store.get_application(app_id)
    if a is None:
        raise HTTPException(404, "Unknown application")
    return a


@app.post("/api/applications", response_model=Application, dependencies=AUTHORITY_ONLY)
def create_application(body: ApplicationCreate):
    _check_region(body.proposal)
    site_id = body.site_id or body.proposal.site_id
    _refuse_if_sold(site_id)
    sim = simulate(body.proposal, land_route=route_for_site(site_id), region_of=_region_lookup())
    a = Application(id=store.next_id(), company=body.company.strip(), site_id=site_id, proposal=body.proposal,
                    land_verified=body.land_verified, reference=(body.reference or "").strip() or None,
                    status="submitted", score=sim.score, verdict=sim.verdict,
                    submitted_at=datetime.now(timezone.utc).isoformat())
    return store.save_application(a)


@app.patch("/api/applications/{app_id}", response_model=Application)
def decide_application(app_id: str, body: ApplicationDecision,
                       user: User = Depends(auth.require("authority"))):
    a = store.get_application(app_id)
    if a is None:
        raise HTTPException(404, "Unknown application")
    approving = body.status in ("approved", "conditional")
    land_verified = a.land_verified if body.land_verified is None else body.land_verified
    if approving and not land_verified:
        raise HTTPException(422, "Confirm that the land purchase has been verified before approving")
    changed = approving and body.proposal is not None and body.proposal != a.proposal
    proposal = body.proposal if changed else a.proposal
    if changed and get_region(proposal.region_id)["id"] != get_region(a.proposal.region_id)["id"]:
        raise HTTPException(422, "A move to another area needs a new application with a chosen site")
    site_id = (proposal.site_id if changed else None) or a.site_id
    if approving:
        _refuse_if_sold(site_id, own_id=a.id)
    sim = simulate(proposal, land_route=route_for_site(site_id), region_of=_region_lookup(exclude_id=a.id))
    update = {"land_verified": land_verified, "status": body.status, "conditions": body.conditions, "score": sim.score, "verdict": sim.verdict,
              "proposal": proposal, "site_id": site_id}
    if changed:
        update["submitted_proposal"] = a.submitted_proposal or a.proposal
    return store.save_application(a.model_copy(update=update))


def _resource_summary(region: dict) -> dict:
    out = {}
    for key, r in region.get("resources", {}).items():
        lim, base = (r.get("limit") or {}).get("value"), (r.get("baseline") or {}).get("value")
        p = pressure(base, lim)
        out[key] = {"used": base, "limit": lim, "pressure": p, "status": status(p),
                    "evidence": (r.get("limit") or {}).get("evidence", "unknown")}
    return out


@app.get("/api/public/{region_id}")
def public_view(region_id: str):
    try:
        region = get_region(region_id)
    except KeyError:
        raise HTTPException(404, "Unknown region")
    current = _region_lookup()(region["id"])  # starting figures plus approved applications
    projects = [{"name": f["name"], "operator": f.get("operator"), "status": f["status"], "it_mw": f.get("it_mw"),
                 "buildout_it_mw": f.get("buildout_it_mw"), "jobs": f.get("jobs"),
                 "investment_cr": f.get("investment_cr"), "investment_note": f.get("investment_note"),
                 "location_precision": f.get("location_precision"), "evidence": f.get("evidence", "unknown"),
                 "source_id": f.get("source_id"), "source_url": f.get("source_url")}
                for f in load("facilities.json") if f.get("region_id") == region_id]
    for a in store.list_applications():
        # "submitted" proposals are private until the authority takes them up
        if a.proposal.region_id == region_id and a.status in ("approved", "conditional", "under_review"):
            sim = simulate(a.proposal)
            projects.append({"name": a.company, "operator": a.company, "status": f"application {a.status}",
                             "it_mw": a.proposal.it_mw, "jobs": None, "investment_cr": None, "evidence": "simulated",
                             "people_equivalent": sim.people_equivalent, "application_id": a.id,
                             "conditions": a.conditions if a.status == "conditional" else [],
                             "site_water_mld": round(sim.footprint.site_water_mld, 3),
                             "peak_mw": round(sim.footprint.peak_mw, 2),
                             "campus_ha": round(sim.footprint.campus_ha, 2)})
    jobs_known = [p["jobs"] for p in projects if p.get("jobs")]
    return {"region_id": region_id, "name": region["name"], "district": region.get("district"),
            "pilot": region.get("pilot", False), "projects": projects, "resources": _resource_summary(current),
            "resources_before_approvals": _resource_summary(region),
            "groundwater_stage_pct": region.get("groundwater_stage_pct"),
            "population": region.get("population"), "water_stress": region.get("water_stress"),
            "ledger": summarise(load("facilities.json"), region["id"]),
            "committed": current.get("committed"),
            "jobs_disclosed": sum(jobs_known) if jobs_known else None,
            "litres_per_person_per_day": LITRES_PER_PERSON_PER_DAY,
            "note": ("This pilot district's limits are simulated. " if region.get("pilot") else
                     "This district's limits are estimated by Zerova and are not official. ")
                    + "Jobs and investment shown only where publicly disclosed."}


@app.get("/api/analyst/summary")
def analyst_summary(user: User = Depends(auth.current_user)):
    facs = load("facilities.json")
    # only the authority may know about requests it has not yet taken up
    apps = [a for a in store.list_applications() if user.role == "authority" or a.status in PUBLIC_STATUSES]
    lookup = _region_lookup()
    rows = []
    for r in list_regions():
        mine = [f for f in facs if f.get("region_id") == r["id"]]
        jobs = [f["jobs"] for f in mine if f.get("jobs")]
        mw = [f["it_mw"] for f in mine if f.get("it_mw")]
        build = [f["buildout_it_mw"] for f in mine if f.get("buildout_it_mw")]
        by_status = {s: sum(1 for f in mine if f.get("status") == s)
                     for s in ("operating", "under_construction", "announced")}
        row = {"region_id": r["id"], "name": r["name"], "district": r.get("district"), "pilot": r.get("pilot", False),
               "groundwater_stage_pct": (r.get("groundwater_stage_pct") or {}).get("value"),
               "population": (r.get("population") or {}).get("value"),
               "water_stress_score": (r.get("water_stress") or {}).get("score"),
               "water_stress_label": (r.get("water_stress") or {}).get("label"),
               "facilities": len(mine), "facilities_by_status": by_status,
               "reported_it_mw": sum(mw) if mw else None, "reported_buildout_it_mw": sum(build) if build else None,
               "jobs_disclosed": sum(jobs) if jobs else None,
               "applications": sum(1 for a in apps if a.proposal.region_id == r["id"]),
               "investment_notes": sorted({f["investment_note"] for f in mine if f.get("investment_note")}),
               "ledger": summarise(facs, r["id"])}
        current = lookup(r["id"])
        row["committed"] = current.get("committed")
        for key, res in current.get("resources", {}).items():
            row[key] = pressure((res.get("baseline") or {}).get("value"), (res.get("limit") or {}).get("value"))
        rows.append(row)
    return {"regions": rows, "evidence": "mixed",
            "note": "Limits are simulated for the four pilot districts and estimated by Zerova elsewhere. None are official."}


@app.post("/api/feedback")
def post_feedback(body: Feedback):
    return {"ok": True, "received": store.add_feedback(body.model_dump())}
