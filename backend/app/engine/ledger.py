"""Regional ledger: existing, approved and pending facilities, de-duplicated by campus.

TODO (Bharathvaj): feed regions.json baselines from facilities.json once the real inventory is frozen.
"""
from collections import defaultdict

COUNTED = ("operating", "approved", "under_construction")
PENDING = ("announced", "pending")


def summarise(facilities: list[dict]) -> dict:
    by_campus: dict[str, dict] = {}
    for f in facilities:
        key = f.get("campus_id") or f["id"]
        # keep the largest phase record per campus so phases are not double-counted
        if key not in by_campus or (f.get("it_mw") or 0) > (by_campus[key].get("it_mw") or 0):
            by_campus[key] = f
    totals = defaultdict(lambda: {"count": 0, "it_mw": 0.0, "it_mw_unknown": 0})
    for f in by_campus.values():
        bucket = "counted" if f.get("status") in COUNTED else "pending" if f.get("status") in PENDING else "other"
        t = totals[(f.get("district", "unknown"), bucket)]
        t["count"] += 1
        if f.get("it_mw") is None:
            t["it_mw_unknown"] += 1
        else:
            t["it_mw"] += f["it_mw"]
    return {f"{d}|{b}": v for (d, b), v in totals.items()}
