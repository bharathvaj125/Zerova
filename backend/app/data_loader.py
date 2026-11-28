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


def get_region(region_id: str) -> dict:
    for r in list_regions():
        if r["id"] == region_id:
            return r
    raise KeyError(f"Unknown region_id: {region_id}")


def list_sites() -> list[dict]:
    return load("sites.json")


def get_site(site_id: str) -> dict:
    for s in list_sites():
        if s["id"] == site_id:
            return s
    raise KeyError(f"Unknown site_id: {site_id}")
