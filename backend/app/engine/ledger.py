"""Regional resource ledger.

Two parts:
1. summarise()  - real listed data centres per district (frozen facilities.json), de-duplicated by
                  campus. Informational: most facilities publish no MW, so they are NOT added to the
                  simulated pilot baselines (that would double count and invent precision).
2. committed_region() - applications the authority has approved (or approved with conditions) are
                  committed demand: they are added to the region's baseline before the next proposal
                  is tested, so two developers are not both told "you fit" when only one does.
"""
import copy

from .footprint import footprint

COMMITTED_STATUSES = ("approved", "conditional")
STATUSES = ("operating", "under_construction", "announced")


def summarise(facilities: list[dict], region_id: str) -> dict:
    campuses: dict[tuple, dict] = {}
    for f in facilities:
        if f.get("region_id") != region_id:
            continue
        key = (f.get("campus_id") or f["id"], f.get("status"))
        c = campuses.setdefault(key, {"status": f.get("status"), "it_mw": None, "buildout_it_mw": None, "records": 0})
        c["records"] += 1
        for field in ("it_mw", "buildout_it_mw"):  # phases of one campus are not summed
            if f.get(field) is not None:
                c[field] = max(c[field] or 0, f[field])
    out = {}
    for status in STATUSES:
        rows = [c for c in campuses.values() if c["status"] == status]
        known = [c["it_mw"] for c in rows if c["it_mw"] is not None]
        build = [c["buildout_it_mw"] for c in rows if c["buildout_it_mw"] is not None]
        out[status] = {"listings": sum(c["records"] for c in rows), "campuses": len(rows),
                       "reported_it_mw": round(sum(known), 1) if known else None,
                       "campuses_without_mw": sum(1 for c in rows if c["it_mw"] is None),
                       "reported_buildout_it_mw": round(sum(build), 1) if build else None}
    return out


def _same_proposal(a, b) -> bool:
    return (a.region_id, a.site_id, a.it_mw, a.campus_acres) == (b.region_id, b.site_id, b.it_mw, b.campus_acres)


def committed(applications, region_id: str, resolve_id, exclude_id: str | None = None, proposal=None) -> list:
    """Approved applications in a region, excluding the one being re-tested."""
    return [a for a in applications
            if a.status in COMMITTED_STATUSES and a.id != exclude_id
            and resolve_id(a.proposal.region_id) == region_id
            and not (proposal is not None and _same_proposal(a.proposal, proposal))]


def committed_region(region: dict, apps: list) -> dict:
    """Copy of the region with approved applications added to each known baseline."""
    if not apps:
        return region
    out = copy.deepcopy(region)
    totals = {"grid_mw": 0.0, "freshwater_mld": 0.0, "reclaimed_mld": 0.0, "land_ha": 0.0}
    for a in apps:
        fp = footprint(a.proposal)
        share = 0.5 if a.proposal.phases == 2 else 1.0
        totals["grid_mw"] += fp.peak_mw * share
        totals["freshwater_mld"] += fp.freshwater_mld * share
        totals["reclaimed_mld"] += fp.reclaimed_mld * share
        totals["land_ha"] += fp.campus_ha
    for key, add in totals.items():
        base = out.get("resources", {}).get(key, {}).get("baseline")
        if base and base.get("value") is not None:
            out["resources"][key]["baseline"] = {"value": base["value"] + add, "evidence": "simulated"}
    out["committed"] = {"applications": [a.id for a in apps], **{k: round(v, 3) for k, v in totals.items()}}
    return out
