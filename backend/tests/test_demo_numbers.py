"""Acceptance numbers from the work split (page 3). These must never change silently."""
import pytest

from app.engine.footprint import footprint
from app.engine.optimise import optimise
from app.engine.pressure import resource_score, status
from app.engine.simulate import simulate
from app.schemas import Proposal

DEMO = Proposal(region_id="tg-rangareddy", it_mw=50, utilization=0.8, cooling="custom", pue_annual=1.4,
                pue_peak=1.4, wue=0.8, campus_acres=25)


def test_footprint_numbers():
    fp = footprint(DEMO)
    assert fp.it_mwh == pytest.approx(350_400)
    assert fp.facility_mwh == pytest.approx(490_560)
    assert fp.peak_mw == pytest.approx(70)
    assert fp.carbon_t == pytest.approx(331_128)
    assert fp.site_water_m3 == pytest.approx(280_320)
    assert fp.site_water_mld == pytest.approx(0.768, abs=1e-3)
    assert fp.generation_water_mld == pytest.approx(3.226, abs=1e-3)
    assert fp.campus_ha == pytest.approx(10.117, abs=1e-3)
    assert fp.generation_land_ha_year == pytest.approx(750.6, abs=0.1)


def test_simulate_reject():
    r = simulate(DEMO)
    by = {c.resource: c for c in r.checks}
    assert by["grid_mw"].pressure_after == pytest.approx(0.95)
    assert by["freshwater_mld"].pressure_after == pytest.approx(1.134)
    assert r.binding == "freshwater_mld"
    assert r.verdict == "reject"
    assert round(r.score) == 10
    assert r.people_equivalent == 5689


def test_pending_project_breaches_grid():
    r = simulate(DEMO, include_pending=True)
    grid = next(c for c in r.checks if c.resource == "grid_mw")
    assert grid.pressure_after == pytest.approx(1.025)


def test_treated_wastewater_fix():
    r = simulate(DEMO.model_copy(update={"reclaimed_share": 1.0}))
    by = {c.resource: c for c in r.checks}
    assert by["freshwater_mld"].pressure_after == pytest.approx(0.75)
    assert by["reclaimed_mld"].pressure_after == pytest.approx(0.868, abs=1e-3)
    assert r.verdict == "conditional"
    assert round(r.score) == 38


def test_optimiser_offers_passing_fixes():
    options = optimise(DEMO)
    assert 1 <= len(options) <= 3
    assert all(o.verdict in ("approve", "conditional") for o in options)
    assert any(o.proposal.reclaimed_share == 1.0 for o in options)


@pytest.mark.parametrize("p,expected", [(0.7999, "ok"), (0.8, "warning"), (0.9999, "warning"), (1.0, "breach"), (None, "unknown")])
def test_threshold_edges(p, expected):
    assert status(p) == expected


def test_score_points():
    assert resource_score(0.5) == 100
    assert resource_score(0.8) == pytest.approx(60)
    assert resource_score(1.0) == pytest.approx(30)
    assert resource_score(1.5) == 0


def test_negative_input_rejected():
    with pytest.raises(ValueError):
        Proposal(region_id="tg-rangareddy", it_mw=-5, utilization=0.8, pue_annual=1.4, pue_peak=1.4, wue=0.8, campus_acres=25)


def test_land_routes():
    from app.engine.verify import land_route
    assert land_route("industrial", "government") == "apply_allotment"
    assert land_route("industrial", "private") == "negotiate_owner"
    assert land_route("agricultural", "private") == "not_permitted"
    assert land_route("industrial", "unknown") == "to_confirm"


def test_groundwater_categories():
    from app.engine.verify import groundwater_category
    assert groundwater_category(45.91) == "safe"
    assert groundwater_category(82) == "semi_critical"
    assert groundwater_category(95) == "critical"
    assert groundwater_category(104) == "over_exploited"
    assert groundwater_category(None) == "unknown"


def test_unknown_limit_stays_unknown():
    r = simulate(DEMO.model_copy(update={"region_id": "tg-yadadri-bhongiri"}))
    grid = next(c for c in r.checks if c.resource == "grid_mw")
    assert grid.status == "unknown" and grid.score is None
    assert r.verdict in ("reject", "unconfirmed")
