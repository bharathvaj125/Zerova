"""Count mapped infrastructure per district, for all 33 districts.

Reads the frozen OpenStreetMap layers and district boundaries; writes
frontend/src/data/districtFacts.json. A zero means "none mapped", not "none exists".
Run from repo root:  backend/.venv/Scripts/python data/scripts/build_district_facts.py
"""
import json
import re
from pathlib import Path

from shapely.geometry import Point, shape

ROOT = Path(__file__).resolve().parents[2]
FROZEN = ROOT / "data" / "frozen"
OUT = ROOT / "frontend" / "src" / "data" / "districtFacts.json"
# same rule as build_frozen.py: OSM also tags single businesses as industrial
ESTATE = re.compile(r"industrial (area|estate|park|development|zone|cluster)|\bIDA\b|\bSEZ\b|\bTGIIC\b|\bTSIIC\b|"
                    r"\bAPIIC\b|(tech|science|pharma|it|software|electronics|hardware|textile|food|logistics) "
                    r"(park|city)|genome valley", re.I)


def load(name):
    return json.loads((FROZEN / f"{name}.geojson").read_text(encoding="utf-8"))["features"]


def main():
    shapes = [(f["properties"], shape(f["geometry"])) for f in load("districts")]
    facts = {p["id"]: {"area_km2": p["area_km2"], "substations": 0, "substations_220kv": 0, "max_kv": None,
                       "power_plants": 0, "reservoirs": 0, "stp": 0, "industrial_estates": 0}
             for p, _ in shapes}

    def rows(name):
        for f in load(name):
            point = Point(f["geometry"]["coordinates"])
            district = next((p["id"] for p, s in shapes if s.contains(point)), None)
            if district:
                yield facts[district], f["properties"]

    for row, props in rows("substations"):
        row["substations"] += 1
        kv = props.get("kv")
        if kv:
            row["substations_220kv"] += kv >= 220
            row["max_kv"] = max(row["max_kv"] or 0, kv)
    for layer, key in (("power_plants", "power_plants"), ("reservoirs", "reservoirs"), ("stp", "stp")):
        for row, _ in rows(layer):
            row[key] += 1
    for row, props in rows("industrial_areas"):
        row["industrial_estates"] += bool(ESTATE.search(props.get("name") or ""))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(facts, indent=1), encoding="utf-8")
    for key in ("substations", "power_plants", "reservoirs", "stp", "industrial_estates"):
        print(key, "total", sum(r[key] for r in facts.values()), "districts with any", sum(r[key] > 0 for r in facts.values()))


if __name__ == "__main__":
    main()
