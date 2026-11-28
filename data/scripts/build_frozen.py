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
    gw = {}
    for r in read_csv("groundwater_manual.csv"):
        d = match_district(r.get("district"))
        stage = num(r.get("stage_of_extraction_pct"))
        if d and stage is not None:
            gw[d["id"]] = {"value": stage, "evidence": "reported", "scope": "district",
                           "source_id": r.get("source_url") or "cgwb"}

    # ---- regions: one per district; pilot districts carry simulated limits ----
    demo_regions = {r["id"]: r for r in json.loads((DEMO / "regions.json").read_text(encoding="utf-8"))}
    pilot_by_district = {v: k for k, v in PILOT.items()}
    regions = []
    for p, s in shapes:
        demo = demo_regions.get(pilot_by_district.get(p["id"], ""), None)
        if demo:
            resources = demo["resources"]
            name = f"{p['name']} pilot service area"
        else:
            resources = {k: {"limit": UNKNOWN, "baseline": UNKNOWN} for k in
                         ("grid_mw", "freshwater_mld", "reclaimed_mld", "land_ha")}
            name = p["name"]
        regions.append({"id": p["id"], "name": name, "district": p["name"], "centroid": p["centroid"],
                        "pilot": bool(demo), "evidence": "simulated" if demo else "unknown",
                        "groundwater_stage_pct": gw.get(p["id"], STATE_GW),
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
    # Named industrial estates mapped in OpenStreetMap: zoned industrial, everything else to confirm
    seen = {s["name"].lower() for s in sites}
    for f in load_geo("industrial_areas.geojson")["features"]:
        name = f["properties"].get("name")
        if not name or name.lower() in seen:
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
    for f in load_geo("osm_datacentres.geojson")["features"]:
        lon, lat = f["geometry"]["coordinates"]
        d = district_of(lon, lat)
        facilities.append({"id": f["properties"]["id"], "campus_id": f["properties"]["id"],
                           "name": f["properties"].get("name") or "Data centre (name not mapped)",
                           "operator": f["properties"].get("operator"), "status": "operating",
                           "it_mw": None, "region_id": d["id"] if d else None, "district": d["name"] if d else None,
                           "lat": lat, "lon": lon, "jobs": None, "evidence": "reported", "source_id": "osm"})
    for i, r in enumerate(read_csv("benefits_manual.csv")):
        d = match_district(r.get("district"))
        c = centroid.get(d["id"]) if d else None
        facilities.append({"id": f"announced-{i + 1}", "campus_id": f"announced-{i + 1}",
                           "name": r.get("project_name") or r.get("operator") or f"Announced project {i + 1}",
                           "operator": r.get("operator"), "status": "announced", "it_mw": num(r.get("it_mw")),
                           "investment_cr": num(r.get("investment_inr_crore")), "jobs": num(r.get("jobs_promised")),
                           "region_id": d["id"] if d else None, "district": d["name"] if d else r.get("district"),
                           "lat": c[1] if c else None, "lon": c[0] if c else None, "location_precision": "district",
                           "announced": r.get("announcement_date"), "source_url": r.get("source_url"),
                           "evidence": "reported"})
    facilities = [f for f in facilities if f["lat"] is not None]
    (FROZEN / "facilities.json").write_text(json.dumps(facilities, indent=1), encoding="utf-8")
    print(f"regions {len(regions)} ({sum(r['pilot'] for r in regions)} pilot), sites {len(sites)}, "
          f"facilities {len(facilities)}, groundwater rows {len(gw)}")


if __name__ == "__main__":
    main()
