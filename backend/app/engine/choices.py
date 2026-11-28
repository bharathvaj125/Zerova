"""Water and cooling choices for one facility at one place: what each does to the district, and which is
the most sustainable. Same engine as the verdict, so every number matches the rest of the app."""
from typing import Optional

from ..constants import COOLING_PRESETS
from ..data_loader import get_region, get_site
from ..schemas import Choice, Proposal
from .footprint import footprint
from .simulate import simulate
from .verify import route_for_site, verify_site

VERDICT_RANK = {"approve": 0, "conditional": 1, "unconfirmed": 2, "reject": 3}
WATER = [("water-fresh", "Freshwater only", 0.0), ("water-mixed", "Half treated wastewater", 0.5),
         ("water-treated", "All treated wastewater", 1.0)]


def _water_note(site_id: Optional[str], share: float) -> Optional[str]:
    if share == 0:
        return None
    if not site_id:
        return "A treated-water supply at this spot has to be arranged and confirmed."
    try:
        water = verify_site(get_site(site_id))[1]
    except KeyError:
        return None
    far = water.stp_km.value
    near = f"Nearest sewage plant {far:g} km away" if far is not None else "No sewage plant distance is available"
    if water.treated_surplus_mld.value is None:
        return f"{near}; its spare treated water is not published, so confirm it."
    return f"{near}; spare treated water {water.treated_surplus_mld.value:g} MLD."


def choices(base: Proposal, region_of=get_region) -> list[Choice]:
    route = route_for_site(base.site_id)
    options: list[tuple[str, str, str, Proposal]] = [("current", "design", "Your design as entered", base)]
    for key, label, share in WATER:
        if abs(share - base.reclaimed_share) > 1e-9:
            options.append((key, "water", label, base.model_copy(update={"reclaimed_share": share})))
    for name, preset in COOLING_PRESETS.items():
        if name != base.cooling:
            update = {"cooling": name, "pue_annual": preset["pue_annual"], "pue_peak": preset["pue_peak"],
                      "wue": preset["wue"]}
            options.append((f"cooling-{name}", "cooling", f"{preset['label']} cooling", base.model_copy(update=update)))

    results = []
    for key, kind, label, proposal in options:
        sim = simulate(proposal, land_route=route, region_of=region_of)
        fp = footprint(proposal)
        results.append(Choice(
            key=key, kind=kind, label=label, proposal=proposal, score=sim.score, verdict=sim.verdict,
            binding=sim.binding, checks=sim.checks, freshwater_mld=round(fp.freshwater_mld, 3),
            reclaimed_mld=round(fp.reclaimed_mld, 3), peak_mw=round(fp.peak_mw, 1),
            note=_water_note(proposal.site_id, proposal.reclaimed_share) if kind != "cooling" else None))

    # the most sustainable passing choice: verdict first, then score, then the least drinking water
    passing = [c for c in results if c.verdict in ("approve", "conditional")]
    if passing:
        best = min(passing, key=lambda c: (VERDICT_RANK[c.verdict], -(c.score or 0), c.freshwater_mld, c.key != "current"))
        best.recommended = True
    return results
