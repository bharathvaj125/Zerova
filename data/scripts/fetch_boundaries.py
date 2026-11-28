"""Download geoBoundaries India ADM1/ADM2 (simplified) and keep Telangana districts.

Output: data/frozen/districts.geojson   (licence ODbL 1.0, source geoBoundaries gbOpen / lgdirectory.gov.in)
Run from repo root with the backend venv:  backend/.venv/Scripts/python data/scripts/fetch_boundaries.py
"""
import json
import urllib.request
from datetime import date
from pathlib import Path

from shapely.geometry import mapping, shape

ROOT = Path(__file__).resolve().parents[1]
RAW, FROZEN = ROOT / "raw", ROOT / "frozen"
RAW.mkdir(exist_ok=True)
FROZEN.mkdir(exist_ok=True)
API = "https://www.geoboundaries.org/api/current/gbOpen/IND/{}/"
UA = {"User-Agent": "zerova-data-pipeline/0.1"}
# Display-name fixes for source spellings
FIX_NAMES = {"Hydrabad": "Hyderabad"}


def get_json(url: str):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return json.loads(r.read().decode("utf-8"))


def download(level: str) -> tuple[dict, dict]:
    meta = get_json(API.format(level))
    path = RAW / f"geoBoundaries-IND-{level}_simplified.geojson"
    if not path.exists():
        req = urllib.request.Request(meta["simplifiedGeometryGeoJSON"], headers=UA)
        with urllib.request.urlopen(req, timeout=300) as r:
            path.write_bytes(r.read())
    return meta, json.loads(path.read_text(encoding="utf-8"))


def slug(name: str) -> str:
    return "tg-" + "".join(c.lower() if c.isalnum() else "-" for c in name).strip("-").replace("--", "-")


def main():
    meta1, adm1 = download("ADM1")
    meta2, adm2 = download("ADM2")
    tg = next(f for f in adm1["features"] if f["properties"]["shapeName"].lower() == "telangana")
    tg_shape = shape(tg["geometry"]).buffer(0.01)
    feats = []
    for f in adm2["features"]:
        geom = shape(f["geometry"])
        if tg_shape.contains(geom.representative_point()):
            name = FIX_NAMES.get(f["properties"]["shapeName"], f["properties"]["shapeName"])
            c = geom.representative_point()
            feats.append({"type": "Feature", "geometry": mapping(geom.simplify(0.002, preserve_topology=True)),
                          "properties": {"id": slug(name), "name": name, "region_id": slug(name),
                                         "centroid": [round(c.x, 5), round(c.y, 5)],
                                         "area_km2": round(geom.area * 111 * 111 * 0.95, 1),
                                         "evidence": "reported"}})
    out = {"type": "FeatureCollection",
           "source": {"name": "geoBoundaries gbOpen IND ADM2 (simplified)", "url": API.format("ADM2"),
                      "underlying": meta2.get("boundarySource"), "year": meta2.get("boundaryYearRepresented"),
                      "licence": meta2.get("boundaryLicense"), "retrieved": date.today().isoformat()},
           "features": sorted(feats, key=lambda f: f["properties"]["name"])}
    (FROZEN / "districts.geojson").write_text(json.dumps(out), encoding="utf-8")
    (FROZEN / "telangana.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": [
        {"type": "Feature", "geometry": mapping(shape(tg["geometry"]).simplify(0.002)), "properties": {"name": "Telangana"}}]}),
        encoding="utf-8")
    print(f"{len(feats)} Telangana districts written")


if __name__ == "__main__":
    main()
