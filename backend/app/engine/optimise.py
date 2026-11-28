"""Proposal optimiser: find the smallest changes that make a proposal pass every known check.

Brute-forces cooling x treated-water share x capacity x phasing x region (a few hundred
combinations), evaluates each with the same engine, keeps the best option for each kind of
change, and returns the cheapest ones. Ties prefer a higher score, then lower freshwater
pressure (drinking water is protected first).
"""
import itertools

from ..constants import (COOLING_PRESETS, OPT_CAPACITY_FACTORS, OPT_CHANGE_COST, OPT_PHASES,
                         OPT_RECLAIMED_SHARES)
from ..data_loader import get_region, list_regions
from ..schemas import FixOption, Proposal
from .pressure import overall_score, verdict
from .simulate import checks_for
from .suggest_ai import explain
from .verify import site_open_checks


def _changes(base: Proposal, cand: Proposal, cap: float, first_phase: bool) -> tuple[list[str], list[str], int]:
    changes, kinds, cost = [], [], 0
    if cand.cooling != base.cooling:
        changes.append(f"Switch cooling to {COOLING_PRESETS[cand.cooling]['label']}")
        kinds.append("cooling")
    if cand.reclaimed_share != base.reclaimed_share:
        changes.append(f"Use {round(cand.reclaimed_share * 100)}% treated wastewater for cooling")
        kinds.append("reclaimed")
    if cap != 1.0:
        changes.append(f"Reduce IT capacity to {cand.it_mw:g} MW")
        kinds.append("capacity")
    if first_phase:
        changes.append(f"Approve a first phase of {cand.it_mw:g} MW only (the second phase needs a new review)")
        kinds.append("phases")
    if cand.region_id != base.region_id:
        changes.append(f"Move to {get_region(cand.region_id).get('name', cand.region_id)}")
        kinds.append("site")
    cost = sum(OPT_CHANGE_COST[k] for k in kinds)
    return changes, kinds, cost


def _fresh(checks) -> float:
    c = next((c for c in checks if c.resource == "freshwater_mld"), None)
    return c.pressure_after if c and c.pressure_after is not None else 9.9


def optimise(base: Proposal, limit: int = 3, region_of=get_region, land_route: str | None = None,
             allow_move: bool = True) -> list[FixOption]:
    cache: dict[str, dict] = {}

    def region(rid):
        if rid not in cache:
            cache[rid] = region_of(rid)
        return cache[rid]

    coolings = [base.cooling] + [c for c in COOLING_PRESETS if c != base.cooling]
    regions = [base.region_id]
    if allow_move:
        regions += [r["id"] for r in list_regions() if r["id"] != base.region_id][:3]
    best_per_kind: dict[tuple, tuple] = {}
    for cooling, share, cap, phases, region_id in itertools.product(
            coolings, OPT_RECLAIMED_SHARES, OPT_CAPACITY_FACTORS, OPT_PHASES, regions):
        cand = base.model_copy()
        if cooling != base.cooling:
            preset = COOLING_PRESETS[cooling]
            cand = cand.model_copy(update={"cooling": cooling, "pue_annual": preset["pue_annual"],
                                           "pue_peak": preset["pue_peak"], "wue": preset["wue"]})
        # "2 phases" means: ask for the first half now. The returned proposal is exactly that half, so
        # re-simulating it gives the same result as the card. It is not combined with a capacity cut.
        first_phase = phases == 2
        if first_phase and cap != 1.0:
            continue
        cand = cand.model_copy(update={"reclaimed_share": share,
                                       "it_mw": round(base.it_mw * cap / (2 if first_phase else 1), 2),
                                       "phases": 1 if first_phase else base.phases, "region_id": region_id})
        changes, kinds, cost = _changes(base, cand, 1.0 if first_phase else cap, first_phase)
        if cost == 0:
            continue
        checks, _ = checks_for(cand, region(region_id), include_pending=False)
        moved = region_id != base.region_id
        if moved:  # a different area means a different, not yet chosen site
            cand = cand.model_copy(update={"site_id": None})
        # no design change can fix the zoning of the current site
        site_route, open_items = site_open_checks(cand.site_id, cand.reclaimed_share)
        v = verdict([c.status for c in checks], None if moved else (land_route or site_route),
                    anything_to_confirm=bool(open_items))
        if v not in ("approve", "conditional"):
            continue
        score = overall_score([c.score for c in checks]) or 0.0
        key = (cost, -score, _fresh(checks))
        k = tuple(kinds)
        if k not in best_per_kind or key < best_per_kind[k][0]:
            best_per_kind[k] = (key, cand, checks, score, v, changes)

    options = []
    for key, cand, checks, score, v, changes in sorted(best_per_kind.values(), key=lambda x: x[0])[:limit]:
        opt = FixOption(label=" + ".join(changes), changes=changes, proposal=cand, checks=checks,
                        score=round(score, 1), verdict=v, change_cost=key[0], ai_explanation="")
        opt.ai_explanation = explain(opt)
        options.append(opt)
    return options
