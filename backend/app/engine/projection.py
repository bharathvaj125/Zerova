"""Year-by-year pressure 2026-2055 with low / base / high baseline growth (scenarios, not forecasts)."""
from ..constants import BREACH_AT, GROWTH_RATES, HORIZON, WARNING_AT
from ..data_loader import get_region
from ..schemas import Proposal
from .footprint import footprint
from .simulate import RESOURCES


def projection(p: Proposal, growth: str = "base") -> dict:
    region = get_region(p.region_id)
    rate = GROWTH_RATES[growth]
    fp = footprint(p)
    years = list(range(HORIZON[0], HORIZON[1] + 1))
    series, first = {}, {}
    for key, (attr, _unit) in RESOURCES.items():
        r = region.get("resources", {}).get(key, {})
        limit = (r.get("limit") or {}).get("value")
        base = (r.get("baseline") or {}).get("value")
        if limit is None or base is None:
            series[key] = [None for _ in years]
            first[key] = {"warning": None, "breach": None, "unknown": True}
            continue
        full = getattr(fp, attr)
        values = []
        for y in years:
            grown = base if key == "land_ha" else base * (1 + rate) ** (y - HORIZON[0])
            add = 0.0
            if y >= p.start_year:
                add = full / 2 if (p.phases == 2 and y < p.start_year + 2) else full
            values.append(round((grown + add) / limit, 4))
        series[key] = values
        first[key] = {"warning": next((y for y, v in zip(years, values) if v >= WARNING_AT), None),
                      "breach": next((y for y, v in zip(years, values) if v >= BREACH_AT), None),
                      "unknown": False}
    return {"years": years, "growth": growth, "series": series, "first": first,
            "evidence": "simulated", "note": "Scenario, not a forecast. Growth rates are assumed."}
