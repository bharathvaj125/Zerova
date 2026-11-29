# Zerova data guide (for the DATANYX jury)

## In one line

Zerova combines public maps, government and research data on Telangana's 33 districts, then applies
**transparent rules** to screen where a data centre can go. It trains **no machine learning model**.

## The CSV files that go into the app

| CSV | Rows | How it was made | Used for |
|---|---|---|---|
| `templates/groundwater_manual.csv` | 33 districts | Extracted by `scripts/parse_cgwb.py` from the CGWB 2024 PDF (the file name says "manual", but a script writes it) | Groundwater category, site screening, freshwater estimate |
| `templates/tgiic_vacant_plots.csv` | 21 districts | Copied from the TGIIC web table on 29 Nov 2026 | Vacant plot area shown beside the limits |
| `templates/candidate_sites_manual.csv` | 6 leads | Typed by hand. Coordinates unverified; links are portal home pages; no area or price | Candidate sites |
| `templates/benefits_manual.csv` | 6 rows | Typed by hand. No jobs or investment figures filled in; one capacity figure; mostly portal home pages | Benefits, where disclosed. Do not present it as evidence of benefits |
| `raw/dc_inventory.csv` | 329 India rows, 38 in Telangana | Downloaded research inventory (CC BY-NC 4.0). Not committed; `scripts/fetch_population_facilities.py` downloads it | Existing and planned data centres |

Everything else comes in as GeoJSON from OpenStreetMap and geoBoundaries, a geodatabase (WRI), rasters
(WorldPop, ESA WorldCover), JSON, or single values typed from published reports.

## Clean CSVs by category

These are **exports of what the app uses**, made by `scripts/export_csv.py`. They are outputs, not the original
datasets. They are in `frontend/public/data/` and downloadable from the app (Methodology, Data sources).

| File | Category | Rows |
|---|---|---|
| `0_dataset_catalogue.csv` | Every dataset: format, source, licence, use, limitation | 22 |
| `1_water_by_district.csv` | Water | 33 |
| `2_power_by_district.csv` | Power | 33 |
| `3_land_by_district.csv` | Land | 33 |
| `4_people_by_district.csv` | People | 33 |
| `5_capacity_limits_by_district.csv` | Capacity limits (4 resources x 33 districts) | 132 |
| `6_candidate_sites.csv` | Candidate sites | 17 |
| `7_data_centres.csv` | Data centres | 43 |
| `8_rules_and_assumptions.csv` | Factors, presets, thresholds, weights, estimate assumptions | 47 |

## How the data is split

**By subject:** boundaries, water, power, land, people, environment, data centres, capacity limits, emissions, demo.

## Environment warnings (OpenStreetMap)

2,432 river and canal segments, 296 forest and woodland areas (patches under 0.05 km² left out), and the mapped
protected areas (`data/scripts/fetch_environment.py`). A non-demo site or clicked point gets a "check this"
warning for a river or canal within **0.5 km**, forest within **1 km**, or a protected area within **5 km**.
These distances are our screening choices, **not legal buffers**. A warning holds a site at "to confirm"; it
never excludes it, changes its score, or counts a river as water supply. **No warning does not mean clear.**

**By how far to trust it** (the badge in the app):

| Label | Meaning | Example |
|---|---|---|
| Reported | Taken from a published or mapped source. Not necessarily verified by us | CGWB groundwater, OpenStreetMap substations |
| Estimated | Calculated by a model or formula | WorldPop population, our district limits, land cover shares |
| Assumed | A setting we chose or borrowed | Cooling presets, thresholds |
| Simulated | Made up for the demonstration | Pilot limits, Demo Sites A to D |
| Unknown | No value. Never replaced with zero | Land limit in 29 districts |

**Groundwater** (CGWB stage of extraction): safe up to 70% (30 districts), semi-critical up to 90% (2),
critical up to 100% (0), over-exploited above 100% (1).

**Water stress** (WRI): extremely high 17 districts, high 7, medium-high 3, low-medium 4, low 2.

**Capacity limits:** pilot (simulated) and the other 29 (estimated). Grid is missing for 2 districts, treated
water for 1, and land for the 29 non-pilot districts.

**Candidate sites (17):** 7 OpenStreetMap estates, 6 hand-typed leads, 4 demo sites.
By zoning: 13 industrial, 3 IT/ITES, 1 agricultural. By ownership: 7 government, 3 private, 7 unknown.
Zoning and ownership of demo sites are made up.

**Data centres (43):** 23 operating, 12 under construction, 8 announced. 38 from the research inventory,
2 from the AI tracker, 3 from OpenStreetMap. Only 7 have a current IT capacity; 13 have a build-out capacity.
These are records, and one campus can have more than one.

## Pipeline

```
sources -> data/scripts (fetch, parse) -> data/frozen + data/templates
        -> build_frozen.py   -> regions.json, sites.json, facilities.json  -> backend engine (API)
        -> build_district_facts.py -> district counts for maps and dashboards
        -> export_csv.py     -> the category CSVs
```

## What the engine does with it

1. Works out a project's power, water, land and carbon from its inputs and the assumed factors.
2. Adds that demand to the district's use and compares it with the limit: warning from 80%, breach from 100%.
3. Scores 0 to 100 using the weakest known resource. Any unknown limit means it cannot be approved.
4. Screens each site's zoning, ownership, groundwater, distance to water and power, and nature warnings, then ranks sites.
5. Projects 2026 to 2055 under three assumed growth rates with a Monte Carlo simulation (5,000 runs).
6. Optionally has a language model write advice in words. It does not calculate the scores. Without an API
   key, template text is used; the live site had no key when this guide was written.

## Questions the jury may ask

- **Is the data real?** The district water and population figures and the mapped infrastructure come from
  public sources. Capacity limits are not official: simulated in 4 districts, estimated by us in the rest.
- **Why no ML?** We found no labelled outcomes to learn from (which sites succeeded or failed), so we use
  rules that can be inspected. Monte Carlo is a simulation, not a trained model.
- **How accurate is it?** It has not been validated against utility data or real decisions. It is a screening
  tool; the code's tests check the calculations, not real-world accuracy.
- **Can it be used commercially?** Not as it stands: the main data centre inventory is non-commercial (CC BY-NC 4.0).
- **What would you add first?** Substation spare capacity from TSTRANSCO, water allocations, and plot
  boundaries from TGIIC.
