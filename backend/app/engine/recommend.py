"""Site recommendation: hard requirements first, then ranking. A failed requirement is never viable."""
from ..constants import COOLING_PRESETS, DC_TYPE_PRESETS, HOURS_PER_YEAR
from ..data_loader import get_region, list_sites
from ..schemas import Proposal, Requirements, SiteVerification
from .simulate import simulate
from .suggest_ai import NAMES
from .verify import verify_site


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


def recommend(req: Requirements, region_of=get_region) -> list[SiteVerification]:
    results = []
    prices = [s["land"]["price_cr"]["value"] for s in list_sites() if s["land"].get("price_cr", {}).get("value")]
    pmin, pmax = (min(prices), max(prices)) if prices else (0, 1)
    for site in list_sites():
        if req.region and req.region not in (site["region_id"], site["district"]):
            continue
        land, water, power = verify_site(site)
        reasons, group = [], "viable"
        if land.route == "not_permitted":
            group = "excluded"
            reasons.append(f"Land zoned {land.zoning}: data centre not permitted")
        if req.min_acres and land.area_acres.value is not None and land.area_acres.value < req.min_acres:
            group = "excluded"
            reasons.append(f"Only {land.area_acres.value:g} acres (needs {req.min_acres:g})")
        if req.max_price_cr and land.price_cr.value is not None and land.price_cr.value > req.max_price_cr:
            group = "excluded"
            reasons.append(f"Price INR {land.price_cr.value:g} cr is above budget")
        proposal = proposal_from(req, site)
        sim = simulate(proposal, land_route=land.route, region_of=region_of)
        if sim.verdict == "reject" and group != "excluded":
            group = "excluded"
            reasons.append(f"Regional {NAMES.get(sim.binding, sim.binding)} limit would be breached "
                           "(the authority simulator can suggest fixes)")
        if water.groundwater in ("critical", "over_exploited") and group != "excluded":
            reasons.append(f"Groundwater is {water.groundwater.replace('_', '-')}: use bulk or treated water, not borewells")
        if group == "viable" and ("to_confirm" in (land.route, power.connection, water.bulk_supply)
                                  or "unknown" in (water.groundwater, power.connection) or sim.verdict == "unconfirmed"):
            group = "to_confirm"
            reasons.append("Some evidence still needs confirmation with the authority or utility")
        if land.land_cover and land.land_cover.flag and group != "excluded":
            group = "to_confirm"
            reasons.append(f"Satellite land cover (2021): {land.land_cover.flag}")
        # a requirement that cannot be checked is not a pass
        unchecked = []
        if req.min_acres and land.area_acres.value is None:
            unchecked.append("area")
        if req.max_price_cr and land.price_cr.value is None:
            unchecked.append("price")
        if unchecked and group != "excluded":
            group = "to_confirm"
            reasons.append(f"Not published, confirm with the land provider: {', '.join(unchecked)}")
        if group == "viable":
            reasons.append("Meets all selected requirements" if req.tenure == "either"
                           else "Meets all requirements that can be checked")
        # buy / lease is a preference: no source publishes tenure terms, so it is a note, not a filter
        if req.tenure != "either" and group != "excluded":
            reasons.append(f"Your {req.tenure} preference is not checked: terms are not published, ask the land provider")
        rank = None
        if group != "excluded" and sim.score is not None:
            price = land.price_cr.value
            if price is None or pmax == pmin:
                rank = round(sim.score, 1)  # no price to compare: environmental score only
                if price is None:
                    reasons.append("Ranked on environmental score only (price not published)")
            else:
                rank = round(0.6 * sim.score + 0.4 * (pmax - price) / (pmax - pmin) * 100, 1)
        results.append(SiteVerification(site_id=site["id"], name=site["name"], region_id=site["region_id"],
                                        district=site["district"], lat=site["lat"], lon=site["lon"],
                                        land=land, water=water, power=power, group=group,
                                        rank_score=rank, reasons=reasons,
                                        verdict=sim.verdict, score=sim.score, score_evidence=_score_evidence(sim),
                                        proposal=proposal, footprint=sim.footprint))
    order = {"viable": 0, "to_confirm": 1, "excluded": 2}
    return sorted(results, key=lambda r: (order[r.group], -(r.rank_score or 0)))
