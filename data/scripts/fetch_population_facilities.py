"""Population per district (WorldPop) and the India data centre inventories.

Sources:
  WorldPop R2025A, India 2025, 1 km, constrained, UN-adjusted population counts (CC BY 4.0)
    https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/IND/v1/1km_ua/constrained/ind_pop_2025_CN_1km_R2025A_UA_v1.tif
  India data centre research inventory (pdez90/india-datacentre-ej), data CC BY-NC 4.0
    https://raw.githubusercontent.com/pdez90/india-datacentre-ej/main/data/india_datacentres_public.csv
  India AI Data Center Tracker (PantinaRajesh/india-ai-datacenter-tracker), MIT
    https://raw.githubusercontent.com/pantinarajesh/india-ai-datacenter-tracker/main/data/datacenters.json

Writes data/frozen/population.json and data/raw/* (raw inventories, read by build_frozen.py).
Run from repo root:  backend/.venv/Scripts/python data/scripts/fetch_population_facilities.py
"""
import json
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW, FROZEN = ROOT / "raw", ROOT / "frozen"
UA = {"User-Agent": "zerova-data-pipeline/0.1"}
WORLDPOP = ("https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/IND/v1/1km_ua/"
            "constrained/ind_pop_2025_CN_1km_R2025A_UA_v1.tif")
INVENTORY = "https://raw.githubusercontent.com/pdez90/india-datacentre-ej/main/data/india_datacentres_public.csv"
TRACKER = "https://raw.githubusercontent.com/pantinarajesh/india-ai-datacenter-tracker/main/data/datacenters.json"


def download(url: str, path: Path):
    if path.exists():
        return
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=600) as r:
        path.write_bytes(r.read())


def population():
    import rasterio
    from rasterio.mask import mask
    from shapely.geometry import mapping, shape

    tif = RAW / "worldpop_ind_2025_1km.tif"
    download(WORLDPOP, tif)
    districts = json.loads((FROZEN / "districts.geojson").read_text(encoding="utf-8"))["features"]
    out = []
    with rasterio.open(tif) as src:
        nodata = src.nodata
        for f in districts:
            geom = shape(f["geometry"])
            arr, _ = mask(src, [mapping(geom)], crop=True, filled=True, nodata=nodata if nodata is not None else 0)
            band = arr[0]
            valid = band[(band != nodata) & (band > 0)] if nodata is not None else band[band > 0]
            pop = float(valid.sum())
            out.append({"region_id": f["properties"]["region_id"], "district": f["properties"]["name"],
                        "population": round(pop), "area_km2": f["properties"].get("area_km2"),
                        "density_per_km2": round(pop / f["properties"]["area_km2"], 1) if f["properties"].get("area_km2") else None,
                        "year": 2025, "evidence": "estimated",
                        "source_id": "WorldPop R2025A India 2025 1km constrained UN-adjusted"})
    (FROZEN / "population.json").write_text(json.dumps({
        "source": {"name": "WorldPop R2025A, India 2025, 1 km constrained, UN-adjusted", "url": WORLDPOP,
                   "licence": "CC BY 4.0", "retrieved": date.today().isoformat(),
                   "note": "Modelled population estimate summed within district boundaries."},
        "districts": out}, indent=1), encoding="utf-8")
    total = sum(d["population"] for d in out)
    print(f"population: {len(out)} districts, Telangana total {total:,}")


def inventories():
    download(INVENTORY, RAW / "dc_inventory.csv")
    download(TRACKER, RAW / "ai_dc_tracker.json")
    print("inventories downloaded")


if __name__ == "__main__":
    inventories()
    population()
