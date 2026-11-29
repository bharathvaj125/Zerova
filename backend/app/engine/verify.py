"""Land / water / power verification for one site.

Values entered for a site (manual sheet or demo data) take priority. Anything missing is computed
from the frozen GIS layers: nearest substation (and its voltage), nearest reservoir, nearest
sewage treatment plant, power generation mapped in the district, and the district's CGWB
groundwater stage. Computed distances are "estimated" (straight-line from OSM features).
"""
import math
from functools import lru_cache
from typing import Optional

from ..constants import CONNECTION_MAX_KM, CONNECTION_MIN_KV, FACTORS, GROUNDWATER_CATEGORIES
from ..data_loader import get_region, load
from .nature import nature_check
from ..schemas import LandCheck, Num, PowerCheck, WaterCheck


def _n(d, unit):
    if d is None:
        return Num(value=None, unit=unit, evidence="unknown")
    if isinstance(d, (int, float)):
        return Num(value=d, unit=unit, evidence="simulated")
    return Num(value=d.get("value"), unit=unit, evidence=d.get("evidence", "unknown"),
               source_id=d.get("source_id"), scope=d.get("scope"))


def haversine_km(lon1, lat1, lon2, lat2) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


@lru_cache(maxsize=None)
def _points(layer: str) -> tuple:
    try:
        feats = load(f"{layer}.geojson")["features"]
    except FileNotFoundError:
        return ()
    return tuple((f["geometry"]["coordinates"][0], f["geometry"]["coordinates"][1], f["properties"])
                 for f in feats if f.get("geometry", {}).get("type") == "Point")


def nearest(layer: str, lon: float, lat: float, where=None) -> Optional[tuple[float, dict]]:
    best = None
    for x, y, props in _points(layer):
        if where and not where(props):
            continue
        d = haversine_km(lon, lat, x, y)
        if best is None or d < best[0]:
            best = (d, props, x, y)
    return best


def _est(d: Optional[tuple], unit="km") -> Num:
    if d is None:
        return Num(value=None, unit=unit, evidence="unknown")
    return Num(value=round(d[0], 1), unit=unit, evidence="estimated", source_id=d[1].get("source_id", "osm"))


@lru_cache(maxsize=1)
def _land_cover() -> dict:
    try:
        return load("land_cover.json")["sites"]
    except FileNotFoundError:
        return {}


def land_route(zoning: str, ownership: str) -> str:
    if zoning in ("agricultural", "residential", "conservation"):
        return "not_permitted"
    if zoning == "unknown" or ownership == "unknown":
        return "to_confirm"
    return "apply_allotment" if ownership == "government" else "negotiate_owner"


def groundwater_category(stage_pct):
    if stage_pct is None:
        return "unknown"
    for upper, label in GROUNDWATER_CATEGORIES:
        if stage_pct <= upper:
            return label
    return "unknown"


def connection(km, kv):
    if km is None or kv is None:
        return "unknown"
    return "likely" if km <= CONNECTION_MAX_KM and kv >= CONNECTION_MIN_KV else "to_confirm"


def _district_generation(region_id: str) -> Num:
    """Sum of mapped plant output in the district, if any plant has output tagged."""
    try:
        from shapely.geometry import Point, shape
        district = next(f for f in load("districts.geojson")["features"] if f["properties"]["region_id"] == region_id)
    except (FileNotFoundError, StopIteration, ImportError):
        return Num(value=None, unit="MW", evidence="unknown")
    poly = shape(district["geometry"])
    total, known = 0.0, 0
    for x, y, props in _points("power_plants"):
        if poly.contains(Point(x, y)) and props.get("output_mw"):
            total += props["output_mw"]
            known += 1
    return Num(value=round(total, 1), unit="MW", evidence="reported", source_id="osm") if known else \
        Num(value=None, unit="MW", evidence="unknown")


_CACHE: dict[str, tuple] = {}


def site_open_checks(site_id: Optional[str], reclaimed_share: float = 0) -> tuple[Optional[str], list[str]]:
    """(land route, what still has to be confirmed) for a proposal's site.

    Anything in the list stops a plain "approve". With no known site, nothing has been verified.
    """
    from ..data_loader import get_site
    unverified = (None, ["land, water and power (no verified site selected)"])
    if not site_id:
        return unverified
    try:
        land, water, power = verify_site(get_site(site_id))
    except KeyError:
        return unverified
    items = []
    if land.route == "to_confirm":
        items.append("land status")
    if land.land_cover and land.land_cover.flag:
        items.append("land cover around the site")
    if land.nature and land.nature.flags:
        items.append("nearby river, canal, forest or protected area")
    if water.bulk_supply != "available":
        items.append("water supply")
    if water.groundwater == "unknown":
        items.append("groundwater status")
    if reclaimed_share > 0 and water.treated_surplus_mld.value is None:
        items.append("treated-water supply")
    if power.connection != "likely":
        items.append("power connection")
    return land.route, items


def route_for_site(site_id: Optional[str]) -> Optional[str]:
    """Land route for a known site id (None if no site or unknown id)."""
    if not site_id:
        return None
    from ..data_loader import get_site
    try:
        return verify_site(get_site(site_id))[0].route
    except KeyError:
        return None


@lru_cache(maxsize=1)
def _district_shapes() -> tuple:
    from shapely.geometry import shape
    return tuple((f["properties"]["region_id"], shape(f["geometry"])) for f in load("districts.geojson")["features"])


def region_at(lon: float, lat: float) -> Optional[str]:
    """The district containing a point, or None when it is outside the mapped districts."""
    from shapely.geometry import Point
    point = Point(lon, lat)
    return next((rid for rid, poly in _district_shapes() if poly.contains(point)), None)


def verify_point(lon: float, lat: float, region_id: str) -> tuple[LandCheck, WaterCheck, PowerCheck]:
    """Water and power around any point, computed from the map layers. Not cached; land stays unknown."""
    return _verify({"lon": lon, "lat": lat, "region_id": region_id})


def nearby(lon: float, lat: float) -> list[dict]:
    """The nearest mapped substation, reservoir, sewage plant and power plant, with positions, so the
    map can draw what a site would connect to. Straight-line distances to OpenStreetMap features."""
    found = (
        ("substation", nearest("substations", lon, lat, where=lambda p: (p.get("kv") or 0) >= CONNECTION_MIN_KV)
         or nearest("substations", lon, lat)),
        ("reservoir", nearest("reservoirs", lon, lat)),
        ("stp", nearest("stp", lon, lat)),
        ("power_plant", nearest("power_plants", lon, lat, where=lambda p: bool(p.get("output_mw")))),
    )
    return [{"kind": kind, "name": hit[1].get("name"), "lon": hit[2], "lat": hit[3], "km": round(hit[0], 1),
             "kv": hit[1].get("kv"), "output_mw": hit[1].get("output_mw"), "evidence": "estimated"}
            for kind, hit in found if hit]


def verify_site(site: dict) -> tuple[LandCheck, WaterCheck, PowerCheck]:
    """Cached per site id: the frozen layers do not change while the server runs."""
    key = site.get("id")
    if key and key in _CACHE:
        return _CACHE[key]
    result = _verify(site)
    if key:
        _CACHE[key] = result
    return result


def _verify(site: dict) -> tuple[LandCheck, WaterCheck, PowerCheck]:
    L, W, P = site.get("land", {}), site.get("water", {}), site.get("power", {})
    lon, lat = site["lon"], site["lat"]
    try:
        region = get_region(site["region_id"])
    except KeyError:
        region = {}

    land = LandCheck(zoning=L.get("zoning", "unknown"), ownership=L.get("ownership", "unknown"),
                     listing=L.get("listing", "unknown"),
                     route=land_route(L.get("zoning", "unknown"), L.get("ownership", "unknown")),
                     area_acres=_n(L.get("area_acres"), "acres"), price_cr=_n(L.get("price_cr"), "INR crore"),
                     land_cover=_land_cover().get(site.get("id")),
                     # demo sites sit at made-up points, so what is mapped around them says nothing
                     nature=None if site.get("evidence") == "simulated" else nature_check(lon, lat))

    stage = _n(W.get("groundwater_stage_pct") or region.get("groundwater_stage_pct"), "%")
    res = nearest("reservoirs", lon, lat)
    stp = nearest("stp", lon, lat)
    water = WaterCheck(
        groundwater=groundwater_category(stage.value), groundwater_stage_pct=stage,
        reservoir_km=_n(W["reservoir_km"], "km") if "reservoir_km" in W else _est(res),
        # a name belongs only to a distance we computed from that same feature
        reservoir_name=(res[1].get("name") if res and "reservoir_km" not in W else None),
        stp_km=_n(W["stp_km"], "km") if "stp_km" in W else _est(stp),
        stp_name=(stp[1].get("name") if stp and "stp_km" not in W else None),
        treated_surplus_mld=_n(W.get("treated_surplus_mld"), "MLD"),
        bulk_supply=W.get("bulk_supply", "to_confirm"),
        water_stress=(region.get("water_stress") or {}).get("label"))

    if "substation_km" in P:
        km, kv, ss_name = _n(P.get("substation_km"), "km"), _n(P.get("substation_kv"), "kV"), None
    else:
        ss = nearest("substations", lon, lat, where=lambda p: (p.get("kv") or 0) >= CONNECTION_MIN_KV) \
            or nearest("substations", lon, lat)
        km = _est(ss)
        kv = Num(value=ss[1].get("kv"), unit="kV", evidence="reported" if ss[1].get("kv") else "unknown",
                 source_id="osm") if ss else Num(value=None, unit="kV", evidence="unknown")
        ss_name = ss[1].get("name") if ss else None
    f = FACTORS["grid_co2_t_per_mwh"]
    gen = _n(P["district_generation_mw"], "MW") if P.get("district_generation_mw", {}).get("value") is not None \
        else _district_generation(site["region_id"])
    power = PowerCheck(substation_km=km, substation_kv=kv, substation_name=ss_name,
                       district_generation_mw=gen, connection=connection(km.value, kv.value),
                       grid_factor=Num(value=f["value"], unit=f["unit"], evidence=f["evidence"]))
    return land, water, power
