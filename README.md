# Zerova

**Data centre site screening for resource-aware location planning**
DATANYX '26 · Muffakham Jah College of Engineering & Technology · UrbanTech · Problem Statement 1701 · Telangana pilot

A data centre investor or planner enters what a facility needs (land and electricity, plus water and cooling
choices). Zerova screens listed sites for land, water, power and nearby environmental features, ranks them, and
says plainly when the chosen district cannot meet the requirements. The government authority records requests
received offline, tests their impact in 3D and decides. The public and sustainability analysts see what is
happening in each of Telangana's 33 districts.

Zerova is an **early screening tool**. It is not an environmental impact assessment, a utility allocation, a land
record or a government approval.

## Live demo

- **App:** https://zerova-orcin.vercel.app
- **API:** https://zerova-api.onrender.com/api/health · API documentation: https://zerova-api.onrender.com/docs

**To sign in, pick one of the demo accounts on the sign-in page** (one click, nothing to type).

The API is on Render's free plan: it sleeps when idle, so **open the app a few minutes before a demo**. A restart
or redeploy resets the saved requests to the sample set.

## Who sees what

| Account | What it can do |
|---|---|
| **Data centre investor / planner** | Enter requirements, get ranked sites (filter by government, private or unknown land), compare them, preview impact in 3D, try design changes, read the land route |
| **Government authority** | Record offline requests, review impact, approve, approve with conditions or reject (approval needs the land marked as verified). An approved site is marked sold and is no longer suggested |
| **Public** | District view in English or Telugu (some newer text is English only), 3D map, glossary and feedback |
| **Sustainability analyst** | Compare all 33 districts, download data, read the method |

Investor and public accounts can be created by signing up. Authority and analyst accounts are demo accounts only.
The internal role name for the investor / planner is `company`.

## How it works

1. **Footprint:** power, water, carbon and land are calculated from the project inputs and set factors.
2. **Capacity check:** the demand is added to the district's use and compared with its limit (warning from 80%, breach from 100%).
3. **Score:** 0 to 100, set by the most pressured known resource (grid power, freshwater, treated water, land). If any limit is unknown, the result cannot be a plain approval. Carbon is reported but does not set the score.
4. **Site screening:** zoning, ownership, groundwater, straight-line distance to substations, reservoirs and sewage plants, satellite land cover, and warnings near mapped rivers or canals, forests and protected areas.
5. **Ranking:** 40% resource impact, 20% power access, 20% water access, 20% how much evidence is available. Parts that are unknown are left out and the rest reweighted.
6. **Design options:** an exhaustive search over cooling, treated-water share, capacity, phasing and, for some suggestions, other districts.
7. **Scenarios:** 2026 to 2055 at assumed demand growth of 2%, 5% or 8% a year, with a seeded Monte Carlo (5,000 samples, ±10%) for sensitivity. It is not a forecast.

**No machine learning model is trained.** The results come from inspectable rules, formulas, geospatial
calculations and simulation. We have no labelled outcomes to train or validate a model, and we make no accuracy
claim. A language model can optionally put suggestions into words; it does not calculate scores or choose sites.
Without an API key the app shows template text. The live demo currently runs without it.

## Data, and how far to trust it

Every figure is labelled **reported, estimated, assumed, simulated or unknown**. Unknown is never replaced with
zero. "Reported" means published or mapped by a source, not verified by us.

- **Full guide:** [data/DATA_GUIDE.md](data/DATA_GUIDE.md): which files are used, what for, and how they are categorised.
- **Sources and licences:** [data/README.md](data/README.md).
- **CSV downloads by category:** [frontend/public/data/](frontend/public/data/), also under Methodology → Data sources in the app.

Main sources: CGWB groundwater assessment 2024, WRI Aqueduct 4.0, WorldPop R2025A, OpenStreetMap,
geoBoundaries, ESA WorldCover 2021, TGIIC vacant plots, two public data centre inventories and the CEA grid
emission factor.

### Limitations

- **Capacity limits are not official.** Four pilot districts use **simulated** limits. The other 29 use **our estimates** from stated assumptions, and their land limit is unknown.
- **Demo Sites A to D are made up.** Six other site leads were typed by hand: their coordinates are unverified and at least one point falls in mapped water. Seven are single OpenStreetMap points without boundaries.
- **Ownership is not checked** against land records.
- A nearby substation, reservoir, sewage plant or river **does not mean power or water is available**.
- OpenStreetMap can miss or misplace features. **No warning does not mean a site is clear.** Warning distances are our screening choices, not legal buffers.
- **The 3D campus is a size illustration, not a plot layout.** It is drawn solid only where the background map shows no building, road or water; otherwise only an outline is shown.
- The announced-benefits sheet has **no jobs or investment figures** filled in; do not read it as evidence of benefits.
- Results have not been validated against utility data or real decisions. The tests check the calculations, not real-world accuracy.

## Run it locally

You need **Python 3.12 or newer** and **Node.js** (tested with Node 24). Run the backend and the frontend in two
terminals. The commands are for Windows PowerShell.

**1. Backend** (http://localhost:8000, API docs at `/docs`)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

On macOS or Linux, activate with `source .venv/bin/activate`.

**2. Frontend** (http://localhost:5173)

First create the file `frontend/.env.local` containing this one line. Without it the app uses mock data, and
sign-in and several pages still need the backend.

```
VITE_USE_MOCK=false
```

Then:

```powershell
cd frontend
npm install
npm run dev
```

Maps and fonts load from the internet (OpenFreeMap and Google Fonts).

**Tests** (from `backend/`, with the virtual environment active)

```powershell
pytest
```

**Optional settings** (backend environment variables)

| Variable | Effect |
|---|---|
| `ANTHROPIC_API_KEY` | Turns on AI-written advice |
| `ZEROVA_AI=off` | Forces template text |
| `ZEROVA_DEMO=off` | Turns the demo accounts off |
| `ZEROVA_SECRET` | Secret used to sign sign-in tokens; set it for a real deployment |
| `ZEROVA_CORS_ORIGINS` | Allowed website addresses (default `*`) |
| `ZEROVA_DB` | Location of the SQLite database |

The demo accounts are public by design. Turn them off and set a secret before any real use.

## Rebuilding the data (not needed to run the app)

The processed data is already in `data/frozen/`. The scripts in `data/scripts/` rebuild it. They download large
files into `data/raw/` (not included), and some need extra packages: `pdfplumber`, `pyogrio`, `rasterio`.
See [data/README.md](data/README.md) for the order. After changing data, run `build_frozen.py`,
`build_district_facts.py`, then `export_csv.py`. After changing API responses, run
`backend/scripts/export_mocks.py` from `backend/`.

## Deploy

- **Backend (Render):** New → Blueprint → this repository (uses `render.yaml`). It redeploys when files under `backend/` change; after a data-only change, use Manual Deploy.
- **Frontend (Vercel):** import the repository with root directory `frontend`, and set `VITE_USE_MOCK=false` and `VITE_API_BASE=https://<your-render-app>.onrender.com/api`.

## Project layout

| Folder | Contents |
|---|---|
| `backend/app/` | API, accounts, and the calculation engine in `engine/`; factors and thresholds in `constants.py` |
| `backend/tests/` | Access rules and calculation tests |
| `frontend/src/` | Pages, components and 3D maps |
| `data/` | Processed data, hand-filled sheets, demo data, build scripts and data guides |

**A worked example the tests check:** on the simulated pilot region, a 50 MW IT facility (utilisation 0.8,
PUE 1.4, WUE 0.8, 25 acres) uses 490,560 MWh a year, 70 MW at peak and 0.768 MLD of water. Using freshwater it
scores 10 and is rejected (113.4% of the freshwater limit). With 100% treated wastewater it scores 38 and is
approved with conditions.

## Tech stack

React, TypeScript, Vite, Tailwind CSS, MapLibre GL, deck.gl, Framer Motion, Recharts · FastAPI, Pydantic,
NumPy, Shapely, SQLite.

## Licences and attribution

- © OpenStreetMap contributors (ODbL 1.0); boundaries from geoBoundaries (ODbL 1.0).
- WRI Aqueduct 4.0, WorldPop and ESA WorldCover (© ESA WorldCover project 2021): CC BY 4.0.
- The main data centre inventory (`pdez90/india-datacentre-ej`) is **CC BY-NC 4.0: non-commercial use only**.
- India AI Data Center Tracker: MIT. Government figures (CGWB, CEA, TGIIC) are credited to their publishers.

## Team

Bharathvaj, Keerthana, Poojasri and Lingesh.
