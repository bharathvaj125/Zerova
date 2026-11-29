"""Site recommendation: hard requirements first, then ranking. A failed requirement is never viable.

Groups
  viable        meets every requirement that can be checked, nothing waiting for confirmation
  to_confirm    usable, but some evidence still has to be confirmed
  needs_change  fails only on a resource limit, and a design change on the same site passes it
  excluded      zoning, area or budget fails, or no design change passes the limits

Every site is returned. When the company picks a district, sites in other districts follow with
their distance, so a district with nothing suitable still leads somewhere.
"""
from typing import Optional

from ..constants import (COOLING_PRESETS, DC_TYPE_PRESETS, GROUNDWATER_FIT, HOURS_PER_YEAR,
                         POWER_DISTANCE_POINTS, SITE_FIT_WEIGHTS, WATER_DISTANCE_POINTS)
from ..data_loader import get_region, list_sites
from ..schemas import Proposal, Requirements, SiteFit, SiteVerification
from .footprint import footprint
from .optimise import optimise
from .simulate import simulate
from .suggest_ai import NAMES
from .verify import haversine_km, verify_site

GROUP_ORDER = {"viable": 0, "to_confirm": 1, "needs_change": 2, "excluded": 3}


def proposal_from(req: Requirements, site: dict) -> Proposal:
    cooling = req.cooling if req.cooling in COOLING_PRESETS else DC_TYPE_PRESETS[req.dc_type]["default_cooling"]
    preset = COOLING_PRESETS[cooling]
    it_mw = req.it_mw or 50
    utilization = DC_TYPE_PRESETS[req.dc_type]["utilization"]
    wue = preset["wue"]
    if req.water_mld is not None:  # the company's own water need replaces the cooling preset estimate
        wue = max(req.water_mld, 0) * 365 * 1000 / (it_mw * utilization * HOURS_PER_YEAR)
    return Proposal(region_id=site["region_id"], site_id=site["id"], dc_type=req.dc_type,
                    it_mw=it_mw, utilization=utilization,
                    cooling=cooling, pue_annual=preset["pue_annual"], pue_peak=preset["pue_peak"],
                    wue=wue, reclaimed_share={"treated": 1.0, "mixed": 0.5}.get(req.water_source, 0.0),
                    campus_acres=req.min_acres or 25, start_year=req.start_year or 2027)


def _score_evidence(sim) -> str:
    """A score is only as strong as the weakest limit behind it."""
    if sim.score is None:
        return "unknown"
    return "simulated" if any(c.limit.evidence == "simulated" for c in sim.checks) else "estimated"


def _by_distance(km: Optional[float], points) -> Optional[float]:
    """Straight lines between (km, score) points; flat beyond the ends."""
    if km is None:
        return None
    if km <= points[0][0]:
        return float(points[0][1])
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if km <= x1:
            return y0 + (y1 - y0) * (km - x0) / (x1 - x0)
    return float(points[-1][1])


def site_fit(land, water, power, environment: Optional[float]) -> SiteFit:
    """What differs between sites in one district: how close power and water are, and how much is published."""
    power_access = _by_distance(power.substation_km.value, POWER_DISTANCE_POINTS)
    distances = [d for d in (water.reservoir_km.value, water.stp_km.value) if d is not None]
    parts = [p for p in (_by_distance(min(distances) if distances else None, WATER_DISTANCE_POINTS),
                         GROUNDWATER_FIT.get(water.groundwater)) if p is not None]
    water_access = sum(parts) / len(parts) if parts else None
    known = [land.area_acres.value is not None, land.price_cr.value is not None, land.ownership != "unknown",
             land.listing == "available", water.bulk_supply == "available", power.connection == "likely"]
    rounded = lambda v: None if v is None else round(v, 1)  # noqa: E731
    return SiteFit(environment=rounded(environment), power_access=rounded(power_access),
                   water_access=rounded(water_access), evidence_known=round(100 * sum(known) / len(known), 1))


def _rank(fit: SiteFit) -> Optional[float]:
    """Weighted mean of the parts that are known. No environmental score means no rank."""
    if fit.environment is None:
        return None
    parts = [(getattr(fit, key), weight) for key, weight in SITE_FIT_WEIGHTS.items() if getattr(fit, key) is not None]
    return round(sum(v * w for v, w in parts) / sum(w for _, w in parts), 1)


def _design_change(proposal: Proposal, region_of, route) -> Optional[object]:
    """The smallest change on this same site that passes every known limit.
    Options that keep the company's capacity come before options that shrink or phase it."""
    options = optimise(proposal, limit=50, region_of=region_of, land_route=route, allow_move=False)
    if not options:
        return None
    return next((o for o in options if o.proposal.it_mw == proposal.it_mw), options[0])


def recommend(req: Requirements, region_of=get_region, sold: frozenset = frozenset()) -> list[SiteVerification]:
    wanted = None
    if req.region:
        try:
            wanted = get_region(req.region)
        except KeyError:
            wanted = None
    results = []
    for site in list_sites():
        if site["id"] in sold:  # an approved site is no longer for sale, so it is never suggested
            continue
        in_region = not req.region or req.region in (site["region_id"], site["district"])
        distance = None
        if wanted and wanted.get("centroid"):
            distance = round(haversine_km(wanted["centroid"][0], wanted["centroid"][1], site["lon"], site["lat"]), 1)
        land, water, power = verify_site(site)
        reasons, group = [], "viable"
        # hard requirements that no design change can fix
        if land.route == "not_permitted":
            group = "excluded"
            reasons.append(f"Land zoned {land.zoning}: data centre not permitted")
        if req.min_acres and land.area_acres.value is not None and land.area_acres.value < req.min_acres:
            group = "excluded"
            reasons.append(f"Only {land.area_acres.value:g} acres (needs {req.min_acres:g})")
        if req.max_price_cr and land.price_cr.value is not None and land.price_cr.value > req.max_price_cr:
            group = "excluded"
            reasons.append(f"Price INR {land.price_cr.value:g} cr is above your budget of {req.max_price_cr:g}")

        proposal = proposal_from(req, site)
        sim = simulate(proposal, land_route=land.route, region_of=region_of)
        requested_verdict, requested_score = sim.verdict, sim.score
        changes: list[str] = []
        if sim.verdict == "reject" and group != "excluded":
            limit_name = NAMES.get(sim.binding, sim.binding)
            option = _design_change(proposal, region_of, land.route)
            if option is None:
                group = "excluded"
                reasons.append(f"Regional {limit_name} limit would be breached, and no design change on this site "
                               "passes it")
            else:
                group = "needs_change"
                changes = option.changes
                proposal = option.proposal
                sim = simulate(proposal, land_route=land.route, region_of=region_of)
                reasons.append(f"As you asked for it, the regional {limit_name} limit would be breached")
                reasons.append(f"It passes with this change: {'; '.join(changes)}")
                if proposal.reclaimed_share > 0 and water.treated_surplus_mld.value is None:
                    far = water.stp_km.value
                    reasons.append("Treated-water supply is not published"
                                   + (f" (nearest sewage plant {far:g} km away)" if far is not None else "")
                                   + ": confirm it first")

        if water.groundwater in ("critical", "over_exploited") and group != "excluded":
            reasons.append(f"Groundwater is {water.groundwater.replace('_', '-')}: use bulk or treated water, not borewells")
        if sim.verdict == "unconfirmed" and group != "excluded":
            missing = [NAMES.get(c.resource, c.resource) for c in sim.checks if c.status == "unknown"]
            reasons.append(f"No limit is known for {', '.join(missing)}, so the result cannot be confirmed")
        if group == "viable" and ("to_confirm" in (land.route, power.connection, water.bulk_supply)
                                  or "unknown" in (water.groundwater, power.connection) or sim.verdict == "unconfirmed"):
            group = "to_confirm"
            reasons.append("Some evidence still needs confirmation with the authority or utility")
        if land.land_cover and land.land_cover.flag and group != "excluded":
            group = "to_confirm" if group == "viable" else group
            reasons.append(f"Satellite land cover (2021): {land.land_cover.flag}")
        # a warning never excludes a site or changes its score: it holds it at "to confirm"
        if land.nature and land.nature.flags and group != "excluded":
            group = "to_confirm" if group == "viable" else group
            reasons.extend(f"Check: {flag}" for flag in land.nature.flags)
        # a requirement that cannot be checked is not a pass
        unchecked = []
        if req.min_acres and land.area_acres.value is None:
            unchecked.append("area")
        if req.max_price_cr and land.price_cr.value is None:
            unchecked.append("price")
        if unchecked and group != "excluded":
            group = "to_confirm" if group == "viable" else group
            reasons.append(f"Not published, confirm with the land provider: {', '.join(unchecked)}")
        if group == "viable":
            reasons.append("Meets all your requirements" if req.tenure == "either"
                           else "Meets every requirement that can be checked")
        # buy / lease: no source publishes tenure terms, so it is a note, never a filter
        if req.tenure != "either" and group != "excluded":
            reasons.append(f"Your {req.tenure} preference is not checked: terms are not published, ask the land provider")

        fit = site_fit(land, water, power, None if group == "excluded" else sim.score)
        results.append(SiteVerification(
            site_id=site["id"], name=site["name"], region_id=site["region_id"], district=site["district"],
            lat=site["lat"], lon=site["lon"], land=land, water=water, power=power, group=group,
            rank_score=None if group == "excluded" else _rank(fit), reasons=reasons,
            verdict=sim.verdict, score=sim.score, score_evidence=_score_evidence(sim),
            proposal=proposal, footprint=footprint(proposal), fit=fit, changes=changes,
            requested_verdict=requested_verdict, requested_score=requested_score,
            in_region=in_region, distance_km=distance))

    def order(r: SiteVerification):
        # sites with no score sort after scored ones, ordered by how good their access is
        access = (r.fit.power_access or 0) + (r.fit.water_access or 0)
        return (not r.in_region, GROUP_ORDER[r.group], r.rank_score is None, -(r.rank_score or 0), -access,
                r.distance_km or 0)

    return sorted(results, key=order)
