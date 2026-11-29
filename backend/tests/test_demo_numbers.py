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


def test_land_cover_flags_never_exclude():
    from app.engine.recommend import recommend
    from app.schemas import Requirements
    flagged = [r for r in recommend(Requirements(it_mw=10)) if r.land.land_cover and r.land.land_cover.flag]
    assert flagged, "expected some sites with a satellite land-cover flag"
    assert all(r.group != "viable" for r in flagged)
    assert all("Satellite land cover" not in x for r in flagged if r.group == "excluded" for x in r.reasons)


def test_approved_application_uses_up_headroom():
    from app.data_loader import get_region
    from app.engine.ledger import committed, committed_region
    from app.schemas import Application
    other = DEMO.model_copy(update={"it_mw": 10, "campus_acres": 5})
    approved = Application(id="APP-900", company="X", site_id=None, proposal=other, status="approved",
                           submitted_at="2026-11-28T00:00:00+00:00")

    def resolve(rid):
        return get_region(rid)["id"]

    def lookup(rid):
        r = get_region(rid)
        return committed_region(r, committed([approved], r["id"], resolve, proposal=DEMO))

    def grid(s):
        return next(c for c in s.checks if c.resource == "grid_mw").pressure_after

    before, after = simulate(DEMO), simulate(DEMO, region_of=lookup)
    assert grid(after) == pytest.approx(grid(before) + 14 / 400)
    assert any("APP-900" in n for n in after.notes)
    # re-testing the approved proposal itself must not count it twice
    assert committed([approved], resolve(DEMO.region_id), resolve, proposal=other) == []


def test_ledger_does_not_sum_phases_of_one_campus():
    from app.engine.ledger import summarise
    rows = [{"id": "a", "campus_id": "c", "region_id": "r", "status": "operating", "it_mw": 10},
            {"id": "b", "campus_id": "c", "region_id": "r", "status": "operating", "it_mw": 19}]
    assert summarise(rows, "r")["operating"]["reported_it_mw"] == 19


def test_unknown_price_or_area_is_never_a_pass_or_a_bargain():
    from app.engine.recommend import recommend
    from app.schemas import Requirements
    for r in recommend(Requirements(min_acres=25, max_price_cr=40, it_mw=50)):
        if r.land.price_cr.value is None or r.land.area_acres.value is None:
            assert r.group != "viable", r.name
            # price is a budget filter, not a ranking bonus, and a missing value lowers "evidence known"
            assert r.fit.evidence_known < 100, r.name
            if r.group != "excluded":
                assert any("Not published" in x for x in r.reasons), r.name


def test_buy_or_lease_preference_is_a_note_not_a_filter():
    from app.engine.recommend import recommend
    from app.schemas import Requirements
    base = {"region": "tg-medchal", "min_acres": 25, "max_price_cr": 40, "it_mw": 50, "water_mld": 0.5}
    either = recommend(Requirements(**base))
    buy = recommend(Requirements(**base, tenure="buy"))
    assert [r.group for r in either] == [r.group for r in buy]
    assert any(r.group == "viable" for r in buy)
    assert all(any("buy preference is not checked" in x for x in r.reasons) for r in buy if r.group != "excluded")


def test_company_water_need_and_mixed_source_are_used():
    from app.engine.recommend import proposal_from
    from app.schemas import Requirements
    site = {"id": "s", "region_id": "tg-rangareddy"}
    p = proposal_from(Requirements(it_mw=50, water_mld=0.9, water_source="mixed"), site)
    assert footprint(p).site_water_mld == pytest.approx(0.9)
    assert footprint(p).freshwater_mld == pytest.approx(0.45)


def test_simulator_rejects_non_permitted_zoning():
    from fastapi.testclient import TestClient
    from app.main import app
    client = TestClient(app)
    body = {**DEMO.model_dump(), "region_id": "tg-yadadri-bhongiri", "site_id": "demo-site-d", "it_mw": 5,
            "campus_acres": 5}
    data = client.post("/api/suggest", json=body).json()
    assert data["simulation"]["verdict"] == "reject"
    assert "zoning" in data["advice"]["text"]
    # any fix that is offered has to move elsewhere and must not carry the rejected site along
    for option in data["options"]:
        assert option["proposal"]["region_id"] != "tg-yadadri-bhongiri"
        assert option["proposal"]["site_id"] is None
    assert client.post("/api/simulate", json=body).json()["verdict"] == "reject"


def test_unconfirmed_water_or_power_blocks_a_plain_approve():
    # small proposal: every resource stays well under 80% of its limit
    small = {"it_mw": 2, "campus_acres": 2, "reclaimed_share": 0, "region_id": "tg-medchal"}

    def run(site_id):
        return simulate(DEMO.model_copy(update={**small, "site_id": site_id}))

    verified = run("demo-site-b")  # connection likely, bulk water available
    assert all(c.status == "ok" for c in verified.checks)
    assert verified.verdict == "approve"
    no_site = run(None)
    assert no_site.verdict == "conditional"
    assert any("no verified site" in n for n in no_site.notes)
    # demo site A: government industrial land, but its bulk water supply is still to confirm
    pending_water = simulate(DEMO.model_copy(update={**small, "region_id": "tg-rangareddy", "site_id": "demo-site-a"}))
    assert pending_water.verdict != "approve"


def test_open_checks_name_what_is_missing():
    from app.engine.verify import site_open_checks
    assert site_open_checks("demo-site-b")[1] == []
    assert "power connection" in site_open_checks("demo-site-c")[1]
    assert "water supply" in site_open_checks("demo-site-a")[1]


def test_recommendation_can_be_submitted_as_an_application(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from app import store
    from app.main import app
    monkeypatch.setattr(store, "DB_PATH", tmp_path / "apply.db")
    store.init()
    client = TestClient(app)
    sites = client.post("/api/recommend", json={"region": "tg-medchal", "min_acres": 25, "it_mw": 50}).json()
    assert all(s["site_id"] != "demo-site-b" for s in sites)  # sold to the approved APP-002
    viable = next(s for s in sites if s["group"] != "excluded")
    assert viable["verdict"] in ("approve", "conditional")
    assert viable["score"] is not None
    assert viable["proposal"]["site_id"] == viable["site_id"]
    body = {"company": "  Test Co  ", "site_id": viable["site_id"], "proposal": viable["proposal"]}
    made = client.post("/api/applications", json=body).json()
    assert made["company"] == "Test Co" and made["status"] == "submitted"
    # the application's screening matches what the company saw on the card
    assert (made["verdict"], made["score"]) == (viable["verdict"], viable["score"])

    def public_names():
        return [p["name"] for p in client.get("/api/public/tg-medchal").json()["projects"]]

    assert "Test Co" not in public_names()  # private while only submitted
    client.patch(f"/api/applications/{made['id']}", json={"status": "under_review"})
    assert "Test Co" in public_names()


def test_every_fix_card_gives_the_same_result_when_applied():
    from app.data_loader import load
    for a in load("applications.json"):
        p = Proposal(**a["proposal"])
        for option in optimise(p):
            again = simulate(option.proposal)
            assert (again.verdict, again.score) == (option.verdict, option.score), (a["id"], option.label)


def test_approving_an_applied_fix_records_the_fixed_design(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from app import store
    from app.main import app
    monkeypatch.setattr(store, "DB_PATH", tmp_path / "decide.db")
    store.init()
    client = TestClient(app)
    original = client.get("/api/applications/APP-001").json()
    fixed = {**original["proposal"], "reclaimed_share": 1.0}
    done = client.patch("/api/applications/APP-001", json={"status": "conditional", "proposal": fixed}).json()
    assert done["proposal"]["reclaimed_share"] == 1.0 and done["verdict"] == "conditional"
    assert done["submitted_proposal"]["reclaimed_share"] == 0
    moved = {**fixed, "region_id": "tg-medchal", "site_id": None}
    assert client.patch("/api/applications/APP-001", json={"status": "approved", "proposal": moved}).status_code == 422
    # rejecting never swaps in a different design
    other = client.patch("/api/applications/APP-006",
                         json={"status": "rejected", "proposal": {**fixed, "it_mw": 1}}).json()
    assert other["proposal"]["it_mw"] == 8


def test_unknown_limit_stays_unknown():
    r = simulate(DEMO.model_copy(update={"region_id": "tg-yadadri-bhongiri"}))
    grid = next(c for c in r.checks if c.resource == "grid_mw")
    assert grid.status == "unknown" and grid.score is None
    assert r.verdict in ("reject", "unconfirmed")


def test_real_feature_names_are_not_attached_to_simulated_distances():
    from app.data_loader import get_site
    from app.engine.verify import verify_site
    _, water, _ = verify_site(get_site("demo-site-b"))
    assert water.reservoir_km.evidence == "simulated"
    assert water.reservoir_name is None and water.stp_name is None


def _fresh_client(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from app import store
    from app.main import app
    monkeypatch.setattr(store, "DB_PATH", tmp_path / "views.db")
    store.init()
    return TestClient(app)


def test_public_and_analyst_totals_include_approvals(monkeypatch, tmp_path):
    client = _fresh_client(monkeypatch, tmp_path)
    before = client.get("/api/public/tg-rangareddy").json()["resources"]["grid_mw"]["used"]
    original = client.get("/api/applications/APP-001").json()["proposal"]
    fixed = {**original, "reclaimed_share": 1.0}
    done = client.patch("/api/applications/APP-001", json={
        "status": "conditional", "conditions": ["Use 100% treated wastewater for cooling"], "proposal": fixed})
    assert done.status_code == 200
    public = client.get("/api/public/tg-rangareddy").json()
    assert public["resources"]["grid_mw"]["used"] == pytest.approx(before + 70)
    assert "APP-001" in public["committed"]["applications"]
    card = next(p for p in public["projects"] if p.get("application_id") == "APP-001")
    assert card["conditions"] == ["Use 100% treated wastewater for cooling"]
    row = next(r for r in client.get("/api/analyst/summary").json()["regions"] if r["region_id"] == "tg-rangareddy")
    assert row["grid_mw"] == pytest.approx(public["resources"]["grid_mw"]["pressure"])
    assert "APP-001" in row["committed"]["applications"]


def test_verify_any_point(monkeypatch, tmp_path):
    client = _fresh_client(monkeypatch, tmp_path)
    inside = client.get("/api/verify-point", params={"lat": 17.14027, "lon": 78.40924}).json()
    assert inside["region_id"] == "tg-rangareddy"
    assert inside["land"]["route"] == "to_confirm"
    assert inside["power"]["substation_km"]["value"] is not None
    assert client.get("/api/verify-point", params={"lat": 12.97, "lon": 77.59}).status_code == 404


def test_availability_year_and_footprint_on_recommendations(monkeypatch, tmp_path):
    client = _fresh_client(monkeypatch, tmp_path)
    rows = client.post("/api/recommend", json={"it_mw": 50, "start_year": 2029}).json()
    assert all(r["proposal"]["start_year"] == 2029 for r in rows)
    assert all(r["footprint"]["peak_mw"] > 0 for r in rows)


def test_every_district_leads_to_a_suggestion():
    from app.data_loader import list_regions
    from app.engine.recommend import recommend
    from app.schemas import Requirements
    for region in list_regions():
        rows = recommend(Requirements(region=region["id"], min_acres=25, max_price_cr=40, it_mw=50, water_mld=1))
        assert any(r.group != "excluded" for r in rows), region["id"]
        # the chosen district's sites always come first
        flags = [r.in_region for r in rows]
        assert flags == sorted(flags, reverse=True)
        assert all(r.distance_km is not None for r in rows)


def test_needs_change_sites_pass_with_the_change_they_name():
    from app.engine.recommend import recommend
    from app.engine.simulate import simulate
    from app.schemas import Requirements
    rows = recommend(Requirements(region="tg-rangareddy", it_mw=50, water_mld=1, cooling="hybrid"))
    changed = [r for r in rows if r.group == "needs_change"]
    assert changed, "Rangareddy sites should pass with a design change"
    for r in changed:
        assert r.changes and r.requested_verdict == "reject" and r.verdict in ("approve", "conditional")
        again = simulate(r.proposal)
        assert (again.verdict, again.score) == (r.verdict, r.score), r.name
        assert r.proposal.site_id == r.site_id and r.proposal.region_id == r.region_id


def test_hard_requirements_are_never_fixed_by_a_design_change():
    from app.engine.recommend import recommend
    from app.schemas import Requirements
    for r in recommend(Requirements(min_acres=25, max_price_cr=40, it_mw=50)):
        too_small = r.land.area_acres.value is not None and r.land.area_acres.value < 25
        too_dear = r.land.price_cr.value is not None and r.land.price_cr.value > 40
        if too_small or too_dear or r.land.route == "not_permitted":
            assert r.group == "excluded" and r.rank_score is None and not r.changes, r.name


def test_sites_in_one_district_are_ranked_by_real_differences():
    from app.engine.recommend import recommend
    from app.schemas import Requirements
    rows = recommend(Requirements(region="tg-medchal", it_mw=50, water_mld=1))
    ranked = [r.rank_score for r in rows if r.in_region and r.group == "to_confirm" and r.rank_score is not None]
    assert len(set(ranked)) > 1 and ranked == sorted(ranked, reverse=True)
    assert all(r.fit and r.fit.evidence_known is not None for r in rows)


def test_nearby_features_have_positions(monkeypatch, tmp_path):
    client = _fresh_client(monkeypatch, tmp_path)
    real = client.get("/api/sites/tg-chandanvelly/nearby").json()
    kinds = {f["kind"] for f in real["features"]}
    assert {"substation", "reservoir", "stp"} <= kinds and not real["card_uses_simulated"]
    assert all(76 < f["lon"] < 82 and 15 < f["lat"] < 20.5 and f["km"] >= 0 for f in real["features"])
    assert client.get("/api/sites/demo-site-a/nearby").json()["card_uses_simulated"]
    assert client.get("/api/verify-point", params={"lat": 17.14, "lon": 78.41}).json()["nearby"]
    assert client.get("/api/sites/nope/nearby").status_code == 404


def test_nature_warnings_apply_to_real_sites_only_and_block_a_plain_approve():
    from app.data_loader import list_sites
    from app.engine.verify import site_open_checks, verify_site
    sites = list_sites()
    assert all(verify_site(s)[0].nature is None for s in sites if s["evidence"] == "simulated")
    flagged = [s for s in sites if (verify_site(s)[0].nature or None) and verify_site(s)[0].nature.flags]
    assert flagged
    assert "nearby river, canal, forest or protected area" in site_open_checks(flagged[0]["id"])[1]
