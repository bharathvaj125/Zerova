"""Export what the app uses as clean CSV files, one per category.

Reads data/frozen, data/templates and the engine constants, so the files cannot drift from the app.
Writes frontend/public/data/*.csv (downloadable from the Methodology page).
Run from repo root, after build_frozen.py and build_district_facts.py:
    backend/.venv/Scripts/python data/scripts/export_csv.py
"""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FROZEN, TEMPLATES, DEMO = ROOT / "data" / "frozen", ROOT / "data" / "templates", ROOT / "data" / "demo"
OUT = ROOT / "frontend" / "public" / "data"
sys.path.insert(0, str(ROOT / "backend"))
from app import constants as C  # noqa: E402
from app.engine.nature import nature_check  # noqa: E402
from app.engine.verify import groundwater_category  # noqa: E402


def read(name):
    return json.loads((FROZEN / name).read_text(encoding="utf-8"))


def sheet(name):
    with (TEMPLATES / name).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def write(name, rows):
    with (OUT / name).open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    return len(rows)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    regions = sorted(read("regions.json"), key=lambda r: r["district"])
    facts = json.loads((ROOT / "frontend" / "src" / "data" / "districtFacts.json").read_text(encoding="utf-8"))
    counts = {}

    rows = []
    for r in regions:
        f, ws = facts[r["id"]], r["water_stress"]
        stage = r["groundwater_stage_pct"]["value"]
        rows.append({"district": r["district"], "groundwater_extraction_pct": stage,
                     "groundwater_category": groundwater_category(stage),
                     "groundwater_available_for_future_use_mld": f["groundwater_available_mld"],
                     "water_stress_score_0_to_5": ws.get("score"), "water_stress_class": ws.get("label"),
                     "reservoirs_mapped": f["reservoirs"], "sewage_plants_mapped": f["stp"],
                     "sources": "CGWB 2024; WRI Aqueduct 4.0; OpenStreetMap"})
    counts["water"] = write("1_water_by_district.csv", rows)

    counts["power"] = write("2_power_by_district.csv", [
        {"district": r["district"], "substations_mapped": facts[r["id"]]["substations"],
         "substations_220kv_or_higher": facts[r["id"]]["substations_220kv"],
         "highest_mapped_voltage_kv": facts[r["id"]]["max_kv"], "power_plants_mapped": facts[r["id"]]["power_plants"],
         "source": "OpenStreetMap (zero means none mapped, not none exists)"} for r in regions])

    counts["land"] = write("3_land_by_district.csv", [
        {"district": r["district"], "area_km2": facts[r["id"]]["area_km2"],
         "tgiic_vacant_plots": facts[r["id"]]["vacant_plots"], "tgiic_vacant_plot_area_ha": facts[r["id"]]["vacant_plot_ha"],
         "sources": "geoBoundaries; TGIIC (blank means not listed)"} for r in regions])

    counts["people"] = write("4_people_by_district.csv", [
        {"district": r["district"], "population_2025_estimate": r["population"]["value"],
         "people_per_km2": round(r["population"]["value"] / facts[r["id"]]["area_km2"], 1),
         "source": "WorldPop R2025A"} for r in regions])

    limits = []
    for r in regions:
        for key, label, unit in (("grid_mw", "Grid power", "MW"), ("freshwater_mld", "Freshwater", "MLD"),
                                 ("reclaimed_mld", "Treated water", "MLD"), ("land_ha", "Land", "ha")):
            res = r["resources"][key]
            limit, base = res["limit"]["value"], res["baseline"]["value"]
            kind = res["limit"]["evidence"]
            limits.append({"district": r["district"], "resource": label, "unit": unit, "limit": limit,
                           "assumed_in_use": base,
                           "spare_before_approvals": None if limit is None or base is None else round(limit - base, 2),
                           "evidence": kind,
                           "basis": {"simulated": "Simulated pilot service area, not official",
                                     "estimated": "Estimated by Zerova, not official"}.get(kind, "Not available")})
    counts["limits"] = write("5_capacity_limits_by_district.csv", limits)

    cover = read("land_cover.json")["sites"]
    leads = {r["site_id"] for r in sheet("candidate_sites_manual.csv")}
    sites = []
    for s in read("sites.json"):
        origin = ("Demo site (made up, placed near district centre)" if s["id"].startswith("demo-")
                  else "Team land-lead sheet (typed by hand, unverified)" if s["id"] in leads
                  else "OpenStreetMap industrial estate (single point)")
        c = cover.get(s["id"], {})
        nature = None if s["evidence"] == "simulated" else nature_check(s["lon"], s["lat"])
        sites.append({"site_id": s["id"], "name": s["name"], "district": s["district"], "lat": s["lat"], "lon": s["lon"],
                      "origin": origin, "zoning": s["land"]["zoning"], "ownership": s["land"]["ownership"],
                      "listing": s["land"]["listing"], "evidence": s["evidence"],
                      "land_cover_dominant_500m": c.get("dominant"), "land_cover_flag": c.get("flag"),
                      "river_or_canal_km": nature and nature.waterway_km.value,
                      "forest_km": nature and nature.forest_km.value,
                      "protected_area_km": nature and nature.protected_km.value,
                      "nature_warnings": nature and " | ".join(nature.flags)})
    counts["sites"] = write("6_candidate_sites.csv", sites)

    counts["datacentres"] = write("7_data_centres.csv", [
        {k: f.get(k) for k in ("id", "name", "operator", "status", "district", "lat", "lon", "location_precision",
                               "it_mw", "buildout_it_mw", "source_id", "source_url")}
        for f in read("facilities.json")])

    rules = []

    def rule(group, name, value, unit="", evidence="assumed", note=""):
        rules.append({"group": group, "name": name, "value": value, "unit": unit, "evidence": evidence, "source_or_note": note})

    for key, f in C.FACTORS.items():
        rule("Emission and intensity factors", key, f["value"], f["unit"], f["evidence"], f["source"])
    for key, p in C.COOLING_PRESETS.items():
        for field in ("pue_annual", "pue_peak", "wue"):
            rule("Cooling presets", f"{key} {field}", p[field], "L/kWh" if field == "wue" else "ratio")
    for key, p in C.DC_TYPE_PRESETS.items():
        rule("Data centre types", f"{key} utilisation", p["utilization"], "share")
    rule("Verdict thresholds", "warning at", C.WARNING_AT, "share of limit")
    rule("Verdict thresholds", "breach at", C.BREACH_AT, "share of limit")
    for share, score in C.SCORE_POINTS:
        rule("Impact score curve", f"score when {share:.0%} of limit is used", score, "points")
    for key, v in C.SITE_FIT_WEIGHTS.items():
        rule("Site ranking weights", key, v, "share")
    for key, v in C.GROWTH_RATES.items():
        rule("Projection scenarios", f"{key} yearly demand growth", v, "share")
    rule("Projection scenarios", "Monte Carlo samples", C.MONTE_CARLO_SAMPLES, "runs")
    import re
    build = (ROOT / "data" / "scripts" / "build_frozen.py").read_text(encoding="utf-8")
    for name in ("POWER_FACTOR", "GRID_IN_USE", "FRESHWATER_SHARE", "FRESHWATER_IN_USE", "LITRES_PER_PERSON",
                 "SEWAGE_RETURN", "REUSABLE_SHARE", "RECLAIMED_IN_USE"):
        rule("District estimates", name.lower(), float(re.search(rf"^{name} = ([\d.]+)", build, re.M).group(1)))
    for kv, mva in ((400, 630), (220, 300), (132, 100)):
        rule("District estimates", f"assumed capacity of a substation reaching {kv} kV", mva, "MVA")
    for key, km in C.NATURE_WARNING_KM.items():
        rule("Nature warnings", f"warn when a mapped {key} is within", km, "km", "assumed", "Screening choice, not a legal buffer")
    counts["rules"] = write("8_rules_and_assumptions.csv", rules)

    n = lambda name: len(read(f"{name}.geojson")["features"])  # noqa: E731
    inventory = sum(1 for f in read("facilities.json") if str(f.get("source_id", "")).startswith("india-datacentre-ej"))
    catalogue = [dict(zip(("category", "dataset", "input_format", "file_in_repo", "records_used", "used_for",
                           "evidence", "source", "licence", "limitation"), row)) for row in [
        ("Boundaries", "District boundaries", "GeoJSON", "data/frozen/districts.geojson", "33 districts",
         "Maps; placing every point in a district", "reported", "geoBoundaries", "ODbL 1.0", "Simplified shapes"),
        ("Water", "Groundwater assessment 2024", "PDF, extracted to CSV", "data/templates/groundwater_manual.csv", "33 districts",
         "Groundwater category, site screening, freshwater estimate", "reported", "CGWB", "Government of India", "District level, not plot level"),
        ("Water", "Baseline water stress", "Geodatabase", "data/frozen/water_stress.json", "33 districts",
         "District water stress on maps and dashboards", "reported", "WRI Aqueduct 4.0", "CC BY 4.0", "Risk indicator, not a water volume"),
        ("Water", "Reservoirs and sewage plants", "OpenStreetMap API", "data/frozen/reservoirs.geojson, stp.geojson",
         f"{n('reservoirs')} reservoirs, {n('stp')} sewage plants", "Distance to water; map layers; district counts", "reported",
         "OpenStreetMap", "ODbL 1.0", "Incomplete mapping; no capacity"),
        ("Environment", "Rivers and canals", "OpenStreetMap API", "data/frozen/waterways.geojson", f"{n('waterways')} line segments",
         "Map layer; warning near a site. Not counted as water supply", "reported", "OpenStreetMap", "ODbL 1.0",
         "May miss features; says nothing about flow or permission to draw water"),
        ("Environment", "Forests and woodland", "OpenStreetMap API", "data/frozen/forests.geojson", f"{n('forests')} areas",
         "Map layer; warning near a site", "reported", "OpenStreetMap", "ODbL 1.0",
         "Not the legal forest boundary; small patches left out"),
        ("Environment", "Protected areas", "OpenStreetMap API", "data/frozen/protected_areas.geojson", f"{n('protected_areas')} areas",
         "Map layer; warning near a site", "reported", "OpenStreetMap", "ODbL 1.0",
         "Not the notified legal boundary; may be incomplete"),
        ("Power", "Substations, lines and power plants", "OpenStreetMap API", "data/frozen/substations, power_lines, power_plants .geojson",
         f"{n('substations')} substations, {n('power_lines')} line segments, {n('power_plants')} plants",
         "Grid connection screening; map layers; power estimate", "reported", "OpenStreetMap", "ODbL 1.0",
         "Many have no voltage; no spare capacity"),
        ("Land", "TGIIC vacant plots", "Web table, copied to CSV", "data/templates/tgiic_vacant_plots.csv", "21 districts",
         "Shown beside limits; not used as a land limit", "reported", "TGIIC", "Public portal", "No date on the table; 12 districts not listed"),
        ("Land", "Land leads", "CSV typed by hand", "data/templates/candidate_sites_manual.csv", "6 leads",
         "Candidate sites", "reported", "TGIIC / Invest Telangana portal home pages", "Public portals", "Coordinates and links not verified; no area or price"),
        ("Land", "Industrial estates", "OpenStreetMap API", "data/frozen/industrial_areas.geojson",
         f"{n('industrial_areas')} mapped, {sum(s['origin'].startswith('OpenStreetMap') for s in sites)} used as sites",
         "Candidate sites and map layer", "reported", "OpenStreetMap", "ODbL 1.0", "Single points, no boundaries"),
        ("Land", "Satellite land cover 2021", "Raster", "data/frozen/land_cover.json", f"{len(cover)} sites",
         "Raises to-confirm flags around real sites", "estimated", "ESA WorldCover", "CC BY 4.0", "Not zoning or ownership"),
        ("People", "Population 2025", "Raster", "data/frozen/population.json", "33 districts",
         "Density; treated water estimate", "estimated", "WorldPop R2025A", "CC BY 4.0", "Modelled, not a census"),
        ("Data centres", "India data centre research inventory", "CSV downloaded", "data/raw/dc_inventory.csv (not committed)",
         f"{inventory} Telangana records", "Existing and planned data centres", "reported", "pdez90/india-datacentre-ej",
         "CC BY-NC 4.0 (non-commercial)", "Many have no published MW"),
        ("Data centres", "India AI data centre tracker", "JSON", "data/raw/ai_dc_tracker.json (not committed)", "2 added",
         "Projects missing from the inventory", "reported", "PantinaRajesh/india-ai-datacenter-tracker", "MIT", "Announcements"),
        ("Data centres", "OpenStreetMap data centres", "OpenStreetMap API", "data/frozen/osm_datacentres.geojson", "3 added",
         "Facilities missing from both lists", "reported", "OpenStreetMap", "ODbL 1.0", "Little detail"),
        ("Data centres", "Announced benefits sheet", "CSV typed by hand", "data/templates/benefits_manual.csv", f"{len(sheet('benefits_manual.csv'))} rows",
         "Jobs and investment where disclosed", "reported", "Announcements", "Public", "No jobs or investment figures filled in; mostly portal home pages"),
        ("Capacity limits", "Pilot limits", "JSON written by the team", "data/demo/regions.json", "4 districts",
         "Verdicts and scores in pilot districts", "simulated", "Zerova", "Demo data", "Not utility figures"),
        ("Capacity limits", "District estimates", "Calculated", "data/frozen/regions.json", "29 districts",
         "Spare capacity, scores and rejections", "estimated", "Zerova formulas", "Our assumptions", "Not official; no land limit"),
        ("Emissions", "Grid emission factor", "PDF, one value typed in", "backend/app/constants.py", "1 value",
         "Carbon footprint", "reported", "CEA CO2 Baseline Database v22.0", "Government of India", "National grid average"),
        ("Emissions", "Water and land intensity of generation", "Published values typed in", "backend/app/constants.py", "2 values",
         "Off-site water and land footprint", "assumed", "NREL; UNU-INWEH", "Public research", "Not India specific"),
        ("Demo", "Demo sites and requests", "JSON written by the team", "data/demo/sites.json, applications.json",
         f"4 sites, {len(json.loads((DEMO / 'applications.json').read_text(encoding='utf-8')))} requests",
         "Showing the full flow", "simulated", "Zerova", "Demo data", "Made up"),
    ]]
    counts["catalogue"] = write("0_dataset_catalogue.csv", catalogue)
    print(counts)


if __name__ == "__main__":
    main()
