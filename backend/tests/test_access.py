"""Who may see and do what. These try to break the rules, not just use them."""
import pytest
from fastapi.testclient import TestClient

from app import auth, store
from app.main import app

DEMO = {"region_id": "tg-medchal", "site_id": "demo-site-b", "dc_type": "ai", "it_mw": 20, "utilization": 0.8,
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


def test_a_company_sees_only_its_own_requests(client):
    a, c = sign_in(client, "democo-a"), sign_in(client, "democo-c")
    assert [x["id"] for x in client.get("/api/applications", headers=a).json()] == ["APP-001"]
    assert [x["id"] for x in client.get("/api/applications", headers=c).json()] == ["APP-003"]
    assert client.get("/api/applications/APP-003", headers=a).status_code == 404
    assert len(client.get("/api/applications", headers=sign_in(client, "authority")).json()) == 6


def test_only_the_authority_can_decide(client):
    decision = {"status": "approved", "conditions": []}
    for name in ("democo-a", "democo-c", "resident", "analyst"):
        assert client.patch("/api/applications/APP-001", json=decision, headers=sign_in(client, name)).status_code == 403
    assert client.get("/api/applications/APP-001", headers=sign_in(client, "authority")).json()["status"] == "submitted"
    assert client.patch("/api/applications/APP-001", json=decision, headers=sign_in(client, "authority")).status_code == 200


def test_public_and_analyst_cannot_read_requests_or_run_planning_tools(client):
    for name in ("resident", "analyst"):
        who = sign_in(client, name)
        assert client.get("/api/applications", headers=who).status_code == 403
        assert client.post("/api/applications", json={"proposal": DEMO}, headers=who).status_code == 403
        assert client.post("/api/recommend", json={}, headers=who).status_code == 403
        assert client.post("/api/simulate", json=DEMO, headers=who).status_code == 403


def test_the_company_name_comes_from_the_account(client):
    a = sign_in(client, "democo-a")
    sent = client.post("/api/applications", json={"company": "Somebody Else", "site_id": "demo-site-b",
                                                  "proposal": DEMO}, headers=a).json()
    assert sent["company"] == "Demo Company A" and sent["owner"] == "democo-a"
    assert client.post("/api/applications", json={"proposal": DEMO},
                       headers=sign_in(client, "authority")).status_code == 403


def test_unreviewed_requests_stay_private(client):
    client.post("/api/applications", json={"proposal": DEMO}, headers=sign_in(client, "democo-a"))
    names = [p["name"] for p in client.get("/api/public/tg-medchal").json()["projects"]]
    assert "Demo Company A" not in names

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
    assert client.get("/api/applications", headers=me).json() == []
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
    assert len(client.get("/api/auth/demo-accounts").json()) == 5
    monkeypatch.setenv("ZEROVA_DEMO", "off")
    assert client.get("/api/auth/demo-accounts").json() == []
