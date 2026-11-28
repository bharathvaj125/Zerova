"""Loads data files. Prefers data/frozen/<name> (real, source-tagged data from the pipeline)
and falls back to data/demo/<name> (simulated demo data) so the app always runs."""
import json
from functools import lru_cache
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


@lru_cache(maxsize=None)
def load(name: str):
    for folder in ("frozen", "demo"):
        path = DATA_DIR / folder / name
        if path.exists():
            return json.loads(path.read_text(encoding="utf-8"))
    raise FileNotFoundError(f"{name} not found in data/frozen or data/demo")


def list_regions() -> list[dict]:
    return load("regions.json")


# Old demo service-area ids -> the real districts they are attached to
ALIASES = {"hyd-south": "tg-rangareddy", "hyd-north": "tg-medchal",
           "west-cluster": "tg-sangareddy", "east-cluster": "tg-yadadri-bhongiri"}


def get_region(region_id: str) -> dict:
    regions = list_regions()
    for rid in (region_id, ALIASES.get(region_id)):
        for r in regions:
            if r["id"] == rid:
                return r
    reverse = {v: k for k, v in ALIASES.items()}
    for r in regions:  # demo mode: real id requested but only demo regions loaded
        if r["id"] == reverse.get(region_id):
            return r
    raise KeyError(f"Unknown region_id: {region_id}")


def list_sites() -> list[dict]:
    return load("sites.json")


def get_site(site_id: str) -> dict:
    for s in list_sites():
        if s["id"] == site_id:
            return s
    raise KeyError(f"Unknown site_id: {site_id}")
