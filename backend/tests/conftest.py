"""Most engine tests are not about access, so their requests sign in as the role that endpoint is for:
a company to send a proposal, the authority for everything else. Access rules have their own tests,
which pass `headers` explicitly or use `anonymous=True`."""
import pytest
from fastapi.testclient import TestClient

_request = TestClient.request


def _signed_in_request(self, method, url, *args, **kwargs):
    from app import auth, store
    if not getattr(self, "anonymous", False) and not (kwargs.get("headers") or {}).get("authorization"):
        auth.seed()
        username = "democo-a" if (method.upper() == "POST" and str(url).endswith("/api/applications")) else "authority"
        token = auth.issue_token(store.get_user(username)[0])
        kwargs["headers"] = {**(kwargs.get("headers") or {}), "authorization": f"Bearer {token}"}
    return _request(self, method, url, *args, **kwargs)


@pytest.fixture(autouse=True)
def _auto_sign_in(monkeypatch):
    monkeypatch.setattr(TestClient, "request", _signed_in_request)
