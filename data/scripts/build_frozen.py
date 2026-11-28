"""Build the frozen data files the API reads (data/frozen/*.json).

Inputs:
  data/frozen/districts.geojson            from fetch_boundaries.py (real, geoBoundaries)
  data/frozen/osm_datacentres.geojson      from fetch_osm.py (real, OSM)
  data/demo/regions.json, data/demo/sites.json   simulated pilot limits and demo sites
  data/templates/groundwater_manual.csv    CGWB stage of extraction per district (filled by hand)
  data/templates/candidate_sites_manual.csv real land leads (filled by hand)
  data/templates/benefits_manual.csv       announced projects, jobs, investment (filled by hand)

Rule: never invent a number. Missing = null with evidence "unknown". Simulated values stay badged.
Run from repo root:  backend/.venv/Scripts/python data/scripts/build_frozen.py
"""
import csv
import json
from pathlib import Path

from shapely.geometry import Point, shape

ROOT = Path(__file__).resolve().parents[1]
FROZEN, DEMO, TEMPLATES = ROOT / "frozen", ROOT / "demo", ROOT / "templates"

# Simulated pilot service areas attached to real districts
PILOT = {"hyd-south": "tg-rangareddy", "hyd-north": "tg-medchal",
         "west-cluster": "tg-sangareddy", "east-cluster": "tg-yadadri-bhongiri"}
UNKNOWN = {"value": None, "evidence": "unknown"}

# ---- Zerova's estimates for the districts outside the pilot. Not official figures.
# Every number below is our own assumption; the Methodology page states the same formulas.
ESTIMATE_SOURCE = "Estimated by Zerova, not official"
ASSUMED_MVA = {400: 630, 220: 300, 132: 100}   # transformer capacity by the highest voltage class reached
POWER_FACTOR = 0.9
GRID_IN_USE = 0.70               # share of that capacity assumed already loaded
FRESHWATER_SHARE = 0.01          # share of CGWB groundwater for future use assumed open to large new users
FRESHWATER_IN_USE = 0.50
LITRES_PER_PERSON = 135
SEWAGE_RETURN = 0.80             # share of water used that becomes sewage
REUSABLE_SHARE = 0.10            # share of that sewage assumed treated and free for reuse
RECLAIMED_IN_USE = 0.20


def _estimate(limit, in_use):
    if not limit:
        return {"limit": UNKNOWN, "baseline": UNKNOWN}
    tag = {"evidence": "estimated", "source_id": ESTIMATE_SOURCE}
    return {"limit": {"value": round(limit, 2), **tag}, "baseline": {"value": round(limit * in_use, 2), **tag}}


def estimated_resources(substation_kv, gw_available_ham, population):
    """Limit and existing use for one district. A missing input leaves that limit unknown.
    Land is never estimated: no source says how much land a district can give to data centres."""
    mva = sum(next((cap for floor, cap in ASSUMED_MVA.items() if (kv or 0) >= floor), 0) for kv in substation_kv)
    fresh = gw_available_ham * 10 / 365 * FRESHWATER_SHARE if gw_available_ham else None  # 1 ha-m = 10 million litres
    reuse = population * LITRES_PER_PERSON * SEWAGE_RETURN * REUSABLE_SHARE / 1e6 if population else None
    return {"grid_mw": _estimate(mva * POWER_FACTOR, GRID_IN_USE),
            "freshwater_mld": _estimate(fresh, FRESHWATER_IN_USE),
            "reclaimed_mld": _estimate(reuse, RECLAIMED_IN_USE),
            "land_ha": {"limit": UNKNOWN, "baseline": UNKNOWN}}

# CGWB "Dynamic Ground Water Resources of Telangana State, 2024": state stage of extraction 45.91%.
# Used only for districts whose own figure has not been entered in groundwater_manual.csv.
STATE_GW = {"value": 45.91, "evidence": "reported", "scope": "state average",
            "source_id": "CGWB Dynamic Ground Water Resources of Telangana State 2024 (state average)",
            "source_url": "https://cgwb.gov.in/cgwbpnm/publication-detail/1541"}


def read_csv(name):
    path = TEMPLATES / name
    if not path.exists():
        return []
    with path.open(encoding="utf-8-sig", newline="") as f:
        return [r for r in csv.DictReader(f) if any((v or "").strip() for v in r.values())]


def num(v):
    try:
        return float(str(v).replace(",", "").strip())
    except (TypeError, ValueError):
        return None


def load_geo(name):
    p = FROZEN / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"features": []}


def main():
    districts = load_geo("districts.geojson")["features"]
    shapes = [(f["properties"], shape(f["geometry"])) for f in districts]

    def district_of(lon, lat):
        pt = Point(lon, lat)
        return next((p for p, s in shapes if s.contains(pt)), None)

    by_name = {p["name"].lower(): p for p, _ in shapes}

    def match_district(name):
        n = (name or "").strip().lower()
        return by_name.get(n) or next((p for k, p in by_name.items() if n and (n in k or k in n)), None)

    # ---- groundwater (CGWB, manual sheet) ----
    gw, gw_available = {}, {}
    for r in read_csv("groundwater_manual.csv"):
        d = match_district(r.get("district"))
        if d and num(r.get("net_availability_ham")) is not None:
            gw_available[d["id"]] = num(r.get("net_availability_ham"))
        stage = num(r.get("stage_of_extraction_pct"))
        if d and stage is not None:
            gw[d["id"]] = {"value": stage, "evidence": "reported", "scope": "district",
                           "source_id": r.get("source_url") or "cgwb"}

    # ---- population (WorldPop) and water stress (WRI Aqueduct) per district, if built ----
    def per_district(name, key):
        p = FROZEN / name
        if not p.exists():
            return {}
        return {r["region_id"]: r for r in json.loads(p.read_text(encoding="utf-8"))[key]}

    pop = per_district("population.json", "districts")
    stress = per_district("water_stress.json", "districts")

    # ---- regions: one per district; pilot districts carry simulated limits ----
    demo_regions = {r["id"]: r for r in json.loads((DEMO / "regions.json").read_text(encoding="utf-8"))}
    pilot_by_district = {v: k for k, v in PILOT.items()}
    substation_kv = {p["id"]: [] for p, _ in shapes}
    for f in load_geo("substations.geojson")["features"]:
        d = district_of(*f["geometry"]["coordinates"])
        if d:
            substation_kv[d["id"]].append(f["properties"].get("kv"))
    regions = []
    for p, s in shapes:
        demo = demo_regions.get(pilot_by_district.get(p["id"], ""), None)
        if demo:
            resources = demo["resources"]
            name = f"{p['name']} pilot service area"
        else:
            resources = estimated_resources(substation_kv[p["id"]], gw_available.get(p["id"]),
                                            pop.get(p["id"], {}).get("population"))
            name = p["name"]
        regions.append({"id": p["id"], "name": name, "district": p["name"], "centroid": p["centroid"],
                        "pilot": bool(demo), "evidence": "simulated" if demo else "estimated",
                        "groundwater_stage_pct": gw.get(p["id"], STATE_GW),
                        "population": ({"value": pop[p["id"]]["population"], "year": 2025, "evidence": "estimated",
                                        "source_id": "WorldPop R2025A"} if p["id"] in pop else UNKNOWN),
                        "water_stress": ({k: stress[p["id"]][k] for k in ("score", "category", "label", "raw")}
                                         | {"evidence": "reported", "source_id": "WRI Aqueduct 4.0 baseline"}
                                         if p["id"] in stress else UNKNOWN),
                        "resources": resources, "jobs_per_project": UNKNOWN})
    regions.sort(key=lambda r: (not r["pilot"], r["name"]))
    (FROZEN / "regions.json").write_text(json.dumps(regions, indent=1), encoding="utf-8")

    # ---- sites: demo sites placed in pilot districts + real manual leads ----
    centroid = {p["id"]: p["centroid"] for p, _ in shapes}
    sites = []
    for i, s in enumerate(json.loads((DEMO / "sites.json").read_text(encoding="utf-8"))):
        rid = PILOT[s["region_id"]]
        lon, lat = centroid[rid]
        s = {**s, "region_id": rid, "district": next(p["name"] for p, _ in shapes if p["id"] == rid),
             "lon": round(lon + 0.004 * (i + 1), 5), "lat": round(lat + 0.003 * (i + 1), 5)}
        sites.append(s)
    for i, r in enumerate(read_csv("candidate_sites_manual.csv")):
        lat, lon = num(r.get("lat")), num(r.get("lon"))
        if lat is None or lon is None:
            continue
        d = district_of(lon, lat) or match_district(r.get("district"))
        if not d:
            continue
        ev = lambda v: {"value": num(v), "evidence": "reported" if num(v) is not None else "unknown"}  # noqa: E731
        sites.append({
            "id": r.get("site_id") or f"lead-{i + 1}", "name": r.get("name") or f"Lead {i + 1}",
            "region_id": d["id"], "district": d["name"], "lat": lat, "lon": lon, "evidence": "reported",
            "source_url": r.get("source_url"), "date_checked": r.get("date_checked"),
            "land": {"zoning": (r.get("zoning") or "unknown").strip().lower() or "unknown",
                     "ownership": (r.get("ownership") or "unknown").strip().lower() or "unknown",
                     "listing": (r.get("listing") or "lead").strip().lower() or "lead",
                     "area_acres": ev(r.get("area_acres")), "price_cr": ev(r.get("price_cr"))},
            "water": {}, "power": {},
        })
    # Named industrial estates mapped in OpenStreetMap: tagged industrial, everything else to confirm
    # Only names that denote an industrial estate or park. OSM also tags occupied businesses
    # (depots, farms, dairies, godowns) as industrial; those are not land a developer can get.
    import re
    estate = re.compile(r"industrial (area|estate|park|development|zone|cluster)|\bIDA\b|\bSEZ\b|\bTGIIC\b|\bTSIIC\b|"
                        r"\bAPIIC\b|(tech|science|pharma|it|software|electronics|hardware|textile|food|logistics) "
                        r"(park|city)|genome valley", re.I)
    seen = {s["name"].lower() for s in sites}
    for f in load_geo("industrial_areas.geojson")["features"]:
        name = f["properties"].get("name")
        if not name or name.lower() in seen or not estate.search(name):
            continue
        lon, lat = f["geometry"]["coordinates"]
        d = district_of(lon, lat)
        if not d:
            continue
        seen.add(name.lower())
        sites.append({
            "id": f["properties"]["id"], "name": name, "region_id": d["id"], "district": d["name"],
            "lat": lat, "lon": lon, "evidence": "reported", "source_id": "osm",
            "land": {"zoning": "industrial", "ownership": "unknown", "listing": "lead",
                     "area_acres": UNKNOWN, "price_cr": UNKNOWN},
            "water": {}, "power": {},
        })
    (FROZEN / "sites.json").write_text(json.dumps(sites, indent=1), encoding="utf-8")

    # ---- facilities: OSM-mapped data centres + announced projects from the benefits sheet ----
    facilities = []
    # 1) India data centre research inventory (pdez90/india-datacentre-ej, CC BY-NC 4.0)
    inv_path = ROOT / "raw" / "dc_inventory.csv"
    status_map = {"operating": "operating", "under construction": "under_construction",
                  "announced (planned)": "announced", "announced": "announced", "cancelled": "cancelled"}
    if inv_path.exists():
        with inv_path.open(encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                if (r.get("state_current") or "").strip().lower() != "telangana":
                    continue
                lat, lon = num(r.get("latitude")), num(r.get("longitude"))
                if lat is None or lon is None:
                    continue
                d = district_of(lon, lat)
                facilities.append({
                    "id": r["facility_id"], "campus_id": f"{(r.get('operator') or '').lower()}@{lat:.3f},{lon:.3f}",
                    "name": r["facility_name"], "operator": r.get("operator"), "facility_type": r.get("facility_type"),
                    "status": status_map.get((r.get("status") or "").strip().lower(), (r.get("status") or "unknown").lower()),
                    "it_mw": num(r.get("mw_it_reported_current")), "buildout_it_mw": num(r.get("mw_it_reported_buildout")),
                    "mw_note": r.get("mw_basis") or None, "opened_year": num(r.get("opened_year")),
                    "confidence": r.get("confidence"), "location_precision": r.get("location_precision"),
                    "region_id": d["id"] if d else None, "district": d["name"] if d else r.get("district_2015"),
                    "lat": lat, "lon": lon, "jobs": None, "evidence": "reported",
                    "source_id": "india-datacentre-ej inventory (CC BY-NC 4.0)", "source_url": r.get("source_url")})
    inv_ops = {(f["operator"] or "").lower() for f in facilities}

    # 2) India AI Data Center Tracker (MIT): Telangana AI projects not already in the inventory
    tracker_path = ROOT / "raw" / "ai_dc_tracker.json"
    if tracker_path.exists():
        tmap = {"operational": "operating", "under construction": "under_construction", "announced": "announced",
                "planned": "announced", "proposed": "announced"}
        for t in json.loads(tracker_path.read_text(encoding="utf-8")).get("facilities", []):
            if (t.get("state") or "").strip().lower() != "telangana" and \
                    "hyderabad" not in (t.get("city") or "").lower():
                continue
            op = (t.get("operator") or "").lower()
            first = op.split()[0] if op.split() else ""
            if op and any(op in o or o in op or (len(first) > 3 and o.startswith(first)) for o in inv_ops if o):
                continue  # same operator already listed with a precise site
            lat, lon = t.get("lat"), t.get("lng")
            d = district_of(lon, lat) if lat and lon else match_district(t.get("city"))
            precise = bool(lat and lon) and not (abs(lat - 17.385) < 1e-3 and abs(lon - 78.4867) < 1e-3)
            if not (lat and lon) and d:
                lon, lat = centroid[d["id"]]
            sources = t.get("sources") or []
            facilities.append({
                "id": f"tracker-{t['id']}", "campus_id": f"tracker-{t['id']}", "name": t.get("name"),
                "operator": t.get("operator"), "facility_type": t.get("type"),
                "status": tmap.get((t.get("status") or "").lower(), (t.get("status") or "unknown").lower()),
                "it_mw": None, "buildout_it_mw": t.get("capacityMW"),
                "mw_note": "Capacity as announced; IT vs facility load not stated", "investment_note": t.get("investmentDisplay"),
                "announced": t.get("announcedDate"), "location_precision": "site" if precise else "city",
                "region_id": d["id"] if d else None, "district": d["name"] if d else None,
                "lat": lat, "lon": lon, "jobs": None, "evidence": "reported", "source_id": "india-ai-datacenter-tracker (MIT)",
                "source_url": (sources[0].get("url") if sources and isinstance(sources[0], dict) else (sources[0] if sources else None))})

    # 3) OpenStreetMap data centres not already covered (more than 1 km from a listed facility)
    def near_existing(lon, lat):
        return any(abs(f["lon"] - lon) < 0.01 and abs(f["lat"] - lat) < 0.01 for f in facilities if f.get("lat"))

    for f in load_geo("osm_datacentres.geojson")["features"]:
        lon, lat = f["geometry"]["coordinates"]
        if near_existing(lon, lat):
            continue
        d = district_of(lon, lat)
        facilities.append({"id": f["properties"]["id"], "campus_id": f["properties"]["id"],
                           "name": f["properties"].get("name") or "Data centre (name not mapped)",
                           "operator": f["properties"].get("operator"), "status": "operating",
                           "it_mw": None, "region_id": d["id"] if d else None, "district": d["name"] if d else None,
                           "lat": lat, "lon": lon, "jobs": None, "evidence": "reported", "source_id": "osm"})
    # 4) Team benefits sheet: add disclosed jobs / investment to a listed facility of the same operator;
    #    only operators not already listed become new "announced" entries (district-level location).
    def op_key(name):
        words = [w for w in (name or "").lower().replace("(", " ").replace(")", " ").split() if len(w) > 2]
        return words[0] if words else ""

    benefits_used = 0
    for i, r in enumerate(read_csv("benefits_manual.csv")):
        jobs, inv, mw = num(r.get("jobs_promised")), num(r.get("investment_inr_crore")), num(r.get("it_mw"))
        key = op_key(r.get("operator"))
        match = [f for f in facilities if key and op_key(f.get("operator")) == key]
        if match:
            target = max(match, key=lambda f: f.get("buildout_it_mw") or f.get("it_mw") or 0)
            if jobs is not None:
                target["jobs"] = jobs
            if inv is not None:
                target["investment_cr"] = inv
            target.setdefault("benefit_sources", []).append(r.get("source_url"))
            benefits_used += 1
            continue
        d = match_district(r.get("district"))
        c = centroid.get(d["id"]) if d else None
        facilities.append({"id": f"announced-{i + 1}", "campus_id": f"announced-{i + 1}",
                           "name": r.get("project_name") or r.get("operator") or f"Announced project {i + 1}",
                           "operator": r.get("operator"), "status": "announced", "it_mw": None,
                           "buildout_it_mw": mw, "investment_cr": inv, "jobs": jobs,
                           "region_id": d["id"] if d else None, "district": d["name"] if d else r.get("district"),
                           "lat": c[1] if c else None, "lon": c[0] if c else None, "location_precision": "district",
                           "announced": r.get("announcement_date"), "source_url": r.get("source_url"),
                           "evidence": "reported", "source_id": "team benefits sheet"})
        benefits_used += 1
    print(f"benefits sheet rows applied: {benefits_used}")
    facilities = [f for f in facilities if f["lat"] is not None and f.get("region_id")]
    (FROZEN / "facilities.json").write_text(json.dumps(facilities, indent=1), encoding="utf-8")
    print(f"regions {len(regions)} ({sum(r['pilot'] for r in regions)} pilot), sites {len(sites)}, "
          f"facilities {len(facilities)}, groundwater rows {len(gw)}")


if __name__ == "__main__":
    main()
