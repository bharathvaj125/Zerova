"""Rivers, canals, forests and protected areas in Telangana, from OpenStreetMap (ODbL 1.0).

Downloads to data/raw/environment/osm_environment.json (cached; delete to download again), then writes
data/frozen/waterways.geojson, forests.geojson and protected_areas.geojson (shapes simplified).
These raise "check this" warnings only. A place with no warning has not been shown to be clear.
Run from repo root:  backend/.venv/Scripts/python data/scripts/fetch_environment.py
"""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import LineString, Polygon, mapping, shape
from shapely.ops import linemerge, polygonize, unary_union

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "raw" / "environment" / "osm_environment.json"
FROZEN = ROOT / "frozen"
ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
UA = {"User-Agent": "zerova-data-pipeline/0.1"}
AREA = 'area["boundary"="administrative"]["admin_level"="4"]["name"~"^Telangana$|^తెలంగాణ$"]->.tg;'
# several small requests per layer: the public server times out on large ones
QUERIES = {
    "waterways": ['way["waterway"~"^(river|canal)$"](area.tg);'],
    "forests": ['way["landuse"="forest"](area.tg);', 'way["natural"="wood"](area.tg);',
                'relation["landuse"="forest"](area.tg);', 'relation["natural"="wood"](area.tg);'],
    "protected_areas": ['way["boundary"~"^(protected_area|national_park)$"](area.tg);way["leisure"="nature_reserve"](area.tg);',
                        'relation["boundary"~"^(protected_area|national_park)$"](area.tg);relation["leisure"="nature_reserve"](area.tg);'],
}
BBOX = "15.8,77.2,19.95,81.35"  # south, west, north, east
SIMPLIFY_DEG = 0.0004  # about 40 m
MIN_FOREST_KM2 = 0.05  # smaller patches of trees are left out


def overpass(body):
    # a plain rectangle around Telangana is far lighter for the server than an area search;
    # anything outside the state is dropped when the shapes are converted
    query = f"[out:json][timeout:180][bbox:{BBOX}];({body.replace('(area.tg)', '')});out geom;"
    data = urllib.parse.urlencode({"data": query}).encode()
    last = None
    for url in ENDPOINTS:
        for _ in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=UA), timeout=240) as r:
                    out = json.loads(r.read().decode("utf-8"))
                if out.get("remark"):  # Overpass reports a cut-off result here
                    raise RuntimeError(out["remark"])
                return out
            except Exception as e:  # noqa: BLE001
                last = e
                print("  retry:", url.split("/")[2], str(e)[:100], flush=True)
                time.sleep(20)
    raise RuntimeError(f"Overpass failed: {last}")


def line(points):
    return [(p["lon"], p["lat"]) for p in points if p]


def area_of(element):
    """Polygon(s) for a closed way, or for a relation assembled from its outer and inner members."""
    if element["type"] == "way":
        ring = line(element.get("geometry", []))
        return Polygon(ring).buffer(0) if len(ring) >= 4 and ring[0] == ring[-1] else None
    parts = {"outer": [], "inner": []}
    for member in element.get("members", []):
        coords = line(member.get("geometry", []))
        if member.get("type") == "way" and len(coords) >= 2:
            parts["inner" if member.get("role") == "inner" else "outer"].append(LineString(coords))
    if not parts["outer"]:
        return None
    outer = unary_union(list(polygonize(unary_union(parts["outer"]))))
    if parts["inner"]:
        outer = outer.difference(unary_union(list(polygonize(unary_union(parts["inner"])))))
    return None if outer.is_empty else outer


def main():
    if RAW.exists():
        raw = json.loads(RAW.read_text(encoding="utf-8"))
    else:
        RAW.parent.mkdir(parents=True, exist_ok=True)
        raw, missing = {}, []
        # protected areas first: small, and the most important warning
        for name, bodies in sorted(QUERIES.items(), key=lambda item: item[0] != "protected_areas"):
            raw[name] = []
            for i, body in enumerate(bodies):
                part = RAW.parent / f"part_{name}_{i}.json"
                if not part.exists():
                    print("downloading", name, i + 1, "of", len(bodies), flush=True)
                    try:
                        part.write_text(json.dumps(overpass(body)["elements"]), encoding="utf-8")
                    except RuntimeError as e:
                        print(" ", e, flush=True)
                        missing.append(part.name)
                        continue
                raw[name] += json.loads(part.read_text(encoding="utf-8"))
                print(" ", name, i + 1, "have", len(raw[name]), flush=True)
        if missing:
            raise SystemExit(f"Still missing: {', '.join(missing)}. Run again; saved parts are kept.")
        RAW.write_text(json.dumps(raw), encoding="utf-8")
    print(f"raw file {RAW.stat().st_size / 1e6:.1f} MB")

    state = shape(json.loads((FROZEN / "telangana.geojson").read_text(encoding="utf-8"))["features"][0]["geometry"])
    for name, elements in raw.items():
        features, skipped = [], 0
        for element in elements:
            tags = element.get("tags", {})
            if name == "waterways":
                coords = line(element.get("geometry", []))
                geom = LineString(coords) if len(coords) >= 2 else None
            elif name == "protected_areas" and (tags.get("historic") or (tags.get("leisure") == "park" and not tags.get("protect_class"))):
                skipped += 1  # monuments and ordinary parks that are tagged as protected, not nature areas
                continue
            else:
                geom = area_of(element)
            if geom is None or not geom.intersects(state):
                skipped += 1
                continue
            if name == "forests" and geom.area * 111.32 * 111.32 * 0.955 < MIN_FOREST_KM2:
                continue
            geom = geom.simplify(SIMPLIFY_DEG, preserve_topology=True)
            shaped = json.loads(json.dumps(mapping(geom)), parse_float=lambda v: round(float(v), 5))
            features.append({"type": "Feature", "geometry": shaped, "properties": {
                "id": f"osm-{element['type']}-{element['id']}", "name": tags.get("name") or tags.get("name:en"),
                "kind": tags.get("waterway") or tags.get("protection_title") or tags.get("boundary")
                or tags.get("leisure") or tags.get("landuse") or tags.get("natural"),
                "evidence": "reported", "source_id": "osm"}})
        target = FROZEN / f"{name}.geojson"
        target.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False),
                          encoding="utf-8")
        print(f"{name}: {len(features)} kept, {skipped} without usable geometry, {target.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
