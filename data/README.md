# Zerova data

The API reads `data/frozen/<file>` and falls back to `data/demo/<file>` (simulated) when a frozen file is missing.
Every value carries an evidence type: **reported** (from a published source), **estimated** (computed from
reported data, e.g. straight-line distances), **assumed** (editable preset), **simulated** (demo-only), or
**unknown**. Unknown is never replaced with zero.

## Refresh the data

Run from the repo root with the backend virtual environment:

```bash
backend/.venv/Scripts/python data/scripts/fetch_boundaries.py   # districts
backend/.venv/Scripts/python data/scripts/fetch_osm.py          # infrastructure layers
backend/.venv/Scripts/python data/scripts/build_frozen.py       # regions, sites, facilities
cd backend && .venv/Scripts/python scripts/export_mocks.py      # keep frontend mocks in sync
```

Downloads are cached in `data/raw/` (not committed). Delete a cached file to download it again.

## Files

| File | Source | Licence | Evidence |
|---|---|---|---|
| `frozen/districts.geojson` | geoBoundaries gbOpen IND ADM2 (simplified), 2021 boundaries from lgdirectory.gov.in, clipped to Telangana (33 districts) | ODbL 1.0 | reported |
| `frozen/telangana.geojson` | geoBoundaries gbOpen IND ADM1 | ODbL 1.0 | reported |
| `frozen/substations.geojson`, `power_plants`, `power_lines`, `reservoirs`, `stp`, `industrial_areas`, `osm_datacentres` | OpenStreetMap via Overpass API | ODbL 1.0, "© OpenStreetMap contributors" | reported (coverage varies) |
| `frozen/regions.json` | One region per district. The 4 pilot districts (Rangareddy, Medchal, Sangareddy, Yadadri Bhongiri) carry **simulated** grid / water / land limits from `demo/regions.json`; all others are unknown | — | simulated / unknown |
| `frozen/sites.json` | Demo sites A–D placed in pilot districts (simulated) + real leads from `templates/candidate_sites_manual.csv` | — | simulated / reported |
| `frozen/facilities.json` | OSM-mapped data centres + announced projects from `templates/benefits_manual.csv` | ODbL / per source URL | reported |

## Sheets filled by hand (`templates/`)

| Sheet | What to enter | Where from |
|---|---|---|
| `candidate_sites_manual.csv` | Land leads: location, acres, price, government or private, zoning, listing, source link, date checked | Invest Telangana, TGIIC, India Industrial Land Bank |
| `benefits_manual.csv` | Announced data centre projects: operator, district, MW, investment, jobs promised, date, source link | Government and operator announcements |
| `groundwater_manual.csv` | Stage of groundwater extraction (%) per district | CGWB Dynamic Ground Water Resources assessment 2025, Telangana |

Leave a cell blank when the number is not published. After filling a sheet, re-run `build_frozen.py`.

## What public data cannot tell us

Spare grid connection capacity (MW), legally allocable industrial water (MLD), plot ownership and zoning
confirmation, actual facility water and energy use, and local benefit figures. The app labels these
"to confirm" or "unknown". Pilot-area limits are simulated so the demo can show the full decision flow.
