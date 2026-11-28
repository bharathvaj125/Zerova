"""Seeded Monte Carlo sensitivity (not a calibrated prediction).

TODO (Bharathvaj): add P10/P50/P90 bands to projection() and share regional uncertainty.
"""
import numpy as np

from ..constants import HOURS_PER_YEAR, MONTE_CARLO_SAMPLES, MONTE_CARLO_SEED
from ..schemas import Proposal


def sensitivity(p: Proposal, spread: float = 0.1) -> dict:
    rng = np.random.default_rng(MONTE_CARLO_SEED)
    n = MONTE_CARLO_SAMPLES

    def tri(mode, lo=None, hi=None):
        lo = mode * (1 - spread) if lo is None else lo
        hi = mode * (1 + spread) if hi is None else hi
        return rng.triangular(lo, mode, hi, n)

    util = np.clip(tri(p.utilization), 0, 1)
    pue = np.maximum(tri(p.pue_annual), 1.0)
    wue = np.maximum(tri(p.wue), 0)
    it_mwh = p.it_mw * util * HOURS_PER_YEAR
    energy = it_mwh * pue
    water_mld = it_mwh * wue / 365 / 1000

    def q(x):
        return {k: float(round(v, 3)) for k, v in zip(("p10", "p50", "p90"), np.percentile(x, [10, 50, 90]))}

    return {"samples": n, "seed": MONTE_CARLO_SEED, "facility_mwh": q(energy), "site_water_mld": q(water_mld),
            "evidence": "simulated"}
