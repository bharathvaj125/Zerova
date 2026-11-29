# Zerova data

See **[DATA_GUIDE.md](DATA_GUIDE.md)** for which CSV files are used, what for, and how the data is categorised.

The API reads `data/frozen/<file>` and falls back to `data/demo/<file>` (simulated) when a frozen file is missing.
Every value carries an evidence type: **reported** (from a published source), **estimated** (computed from
reported data, e.g. straight-line distances), **assumed** (editable preset), **simulated** (demo-only), or
**unknown**. Unknown is never replaced with zero.

## Refresh the data

Run from the repo root with the backend virtual environment:

```bash
backend/.venv/Scripts/python data/scripts/fetch_boundaries.py   # districts
backend/.venv/Scripts/python data/scripts/fetch_osm.py          # infrastructure layers
backend/.venv/Scripts/python data/scripts/fetch_environment.py  # rivers, canals, forests, protected areas
backend/.venv/Scripts/python data/scripts/parse_cgwb.py         # district groundwater (CGWB 2024 PDF)
backend/.venv/Scripts/python data/scripts/fetch_population_facilities.py   # WorldPop + data centre inventories
backend/.venv/Scripts/python data/scripts/parse_aqueduct.py     # WRI Aqueduct water stress (262 MB download)
backend/.venv/Scripts/python data/scripts/build_frozen.py       # regions, sites, facilities
backend/.venv/Scripts/python data/scripts/fetch_landcover.py    # satellite land cover per site (needs sites.json)
backend/.venv/Scripts/python data/scripts/build_district_facts.py  # district counts for maps and dashboards
backend/.venv/Scripts/python data/scripts/export_csv.py         # category CSVs offered for download
cd backend && .venv/Scripts/python scripts/export_mocks.py      # keep frontend mocks in sync
```

Downloads are cached in `data/raw/` (not committed). Delete a cached file to download it again.

## Files

| File | Source | Licence | Evidence |
|---|---|---|---|
| `frozen/districts.geojson` | geoBoundaries gbOpen IND ADM2 (simplified), 2021 boundaries from lgdirectory.gov.in, clipped to Telangana (33 districts) | ODbL 1.0 | reported |
| `frozen/telangana.geojson` | geoBoundaries gbOpen IND ADM1 | ODbL 1.0 | reported |
| `frozen/substations.geojson`, `power_plants`, `power_lines`, `reservoirs`, `stp`, `industrial_areas`, `osm_datacentres` | OpenStreetMap via Overpass API | ODbL 1.0, "© OpenStreetMap contributors" | reported (coverage varies) |
| `frozen/regions.json` | One region per district. The 4 pilot districts (Rangareddy, Medchal, Sangareddy, Yadadri Bhongiri) carry **simulated** limits from `demo/regions.json`; the other 29 carry Zerova **estimates** for grid, freshwater and treated water (not official); their land limit is unknown | — | simulated / estimated / unknown |
| `frozen/sites.json` | Demo sites A–D placed in pilot districts (simulated) + hand-typed leads from `templates/candidate_sites_manual.csv` (coordinates not verified) + OpenStreetMap industrial estates | — | simulated / reported |
| `frozen/facilities.json` | 43 Telangana data centres: [India data centre research inventory](https://github.com/pdez90/india-datacentre-ej) (38, CC BY-NC 4.0), [India AI Data Center Tracker](https://github.com/PantinaRajesh/india-ai-datacenter-tracker) (MIT, only projects not already listed), OSM data centres not near a listed one, plus `templates/benefits_manual.csv` | per source | reported |
| `templates/groundwater_manual.csv` | Stage of groundwater extraction for all 33 districts, CGWB "Dynamic Ground Water Resources of Telangana State, 2024", Annexure-II ([report](https://cgwb.gov.in/cgwbpnm/publication-detail/1541)) | Government of India | reported |
| `frozen/population.json` | WorldPop R2025A India 2025, 1 km constrained UN-adjusted counts, summed per district ([file](https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/IND/v1/1km_ua/constrained/ind_pop_2025_CN_1km_R2025A_UA_v1.tif)) | CC BY 4.0 | estimated |
| `frozen/water_stress.json` | WRI Aqueduct 4.0 baseline water stress, area-weighted per district ([data](https://www.wri.org/data/aqueduct-global-maps-40-data)) | CC BY 4.0 | reported (risk indicator, not allocable volume) |
| `frozen/land_cover.json` | ESA WorldCover 2021 (10 m), share of each class within 500 m of each real site ([source](https://esa-worldcover.org/en/data-access)). Raises "to confirm" flags only: it is not legal zoning, ownership or permission | CC BY 4.0, (c) ESA WorldCover project 2021 | estimated |

## Sheets filled by hand (`templates/`)

| Sheet | What to enter | Where from |
|---|---|---|
| `candidate_sites_manual.csv` | Land leads: location, acres, price, government or private, zoning, listing, source link, date checked | Invest Telangana, TGIIC, India Industrial Land Bank |
| `benefits_manual.csv` | Announced data centre projects: operator, district, MW, investment, jobs promised, date, source link | Government and operator announcements |
| `groundwater_manual.csv` | Written by `parse_cgwb.py`: stage of extraction (%) and water available for future use per district | CGWB Dynamic Ground Water Resources of Telangana State, 2024 |
| `tgiic_vacant_plots.csv` | Vacant industrial plots per district (21 listed) | TGIIC district-wise vacant plots table |

Leave a cell blank when the number is not published. After filling a sheet, re-run `build_frozen.py`.

## What public data cannot tell us

Spare grid connection capacity (MW), legally allocable industrial water (MLD), plot ownership and zoning
confirmation, actual facility water and energy use, and local benefit figures. The app labels these
"to confirm" or "unknown". Pilot-area limits are simulated so the demo can show the full decision flow.

**Ledger:** approved and conditionally approved applications are added to their region's baseline before the next proposal is tested. Listed real data centres are summarised per district (de-duplicated by campus) but not added to the simulated pilot baselines, because most publish no MW. Approvals live in the API database; on Render's free plan a restart or redeploy resets them to the six demo applications.

**Site leads:** from the OpenStreetMap industrial layer, only names that denote an industrial estate or park become site leads. OSM also tags occupied businesses (depots, farms, dairies, godowns) as industrial; those stay on the map layer but are not offered as land.
