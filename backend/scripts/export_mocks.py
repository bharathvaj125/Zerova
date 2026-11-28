"""Regenerate frontend/src/mocks/*.json from the real API so mocks always match the contract.

Run from backend/:  python scripts/export_mocks.py
"""
import json
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
# Throwaway database so exporting mocks never adds rows to the real one; template advice only.
os.environ["ZEROVA_DB"] = os.path.join(tempfile.mkdtemp(), "mocks.db")
os.environ["ZEROVA_AI"] = "off"
from fastapi.testclient import TestClient  # noqa: E402

from app import auth, store  # noqa: E402
from app.main import app  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "frontend" / "src" / "mocks"
OUT.mkdir(parents=True, exist_ok=True)
c = TestClient(app)


def bearer(username: str) -> dict:
    return {"authorization": f"Bearer {auth.issue_token(store.get_user(username)[0])}"}


c.headers.update(bearer("authority"))  # planning and review endpoints need a signed-in role

DEMO = {"region_id": "tg-rangareddy", "site_id": "demo-site-a", "dc_type": "ai", "it_mw": 50, "utilization": 0.8,
        "cooling": "custom", "pue_annual": 1.4, "pue_peak": 1.4, "wue": 0.8, "reclaimed_share": 0,
        "campus_acres": 25, "start_year": 2027, "phases": 1}
REQ = {"min_acres": 25, "max_price_cr": 40, "it_mw": 50, "dc_type": "ai", "cooling": "hybrid"}

calls = {
    "presets": c.get("/api/presets"),
    "regions": c.get("/api/regions"),
    "facilities": c.get("/api/facilities"),
    "sites": c.get("/api/sites"),
    "footprint": c.post("/api/footprint", json=DEMO),
    "recommend": c.post("/api/recommend", json=REQ),
    "verify": c.get("/api/sites/demo-site-a/verify"),
    "simulate": c.post("/api/simulate", json=DEMO),
    "optimise": c.post("/api/optimise", json=DEMO),
    "suggest": c.post("/api/suggest", json=DEMO),
    "projection": c.post("/api/projection", json={"proposal": DEMO, "growth": "base"}),
    "sensitivity": c.post("/api/sensitivity", json=DEMO),
    "applications": c.get("/api/applications"),
    "public": c.get("/api/public/tg-rangareddy"),
    "analyst": c.get("/api/analyst/summary"),
    "feedback": c.post("/api/feedback", json={"message": "demo"}),
}
for layer in ("districts", "telangana", "sites", "datacentres", "substations", "power_plants", "power_lines",
              "reservoirs", "stp", "industrial_areas", "groundwater"):
    calls[f"layer_{layer}"] = c.get(f"/api/layers/{layer}")
calls["application"] = c.post("/api/applications", json={"company": "Demo Company C", "land_verified": True,
                                                         "proposal": {**DEMO, "site_id": None}})

for name, r in calls.items():
    r.raise_for_status()
    data = r.json()
    text = json.dumps(data, separators=(",", ":")) if name.startswith("layer_") else json.dumps(data, indent=2)
    (OUT / f"{name}.json").write_text(text, encoding="utf-8")
print(f"wrote {len(calls)} mocks to {OUT}")
