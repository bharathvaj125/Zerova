"""Download Telangana infrastructure from OpenStreetMap (Overpass API).

Outputs in data/frozen/ (licence ODbL, attribution "© OpenStreetMap contributors"):
  substations.geojson, power_plants.geojson, power_lines.geojson, reservoirs.geojson,
  stp.geojson (wastewater plants), osm_datacentres.geojson, industrial_areas.geojson
OSM coverage varies: a missing feature is "not mapped", not "does not exist".
"""
import json
import time
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW, FROZEN = ROOT / "raw", ROOT / "frozen"
RAW.mkdir(exist_ok=True)
FROZEN.mkdir(exist_ok=True)
ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
UA = {"User-Agent": "zerova-data-pipeline/0.1"}
AREA = 'area["boundary"="administrative"]["admin_level"="4"]["name"~"^Telangana$|^తెలంగాణ$"]->.tg;'

QUERIES = {
    "substations": 'nwr["power"="substation"](area.tg);',
    "power_plants": 'nwr["power"="plant"](area.tg);',
    "power_lines": 'way["power"="line"]["voltage"](area.tg);',
    "reservoirs": 'nwr["water"="reservoir"]["name"](area.tg);nwr["natural"="water"]["name"]["water"="lake"](area.tg);',
    "stp": 'nwr["man_made"="wastewater_plant"](area.tg);',
    "osm_datacentres": 'nwr["telecom"="data_center"](area.tg);nwr["building"="data_center"](area.tg);',
    "industrial_areas": 'nwr["landuse"="industrial"]["name"](area.tg);',
}


def overpass(body: str, geom: bool) -> dict:
    out = "out geom;" if geom else "out center tags;"
    q = f"[out:json][timeout:180];{AREA}({body});{out}"
    data = urllib.parse.urlencode({"data": q}).encode()
    last = None
    for url in ENDPOINTS:
        for attempt in range(2):
            try:
                req = urllib.request.Request(url, data=data, headers=UA)
                with urllib.request.urlopen(req, timeout=240) as r:
                    return json.loads(r.read().decode("utf-8"))
            except Exception as e:  # noqa: BLE001
                last = e
                time.sleep(5)
    raise RuntimeError(f"Overpass failed: {last}")


def kv(tags: dict, key: str):
    """Parse '400000;220000' style voltage to the highest kV."""
    v = tags.get(key)
    if not v:
        return None
    nums = []
    for part in v.replace(",", ";").split(";"):
        try:
            nums.append(float(part.strip()) / 1000)
        except ValueError:
            pass
    return max(nums) if nums else None


def to_features(name: str, data: dict) -> list:
    feats = []
    for el in data.get("elements", []):
        tags = el.get("tags", {})
        props = {"id": f"osm-{el['type']}-{el['id']}", "name": tags.get("name") or tags.get("name:en"),
                 "operator": tags.get("operator"), "evidence": "reported", "source_id": "osm"}
        if name in ("substations", "power_lines"):
            props["kv"] = kv(tags, "voltage")
        if name == "power_plants":
            props["source"] = tags.get("plant:source")
            props["output_mw"] = None
            out = tags.get("plant:output:electricity", "")
            if out.lower().endswith("mw"):
                try:
                    props["output_mw"] = float(out[:-2].strip())
                except ValueError:
                    pass
        if name == "power_lines" and "geometry" in el:
            geom = {"type": "LineString", "coordinates": [[p["lon"], p["lat"]] for p in el["geometry"]]}
        elif "lat" in el:
            geom = {"type": "Point", "coordinates": [el["lon"], el["lat"]]}
        elif "center" in el:
            geom = {"type": "Point", "coordinates": [el["center"]["lon"], el["center"]["lat"]]}
        else:
            continue
        feats.append({"type": "Feature", "geometry": _slim(geom), "properties": props})
    return feats


def _slim(geom: dict) -> dict:
    """Round coordinates (~10 m) and simplify lines so the map layer stays light in the browser."""
    if geom["type"] == "Point":
        return {"type": "Point", "coordinates": [round(c, 5) for c in geom["coordinates"]]}
    from shapely.geometry import LineString, mapping
    line = LineString(geom["coordinates"]).simplify(0.003, preserve_topology=False)
    return {"type": "LineString", "coordinates": [[round(x, 4), round(y, 4)] for x, y in mapping(line)["coordinates"]]}


def main(only=None):
    for name, body in QUERIES.items():
        if only and name not in only:
            continue
        raw = RAW / f"osm_{name}.json"
        if not raw.exists():
            raw.write_text(json.dumps(overpass(body, geom=(name == "power_lines"))), encoding="utf-8")
            time.sleep(3)
        feats = to_features(name, json.loads(raw.read_text(encoding="utf-8")))
        out = {"type": "FeatureCollection",
               "source": {"name": "OpenStreetMap via Overpass API", "licence": "ODbL 1.0",
                          "attribution": "© OpenStreetMap contributors", "retrieved": date.today().isoformat(),
                          "note": "Coverage varies; absence in OSM is not absence on the ground."},
               "features": feats}
        target = FROZEN / f"{name}.geojson"
        if not feats:
            # never let an empty download hide the demo layer of the same name
            target.unlink(missing_ok=True)
            print(f"{name}: 0 features (not written)")
            continue
        target.write_text(json.dumps(out), encoding="utf-8")
        print(f"{name}: {len(feats)} features")


if __name__ == "__main__":
    import sys
    main(sys.argv[1:] or None)
