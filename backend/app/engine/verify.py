"""Land / water / power verification for one site.

Today it reads pre-computed fields from sites.json. TODO (Bharathvaj): compute them with
spatial joins (land-use polygon, CGWB block, nearest reservoir / STP / substation) once the
frozen GeoJSON layers exist.
"""
from ..constants import CONNECTION_MAX_KM, CONNECTION_MIN_KV, FACTORS, GROUNDWATER_CATEGORIES
from ..schemas import LandCheck, Num, PowerCheck, WaterCheck


def _n(d, unit):
    if d is None:
        return Num(value=None, unit=unit, evidence="unknown")
    if isinstance(d, (int, float)):
        return Num(value=d, unit=unit, evidence="simulated")
    return Num(value=d.get("value"), unit=unit, evidence=d.get("evidence", "unknown"), source_id=d.get("source_id"))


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


def verify_site(site: dict) -> tuple[LandCheck, WaterCheck, PowerCheck]:
    L, W, P = site.get("land", {}), site.get("water", {}), site.get("power", {})
    land = LandCheck(zoning=L.get("zoning", "unknown"), ownership=L.get("ownership", "unknown"),
                     listing=L.get("listing", "unknown"),
                     route=land_route(L.get("zoning", "unknown"), L.get("ownership", "unknown")),
                     area_acres=_n(L.get("area_acres"), "acres"), price_cr=_n(L.get("price_cr"), "INR crore"))
    stage = _n(W.get("groundwater_stage_pct"), "%")
    water = WaterCheck(groundwater=groundwater_category(stage.value), groundwater_stage_pct=stage,
                       reservoir_km=_n(W.get("reservoir_km"), "km"), stp_km=_n(W.get("stp_km"), "km"),
                       treated_surplus_mld=_n(W.get("treated_surplus_mld"), "MLD"),
                       bulk_supply=W.get("bulk_supply", "unknown"))
    km, kv = _n(P.get("substation_km"), "km"), _n(P.get("substation_kv"), "kV")
    f = FACTORS["grid_co2_t_per_mwh"]
    power = PowerCheck(substation_km=km, substation_kv=kv,
                       district_generation_mw=_n(P.get("district_generation_mw"), "MW"),
                       connection=connection(km.value, kv.value),
                       grid_factor=Num(value=f["value"], unit=f["unit"], evidence=f["evidence"]))
    return land, water, power
