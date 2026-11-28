"""What is physically on the ground around each candidate site, from ESA WorldCover 2021 (10 m).

Source: ESA WorldCover 10 m 2021 v200, (c) ESA WorldCover project 2021, licence CC BY 4.0.
  https://esa-worldcover.org/en/data-access
  https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_<TILE>_Map.tif
Only the pixels within 500 m of each site are read (cloud-optimised GeoTIFF, no full tile download).

Land cover is NOT legal zoning, ownership or permission. The app uses it only to raise "to confirm" flags.
Demo sites are skipped because their coordinates are made up.

Run after build_frozen.py (the API reads land_cover.json directly):
  backend/.venv/Scripts/python data/scripts/fetch_landcover.py
"""
import json
import math
from collections import defaultdict
from datetime import date
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import from_bounds

FROZEN = Path(__file__).resolve().parents[1] / "frozen"
URL = ("https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
       "ESA_WorldCover_10m_2021_v200_{tile}_Map.tif")
CLASSES = {10: "tree cover", 20: "shrubland", 30: "grassland", 40: "cropland", 50: "built-up",
           60: "bare / sparse", 70: "snow", 80: "water", 90: "wetland", 95: "mangroves", 100: "moss"}
RADIUS_M = 500


def tile_name(lat: float, lon: float) -> str:
    return f"N{int(lat // 3 * 3):02d}E{int(lon // 3 * 3):03d}"


def flag_for(shares: dict) -> str | None:
    wet = shares.get("water", 0) + shares.get("wetland", 0)
    if wet >= 0.30:
        return f"{wet:.0%} water or wetland within {RADIUS_M} m: check water-body buffer rules"
    if shares.get("tree cover", 0) >= 0.50:
        return f"{shares['tree cover']:.0%} tree cover within {RADIUS_M} m: check forest / conservation status"
    if shares.get("cropland", 0) >= 0.60:
        return f"{shares['cropland']:.0%} cropland within {RADIUS_M} m: confirm land-use conversion"
    return None


def main():
    sites = json.loads((FROZEN / "sites.json").read_text(encoding="utf-8"))
    real = [s for s in sites if not s["id"].startswith("demo-")]
    by_tile = defaultdict(list)
    for s in real:
        by_tile[tile_name(s["lat"], s["lon"])].append(s)

    out, failed = {}, []
    for tile, group in sorted(by_tile.items()):
        try:
            with rasterio.open("/vsicurl/" + URL.format(tile=tile)) as src:
                for s in group:
                    dlat = RADIUS_M / 111_320
                    dlon = RADIUS_M / (111_320 * math.cos(math.radians(s["lat"])))
                    window = from_bounds(s["lon"] - dlon, s["lat"] - dlat, s["lon"] + dlon, s["lat"] + dlat,
                                         src.transform)
                    a = src.read(1, window=window, boundless=True, fill_value=0)
                    h, w = a.shape
                    yy, xx = np.mgrid[0:h, 0:w]
                    circle = ((yy - (h - 1) / 2) / (h / 2)) ** 2 + ((xx - (w - 1) / 2) / (w / 2)) ** 2 <= 1
                    px = a[circle & (a > 0)]
                    if px.size == 0:
                        failed.append(s["id"])
                        continue
                    values, counts = np.unique(px, return_counts=True)
                    shares = {CLASSES.get(int(v), str(v)): round(float(c) / px.size, 3) for v, c in zip(values, counts)}
                    out[s["id"]] = {"dominant": max(shares, key=shares.get), "shares": shares, "radius_m": RADIUS_M,
                                    "flag": flag_for(shares), "evidence": "estimated",
                                    "source_id": "ESA WorldCover 2021 v200"}
        except rasterio.errors.RasterioIOError as e:
            print(f"tile {tile} failed: {e}")
            failed += [s["id"] for s in group]
        print(f"tile {tile}: {len(group)} sites")

    (FROZEN / "land_cover.json").write_text(json.dumps({
        "source": {"name": "ESA WorldCover 10 m 2021 v200", "url": "https://esa-worldcover.org/en/data-access",
                   "licence": "CC BY 4.0", "attribution": "(c) ESA WorldCover project 2021",
                   "retrieved": date.today().isoformat(),
                   "note": "2021 satellite land cover. Not legal zoning, ownership or permission."},
        "sites": out}, separators=(",", ":")), encoding="utf-8")
    flagged = sum(1 for v in out.values() if v["flag"])
    print(f"land cover for {len(out)} sites ({flagged} flagged, {len(failed)} failed)")


if __name__ == "__main__":
    main()
