"""Baseline water stress per Telangana district from WRI Aqueduct 4.0.

Source: WRI Aqueduct 4.0 water risk data (Y2023M07D05), layer baseline_annual, indicator bws (baseline water stress).
  https://www.wri.org/data/aqueduct-global-maps-40-data
  https://files.wri.org/aqueduct/aqueduct-4-0-water-risk-data.zip   (licence CC BY 4.0)

For each district: area-weighted mean bws_score (0-5) of the Aqueduct units it overlaps, and the label
covering the largest share of its area. Water stress is a risk indicator, not an allocable water volume.
Writes data/frozen/water_stress.json (read by build_frozen.py).
Run from repo root:  backend/.venv/Scripts/python data/scripts/parse_aqueduct.py
"""
import glob
import json
import urllib.request
import zipfile
from collections import defaultdict
from datetime import date
from pathlib import Path

import pyogrio
import shapely
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
RAW, FROZEN = ROOT / "raw", ROOT / "frozen"
URL = "https://files.wri.org/aqueduct/aqueduct-4-0-water-risk-data.zip"
LABELS = [(1, "Low (<10%)"), (2, "Low - Medium (10-20%)"), (3, "Medium - High (20-40%)"),
          (4, "High (40-80%)"), (5.01, "Extremely High (>80%)")]


def gdb_path() -> str:
    found = glob.glob(str(RAW / "aqueduct40" / "*" / "GDB" / "*.gdb"))
    if found:
        return found[0]
    zpath = RAW / "aqueduct40.zip"
    if not zpath.exists():
        req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0 zerova-data-pipeline"})
        with urllib.request.urlopen(req, timeout=1800) as r:
            zpath.write_bytes(r.read())
    with zipfile.ZipFile(zpath) as z:
        z.extractall(RAW / "aqueduct40", members=[m for m in z.namelist() if "/GDB/" in m])
    return glob.glob(str(RAW / "aqueduct40" / "*" / "GDB" / "*.gdb"))[0]


def label_for(score: float) -> str:
    return next(lbl for upper, lbl in LABELS if score < upper)


def main():
    districts = json.loads((FROZEN / "districts.geojson").read_text(encoding="utf-8"))["features"]
    state = shape(json.loads((FROZEN / "telangana.geojson").read_text(encoding="utf-8"))["features"][0]["geometry"])
    minx, miny, maxx, maxy = state.bounds
    _, geoms, fields = pyogrio.raw.read(gdb_path(), layer="baseline_annual", bbox=(minx, miny, maxx, maxy),
                                        columns=["string_id", "bws_raw", "bws_score", "bws_cat", "bws_label"])[1:]
    sid, raw, score, cat, lbl = fields
    units = []
    for i, wkb in enumerate(geoms):
        if wkb is None or score[i] is None or score[i] < 0:   # -9999 = no data / arid & low water use
            continue
        units.append((shapely.from_wkb(wkb), float(raw[i]), float(score[i]), int(cat[i]), str(lbl[i])))
    print(f"{len(units)} Aqueduct units overlap the Telangana bounding box")

    out = []
    for f in districts:
        d = shape(f["geometry"])
        total, wsum, rsum, by_label = 0.0, 0.0, 0.0, defaultdict(float)
        for geom, r, s, c, l in units:
            if not geom.intersects(d):
                continue
            a = geom.intersection(d).area
            if a <= 0:
                continue
            total += a
            wsum += s * a
            rsum += r * a
            by_label[l] += a
        if total == 0:
            continue
        mean_score = wsum / total
        out.append({"region_id": f["properties"]["region_id"], "district": f["properties"]["name"],
                    "score": round(mean_score, 2), "category": int(min(mean_score, 4.99)),
                    "label": label_for(mean_score), "raw": round(rsum / total, 3),
                    "dominant_label": max(by_label, key=by_label.get),
                    "coverage_share": round(total / d.area, 3)})
    (FROZEN / "water_stress.json").write_text(json.dumps({
        "source": {"name": "WRI Aqueduct 4.0, baseline annual water stress (bws)", "url": URL,
                   "licence": "CC BY 4.0", "retrieved": date.today().isoformat(),
                   "note": "Area-weighted mean of Aqueduct units. Risk indicator, not an allocable water volume."},
        "districts": out}, indent=1), encoding="utf-8")
    print(f"water stress for {len(out)} districts")
    for r in sorted(out, key=lambda r: -r["score"])[:6]:
        print(f"  {r['district']}: {r['score']} {r['label']}")


if __name__ == "__main__":
    main()
