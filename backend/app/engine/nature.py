"""Warnings for sites near mapped rivers, canals, forests and protected areas (OpenStreetMap).

A warning means "check this". The distances are our screening choices, not legal buffers, and no
warning does not show that a place is clear: the map can miss things.
"""
import math
from functools import lru_cache
from typing import Optional

from shapely import transform
from shapely.geometry import Point, shape

from ..constants import NATURE_SEARCH_KM, NATURE_WARNING_KM
from ..data_loader import load
from ..schemas import NatureCheck, Num

LAYERS = {"waterway": "waterways.geojson", "forest": "forests.geojson", "protected": "protected_areas.geojson"}


@lru_cache(maxsize=None)
def _shapes(filename: str) -> tuple:
    try:
        features = load(filename)["features"]
    except FileNotFoundError:
        return ()
    out = []
    for f in features:
        geom = shape(f["geometry"])
        out.append((geom.bounds, geom, f["properties"].get("name")))
    return tuple(out)


def _closest(filename: str, lon: float, lat: float) -> Optional[tuple[float, Optional[str]]]:
    """(km to the edge or line, name) of the closest shape within the search distance. 0 means inside it."""
    east, north = 111.32 * math.cos(math.radians(lat)), 110.57  # km per degree here
    reach_x, reach_y = NATURE_SEARCH_KM / east, NATURE_SEARCH_KM / north
    origin = Point(0, 0)
    best = None
    for (min_x, min_y, max_x, max_y), geom, name in _shapes(filename):
        if min_x > lon + reach_x or max_x < lon - reach_x or min_y > lat + reach_y or max_y < lat - reach_y:
            continue
        km = transform(geom, lambda xy: (xy - (lon, lat)) * (east, north)).distance(origin)
        if km <= NATURE_SEARCH_KM and (best is None or km < best[0]):
            best = (km, name)
    return best


def _words(what: str, km: float, name: Optional[str]) -> str:
    label = f"{what} ({name})" if name else what
    if km < 0.005:
        return f"The point is inside a mapped {label}" if what != "river or canal" else f"A mapped {label} runs through the point"
    return f"Mapped {label} {km:.1f} km away"


def nature_check(lon: float, lat: float) -> Optional[NatureCheck]:
    """None when the layers are not available."""
    if not any(_shapes(f) for f in LAYERS.values()):
        return None
    found = {key: _closest(filename, lon, lat) for key, filename in LAYERS.items()}
    flags = []
    for key, what, ask in (("waterway", "river or canal", "check flood risk and building restrictions"),
                           ("forest", "forest or woodland", "check forest land status and clearance"),
                           ("protected", "protected area", "check environmental restrictions")):
        hit = found[key]
        if hit and hit[0] <= NATURE_WARNING_KM[key]:
            flags.append(f"{_words(what, *hit)}: {ask}")

    def distance(key):
        hit = found[key]
        return Num(value=None, unit="km", evidence="unknown") if not hit else \
            Num(value=round(hit[0], 2), unit="km", evidence="estimated", source_id="osm")

    def name_of(key):
        return found[key][1] if found[key] else None

    return NatureCheck(waterway_km=distance("waterway"), waterway_name=name_of("waterway"),
                       forest_km=distance("forest"), forest_name=name_of("forest"),
                       protected_km=distance("protected"), protected_name=name_of("protected"), flags=flags)
