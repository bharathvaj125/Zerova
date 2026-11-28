"""Regenerate frontend/src/mocks/*.json from the real API so mocks always match the contract.

Run from backend/:  python scripts/export_mocks.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "frontend" / "src" / "mocks"
OUT.mkdir(parents=True, exist_ok=True)
c = TestClient(app)

DEMO = {"region_id": "hyd-south", "site_id": "demo-site-a", "dc_type": "ai", "it_mw": 50, "utilization": 0.8,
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
    "projection": c.post("/api/projection", json={"proposal": DEMO, "growth": "base"}),
    "sensitivity": c.post("/api/sensitivity", json=DEMO),
    "applications": c.get("/api/applications"),
    "public": c.get("/api/public/hyd-south"),
    "analyst": c.get("/api/analyst/summary"),
    "feedback": c.post("/api/feedback", json={"message": "demo"}),
}
for layer in ("districts", "sites", "datacentres", "substations", "reservoirs", "stp"):
    calls[f"layer_{layer}"] = c.get(f"/api/layers/{layer}")
calls["application"] = c.post("/api/applications", json={"company": "Demo Company C", "site_id": "demo-site-a",
                                                         "proposal": DEMO})

for name, r in calls.items():
    r.raise_for_status()
    (OUT / f"{name}.json").write_text(json.dumps(r.json(), indent=2), encoding="utf-8")
print(f"wrote {len(calls)} mocks to {OUT}")
