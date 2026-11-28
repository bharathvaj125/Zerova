"""Year-by-year pressure 2026-2055 with low / base / high baseline growth (scenarios, not forecasts).

Each series has a deterministic line plus a P10-P90 band from a seeded Monte Carlo over the
facility's utilisation, PUE and WUE (triangular +/-10%, sensitivity only, not a calibrated forecast).
"""
import numpy as np

from ..constants import (BREACH_AT, GROWTH_RATES, HORIZON, HOURS_PER_YEAR, MONTE_CARLO_SAMPLES,
                         MONTE_CARLO_SEED, WARNING_AT)
from ..data_loader import get_region
from ..schemas import Proposal
from .footprint import footprint
from .simulate import RESOURCES

SPREAD = 0.10


def _samples(p: Proposal) -> dict:
    rng = np.random.default_rng(MONTE_CARLO_SEED)
    n = MONTE_CARLO_SAMPLES

    def tri(mode, floor=0.0, cap=None):
        x = rng.triangular(mode * (1 - SPREAD), mode, mode * (1 + SPREAD) if mode > 0 else 1e-9, n)
        x = np.maximum(x, floor)
        return np.minimum(x, cap) if cap is not None else x

    util = tri(p.utilization, cap=1.0)
    pue_peak = tri(p.pue_peak, floor=1.0)
    wue = tri(p.wue)
    water_mld = p.it_mw * util * HOURS_PER_YEAR * wue / 365 / 1000
    return {"grid_mw": p.it_mw * pue_peak,
            "freshwater_mld": water_mld * (1 - p.reclaimed_share),
            "reclaimed_mld": water_mld * p.reclaimed_share,
            "land_ha": np.full(n, footprint(p).campus_ha)}


def projection(p: Proposal, growth: str = "base", region_of=get_region) -> dict:
    region = region_of(p.region_id)
    rate = GROWTH_RATES[growth]
    fp = footprint(p)
    draws = _samples(p)
    years = list(range(HORIZON[0], HORIZON[1] + 1))
    series, p10, p90, first = {}, {}, {}, {}
    for key, (attr, _unit) in RESOURCES.items():
        r = region.get("resources", {}).get(key, {})
        limit = (r.get("limit") or {}).get("value")
        base = (r.get("baseline") or {}).get("value")
        if limit is None or base is None:
            series[key] = p10[key] = p90[key] = [None for _ in years]
            first[key] = {"warning": None, "breach": None, "unknown": True}
            continue
        full, sample = getattr(fp, attr), draws[key]
        values, lo, hi = [], [], []
        for y in years:
            grown = base if key == "land_ha" else base * (1 + rate) ** (y - HORIZON[0])
            share = 0.0
            if y >= p.start_year:
                share = 0.5 if (p.phases == 2 and y < p.start_year + 2) else 1.0
            values.append(round((grown + full * share) / limit, 4))
            band = (grown + sample * share) / limit
            lo.append(round(float(np.percentile(band, 10)), 4))
            hi.append(round(float(np.percentile(band, 90)), 4))
        series[key], p10[key], p90[key] = values, lo, hi
        first[key] = {"warning": next((y for y, v in zip(years, values) if v >= WARNING_AT), None),
                      "breach": next((y for y, v in zip(years, values) if v >= BREACH_AT), None),
                      "unknown": False}
    return {"years": years, "growth": growth, "series": series, "p10": p10, "p90": p90, "first": first,
            "samples": MONTE_CARLO_SAMPLES, "seed": MONTE_CARLO_SEED, "evidence": "simulated",
            "note": "Scenario, not a forecast. Growth rates and the +/-10% uncertainty band are assumed."}
