# Zerova

**Data Centre Site Intelligence Platform for Resource-Aware Location Planning**
DATANYX '26 · Muffakham Jah College of Engineering & Technology · UrbanTech · Problem Statement 1701 · Telangana pilot

A company enters what its data centre needs (land, electricity, water). Zerova verifies sites against land,
water and power data and recommends the most sustainable ones. The government authority sees the building's
impact on a 3D map, gets an impact score and verdict, and receives AI-assisted fixes when a site fails. The public
and sustainability analysts see what is coming to their district.

## Run it

**Frontend** (works on its own with mock data):

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

**Backend** (FastAPI):

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000   # API docs: http://localhost:8000/docs
pytest                                       # demo acceptance numbers
```

**Use the real API instead of mocks:** create `frontend/.env.local` containing `VITE_USE_MOCK=false`,
run the backend, then restart `npm run dev`.

**After changing the backend**, regenerate the mocks so the frontend stays in sync:

```bash
cd backend
python scripts/export_mocks.py
```

## Who owns what

| Folder / file | Owner |
|---|---|
| `backend/`, `data/demo`, `data/frozen`, `data/scripts`, `frontend/src/types.ts`, `frontend/src/api/`, `frontend/src/mocks/` | Bharathvaj |
| `frontend/src/pages/MapExplore.tsx`, `AuthoritySim.tsx`, `frontend/src/components/map3d/` | Keerthana |
| `frontend/src/components/ui/`, `src/styles/`, `src/layouts/`, pages `Landing`, `CompanyWizard`, `Recommendations`, `PublicDash`, `AnalystDash` | Poojasri |
| pages `Applications`, `Compare`, `LandRoute`, `Methodology`, `Glossary`, `Report`, `src/i18n/te.json`, `data/templates/*.csv` | Lingesh |

Each page file starts with a comment saying what to build. The full task list is in the work split PDF.

## Rules

1. **Only edit your own files.** Need a change in `types.ts`, `api/client.ts` or `backend/app/constants.py`? Ask Bharathvaj.
2. **Pages never calculate numbers.** Always show what the API returns, through `src/api/client.ts`.
3. **Every number carries an evidence badge:** reported, estimated, assumed, simulated or unknown. Unknown stays unknown, never zero.
4. **Pull the latest code before you start, and often.** Small commits with clear messages.

## Demo numbers (the tests check these)

50 MW IT, utilisation 0.8, PUE 1.4, WUE 0.8, 25 acres, simulated Hyderabad South region:
490,560 MWh/yr · 70 MW peak · 331,128 t CO₂/yr · 0.768 MLD site water · freshwater 113.4% of limit →
**score 10, Reject**. With 100% treated wastewater: freshwater 75%, treated water 86.8%, grid 95% →
**score 38, Approve with conditions**.

All regions, sites and limits in `data/demo/` are **simulated demo data**. Real, source-tagged data goes in
`data/frozen/` and automatically replaces the demo files with the same name.

## Stack

React + Vite + TypeScript + Tailwind · MapLibre GL + deck.gl (3D) · Recharts · Framer Motion ·
FastAPI + Pydantic · NumPy / pandas
