"""Zerova / TerraGrid API. Run: uvicorn app.main:app --reload --port 8000 (from backend/)."""
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .constants import COOLING_PRESETS, DC_TYPE_PRESETS, FACTORS, LITRES_PER_PERSON_PER_DAY
from .data_loader import get_site, list_regions, list_sites, load
from .engine.footprint import footprint
from .engine.montecarlo import sensitivity
from .engine.optimise import optimise
from .engine.pressure import pressure, status
from .engine.projection import projection
from .engine.recommend import recommend
from .engine.simulate import simulate
from .engine.verify import verify_site
from .schemas import (Application, ApplicationCreate, ApplicationDecision, Feedback, Footprint, FixOption,
                      ProjectionRequest, Proposal, Requirements, SimulateResult, SiteVerification)

app = FastAPI(title="Zerova API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

# In-memory stores for the demo. TODO: move to SQLite so restarts keep data.
APPLICATIONS: dict[str, Application] = {a["id"]: Application(**a) for a in load("applications.json")}
FEEDBACK: list[dict] = []


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/presets")
def presets():
    return {"cooling": COOLING_PRESETS, "dc_types": DC_TYPE_PRESETS, "factors": FACTORS, "evidence": "assumed"}


@app.get("/api/regions")
def regions():
    return list_regions()


@app.get("/api/facilities")
def facilities(district: str | None = None):
    items = load("facilities.json")
    return [f for f in items if district is None or f.get("district") == district]


@app.get("/api/sites")
def sites():
    return list_sites()


@app.get("/api/layers/{name}")
def layer(name: str):
    if name == "sites":
        feats = [{"type": "Feature", "geometry": {"type": "Point", "coordinates": [s["lon"], s["lat"]]},
                  "properties": {"id": s["id"], "name": s["name"], "ownership": s["land"]["ownership"],
                                 "zoning": s["land"]["zoning"], "evidence": s.get("evidence", "simulated")}}
                 for s in list_sites()]
        return {"type": "FeatureCollection", "features": feats}
    if name == "datacentres":
        feats = [{"type": "Feature", "geometry": {"type": "Point", "coordinates": [f["lon"], f["lat"]]},
                  "properties": {k: f.get(k) for k in ("id", "name", "status", "it_mw", "district", "evidence")}}
                 for f in load("facilities.json")]
        return {"type": "FeatureCollection", "features": feats}
    try:
        return load(f"{name}.geojson")
    except FileNotFoundError:
        raise HTTPException(404, f"Layer '{name}' not available yet")


@app.post("/api/footprint", response_model=Footprint)
def post_footprint(p: Proposal):
    return footprint(p)


@app.post("/api/recommend", response_model=list[SiteVerification])
def post_recommend(req: Requirements):
    return recommend(req)


@app.get("/api/sites/{site_id}/verify")
def get_verify(site_id: str):
    try:
        site = get_site(site_id)
    except KeyError:
        raise HTTPException(404, "Unknown site")
    land, water, power = verify_site(site)
    return {"site_id": site_id, "name": site["name"], "land": land, "water": water, "power": power}


@app.post("/api/simulate", response_model=SimulateResult)
def post_simulate(p: Proposal, include_pending: bool = False):
    return simulate(p, include_pending=include_pending)


@app.post("/api/optimise", response_model=list[FixOption])
def post_optimise(p: Proposal):
    return optimise(p)


@app.post("/api/projection")
def post_projection(req: ProjectionRequest):
    return projection(req.proposal, req.growth)


@app.post("/api/sensitivity")
def post_sensitivity(p: Proposal):
    return sensitivity(p)


@app.get("/api/applications", response_model=list[Application])
def list_applications():
    return sorted(APPLICATIONS.values(), key=lambda a: a.submitted_at, reverse=True)


@app.post("/api/applications", response_model=Application)
def create_application(body: ApplicationCreate):
    sim = simulate(body.proposal)
    app_id = f"APP-{len(APPLICATIONS) + 1:03d}"
    a = Application(id=app_id, company=body.company, site_id=body.site_id, proposal=body.proposal,
                    score=sim.score, verdict=sim.verdict, submitted_at=datetime.now(timezone.utc).isoformat())
    APPLICATIONS[app_id] = a
    return a


@app.patch("/api/applications/{app_id}", response_model=Application)
def decide_application(app_id: str, body: ApplicationDecision):
    if app_id not in APPLICATIONS:
        raise HTTPException(404, "Unknown application")
    a = APPLICATIONS[app_id].model_copy(update={"status": body.status, "conditions": body.conditions})
    APPLICATIONS[app_id] = a
    return a


@app.get("/api/public/{region_id}")
def public_view(region_id: str):
    region = next((r for r in list_regions() if r["id"] == region_id), None)
    if region is None:
        raise HTTPException(404, "Unknown region")
    projects = [{"name": f["name"], "status": f["status"], "it_mw": f.get("it_mw"), "jobs": f.get("jobs"),
                 "evidence": f.get("evidence", "unknown")}
                for f in load("facilities.json") if f.get("region_id") == region_id]
    for a in APPLICATIONS.values():
        if a.proposal.region_id == region_id and a.status in ("approved", "conditional"):
            sim = simulate(a.proposal)
            projects.append({"name": a.company, "status": a.status, "it_mw": a.proposal.it_mw,
                             "jobs": None, "evidence": "simulated",
                             "people_equivalent": sim.people_equivalent})
    resources = {}
    for key, r in region.get("resources", {}).items():
        lim, base = (r.get("limit") or {}).get("value"), (r.get("baseline") or {}).get("value")
        p = pressure(base, lim)
        resources[key] = {"used": base, "limit": lim, "pressure": p, "status": status(p),
                          "evidence": (r.get("limit") or {}).get("evidence", "unknown")}
    return {"region_id": region_id, "name": region["name"], "district": region.get("district"),
            "projects": projects, "resources": resources,
            "litres_per_person_per_day": LITRES_PER_PERSON_PER_DAY,
            "note": "Demo limits are simulated. Jobs shown only where disclosed."}


@app.get("/api/analyst/summary")
def analyst_summary():
    out = []
    for r in list_regions():
        row = {"region_id": r["id"], "name": r["name"], "district": r.get("district")}
        for key, res in r.get("resources", {}).items():
            row[key] = pressure((res.get("baseline") or {}).get("value"), (res.get("limit") or {}).get("value"))
        row["facilities"] = sum(1 for f in load("facilities.json") if f.get("region_id") == r["id"])
        out.append(row)
    return {"regions": out, "evidence": "simulated"}


@app.post("/api/feedback")
def post_feedback(body: Feedback):
    FEEDBACK.append(body.model_dump())
    return {"ok": True, "received": len(FEEDBACK)}
