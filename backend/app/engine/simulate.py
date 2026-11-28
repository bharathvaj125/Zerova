"""+1 facility simulation: before/after regional checks, binding constraint, score and verdict."""
from typing import Optional

from ..constants import LITRES_PER_PERSON_PER_DAY
from ..data_loader import get_region
from ..schemas import Num, Proposal, ResourceCheck, SimulateResult
from .footprint import footprint
from .verify import site_open_checks
from .pressure import overall_score, pressure, resource_score, status, verdict

# resource key in regions.json -> (footprint attribute, unit)
RESOURCES = {
    "grid_mw": ("peak_mw", "MW"),
    "freshwater_mld": ("freshwater_mld", "MLD"),
    "reclaimed_mld": ("reclaimed_mld", "MLD"),
    "land_ha": ("campus_ha", "ha"),
}


def _num(d: Optional[dict], unit: str) -> Num:
    if not d:
        return Num(value=None, unit=unit, evidence="unknown")
    return Num(value=d.get("value"), unit=unit, evidence=d.get("evidence", "unknown"), source_id=d.get("source_id"))


def checks_for(p: Proposal, region: dict, include_pending: bool = True) -> tuple[list[ResourceCheck], object]:
    fp = footprint(p)
    checks = []
    for key, (attr, unit) in RESOURCES.items():
        r = region.get("resources", {}).get(key, {})
        limit = _num(r.get("limit"), unit)
        base = _num(r.get("baseline"), unit)
        pending = (r.get("pending") or {}).get("value", 0) if include_pending else 0
        add = getattr(fp, attr)
        after_val = None if base.value is None else base.value + (pending or 0) + add
        after = Num(value=after_val, unit=unit, evidence="simulated" if after_val is not None else "unknown")
        p_before = pressure(base.value, limit.value)
        p_after = pressure(after_val, limit.value)
        checks.append(ResourceCheck(resource=key, limit=limit, baseline=base, after=after,
                                    pressure_before=p_before, pressure_after=p_after,
                                    status=status(p_after), score=resource_score(p_after)))
    return checks, fp


def simulate(p: Proposal, include_pending: bool = False, land_route: Optional[str] = None,
             region_of=get_region) -> SimulateResult:
    """region_of lets the API pass regions that already include approved applications.
    The site's land, water and power checks are applied here so that no caller can skip them."""
    region = region_of(p.region_id)
    site_route, open_items = site_open_checks(p.site_id, p.reclaimed_share)
    land_route = land_route or site_route
    checks, fp = checks_for(p, region, include_pending)
    known = [c for c in checks if c.pressure_after is not None]
    binding = max(known, key=lambda c: c.pressure_after).resource if known else None
    score = overall_score([c.score for c in checks])

    grid = next(c for c in checks if c.resource == "grid_mw")
    if grid.limit.value is not None and grid.baseline.value is not None:
        head_facility_mw = grid.limit.value - grid.baseline.value
        headroom = Num(value=round(head_facility_mw / p.pue_peak, 2), unit="MW IT", evidence="simulated")
    else:
        headroom = Num(value=None, unit="MW IT", evidence="unknown")

    jobs = region.get("jobs_per_project") or {}
    notes = []
    if land_route == "not_permitted":
        notes.append("Land zoning does not permit a data centre on this site.")
    if open_items:
        notes.append(f"To confirm before approval: {', '.join(open_items)}.")
    committed = region.get("committed")
    if committed:
        notes.append(f"Baseline includes already-approved applications: {', '.join(committed['applications'])}.")
    if any(c.limit.evidence == "simulated" for c in checks):
        notes.append("Regional limits are simulated for the demo; confirm with the utility before any decision.")
    if any(c.limit.evidence == "estimated" for c in checks):
        notes.append("District limits here are estimated by Zerova from public data and our own assumptions. "
                     "They are not official; confirm with the utility before any decision.")
    return SimulateResult(
        proposal=p, footprint=fp, checks=checks, binding=binding,
        score=None if score is None else round(score, 1),
        verdict=verdict([c.status for c in checks], land_route, anything_to_confirm=bool(open_items)),
        headroom_mw=headroom,
        jobs=Num(value=jobs.get("value"), unit="jobs", evidence=jobs.get("evidence", "unknown")),
        people_equivalent=round(fp.site_water_mld * 1_000_000 / LITRES_PER_PERSON_PER_DAY),
        notes=notes,
    )
