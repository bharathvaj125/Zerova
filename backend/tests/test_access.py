"""Who may see and do what. These try to break the rules, not just use them."""
import pytest
from fastapi.testclient import TestClient

from app import auth, store
from app.main import app

DEMO = {"region_id": "tg-medchal", "site_id": None, "dc_type": "ai", "it_mw": 20, "utilization": 0.8,
        "cooling": "liquid", "pue_annual": 1.15, "pue_peak": 1.25, "wue": 0.1, "reclaimed_share": 0,
        "campus_acres": 25, "start_year": 2028, "phases": 1}


@pytest.fixture()
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(store, "DB_PATH", tmp_path / "access.db")
    store.init()
    auth.seed()
    auth._failures.clear()
    c = TestClient(app)
    c.anonymous = True
    return c


def account(name):
    return next(a for a in auth.demo_accounts() if a["username"] == name)


def sign_in(client, name):
    reply = client.post("/api/auth/signin", json={"username": name, "password": account(name)["password"]})
    assert reply.status_code == 200, reply.text
    return {"authorization": f"Bearer {reply.json()['token']}"}


@pytest.mark.parametrize("method,url", [
    ("get", "/api/applications"), ("get", "/api/applications/APP-001"), ("get", "/api/analyst/summary"),
    ("post", "/api/recommend"), ("post", "/api/simulate"), ("get", "/api/auth/me"),
])
def test_nothing_private_without_signing_in(client, method, url):
    assert getattr(client, method)(url).status_code == 401


def test_a_forged_or_expired_token_is_refused(client, monkeypatch):
    good = sign_in(client, "authority")
    body = good["authorization"].split()[1].split(".")[0]
    assert client.get("/api/applications", headers={"authorization": f"Bearer {body}.forged"}).status_code == 401
    monkeypatch.setattr(auth, "TOKEN_HOURS", -1)
    assert client.get("/api/applications", headers=sign_in(client, "authority")).status_code == 401


def test_only_the_authority_can_see_enter_or_decide_requests(client):
    entry = {"company": "Offline Co", "proposal": DEMO}
    for name in ("democo-a", "resident", "analyst"):
        who = sign_in(client, name)
        assert client.get("/api/applications", headers=who).status_code == 403
        assert client.get("/api/applications/APP-001", headers=who).status_code == 403
        assert client.post("/api/applications", json=entry, headers=who).status_code == 403
        assert client.patch("/api/applications/APP-001", json={"status": "approved"}, headers=who).status_code == 403
    boss = sign_in(client, "authority")
    assert len(client.get("/api/applications", headers=boss).json()) == 6
    assert client.post("/api/applications", json=entry, headers=boss).status_code == 200


def test_public_and_analyst_cannot_run_planning_tools(client):
    for name in ("resident", "analyst"):
        who = sign_in(client, name)
        for url, body in (("/api/recommend", {}), ("/api/simulate", DEMO), ("/api/choices", DEMO)):
            assert client.post(url, json=body, headers=who).status_code == 403


def test_approval_needs_verified_land_and_marks_the_site_sold(client):
    boss, company = sign_in(client, "authority"), sign_in(client, "democo-a")
    site = "tg-chandanvelly"
    design = {**DEMO, "region_id": "tg-rangareddy", "site_id": site, "it_mw": 10}

    def offered():
        return {s["site_id"] for s in client.post("/api/recommend", json={}, headers=company).json()}

    assert site in offered()
    first = client.post("/api/applications", json={"company": "First Co", "site_id": site, "proposal": design},
                        headers=boss).json()
    second = client.post("/api/applications", json={"company": "Second Co", "site_id": site, "proposal": design,
                                                    "land_verified": True}, headers=boss).json()
    url = f"/api/applications/{first['id']}"
    assert client.patch(url, json={"status": "approved"}, headers=boss).status_code == 422  # land not verified
    assert site in offered()
    done = client.patch(url, json={"status": "approved", "land_verified": True}, headers=boss)
    assert done.status_code == 200 and site not in offered()
    marker = next(f for f in client.get("/api/layers/sites").json()["features"] if f["properties"]["id"] == site)
    assert marker["properties"]["sold"] is True
    again = client.patch(f"/api/applications/{second['id']}", json={"status": "approved"}, headers=boss)
    assert again.status_code == 409 and "already sold" in again.json()["detail"]
    assert client.post("/api/applications", json={"company": "Third Co", "site_id": site, "proposal": design},
                       headers=boss).status_code == 409
    # withdrawing the approval puts the site back
    assert client.patch(url, json={"status": "rejected"}, headers=boss).status_code == 200 and site in offered()


def test_water_choices_name_the_most_sustainable_one(client):
    demo = {**DEMO, "region_id": "tg-rangareddy", "site_id": "demo-site-a", "it_mw": 50, "cooling": "custom",
            "pue_annual": 1.4, "pue_peak": 1.4, "wue": 0.8}
    rows = client.post("/api/choices", json=demo, headers=sign_in(client, "democo-a")).json()
    assert rows[0]["key"] == "current" and rows[0]["verdict"] == "reject"
    best = [r for r in rows if r["recommended"]]
    assert len(best) == 1 and best[0]["verdict"] in ("approve", "conditional")
    treated = next(r for r in rows if r["key"] == "water-treated")
    assert treated["freshwater_mld"] == 0 and treated["note"]


def test_unreviewed_requests_stay_private(client):
    boss = sign_in(client, "authority")
    client.post("/api/applications", json={"company": "Quiet Co", "proposal": DEMO}, headers=boss)
    names = [p["name"] for p in client.get("/api/public/tg-medchal").json()["projects"]]
    assert "Quiet Co" not in names

    def count(name):
        rows = client.get("/api/analyst/summary", headers=sign_in(client, name)).json()["regions"]
        return next(r for r in rows if r["region_id"] == "tg-medchal")["applications"]

    assert count("authority") == count("analyst") + 1


def test_sign_up_rules(client):
    new = {"role": "company", "username": "newco", "password": "a-long-test-value", "name": "Test Person",
           "organisation": "New Co"}
    reply = client.post("/api/auth/signup", json=new)
    assert reply.status_code == 200 and "password" not in reply.text
    me = {"authorization": f"Bearer {reply.json()['token']}"}
    assert client.get("/api/applications", headers=me).status_code == 403
    assert client.post("/api/auth/signup", json=new).status_code == 409
    taken = {**new, "username": "copycat", "organisation": "demo company a"}
    assert client.post("/api/auth/signup", json=taken).status_code == 409
    for role in ("authority", "analyst"):
        assert client.post("/api/auth/signup", json={**new, "username": "x" + role, "role": role}).status_code == 422
    assert client.post("/api/auth/signup", json={**new, "username": "short", "password": "abc"}).status_code == 422
    stored = store.get_user("newco")[1]
    assert "a-long-test-value" not in stored and "$" in stored


def test_wrong_password_is_refused_and_then_slowed(client):
    for _ in range(auth.MAX_FAILURES):
        assert client.post("/api/auth/signin", json={"username": "authority", "password": "nope"}).status_code == 401
    assert client.post("/api/auth/signin", json={"username": "authority", "password": "nope"}).status_code == 429


def test_demo_accounts_can_be_switched_off(client, monkeypatch):
    assert len(client.get("/api/auth/demo-accounts").json()) == 4
    monkeypatch.setenv("ZEROVA_DEMO", "off")
    assert client.get("/api/auth/demo-accounts").json() == []
