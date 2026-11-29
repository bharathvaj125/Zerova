"""Frozen factors and thresholds. Every number the app uses comes from here.

Do not change a value without telling the whole team: the UI, tests and demo depend on them.
Each factor carries its evidence type so the UI can show a badge.
"""

HOURS_PER_YEAR = 8760
ACRES_TO_HA = 0.404686
LITRES_PER_PERSON_PER_DAY = 135  # illustrative public equivalent only

# Pressure thresholds (fraction of limit)
WARNING_AT = 0.80
BREACH_AT = 1.00

FACTORS = {
    "grid_co2_t_per_mwh": {"value": 0.675, "unit": "t CO2/MWh", "evidence": "reported",
                           "source": "CEA CO2 Baseline Database for the Indian Power Sector, User Guide v22.0 (Aug 2026): FY2025-26 weighted average",
                           "source_url": "https://cea.nic.in/api/cdm-report-version/view-pdf/en/82"},
    "generation_water_m3_per_mwh": {"value": 2.4, "unit": "m3/MWh", "evidence": "assumed",
                                    "source": "NREL operational water intensity range (US context)"},
    "generation_land_ha_year_per_mwh": {"value": 0.00153, "unit": "ha-year/MWh", "evidence": "assumed",
                                        "source": "UNU-INWEH global proxy"},
}

# Editable presets (evidence: assumed). Replace with sourced values when found.
COOLING_PRESETS = {
    "air":         {"label": "Air (dry)",            "pue_annual": 1.50, "pue_peak": 1.60, "wue": 0.2},
    "evaporative": {"label": "Evaporative",          "pue_annual": 1.30, "pue_peak": 1.40, "wue": 1.8},
    "hybrid":      {"label": "Hybrid",               "pue_annual": 1.35, "pue_peak": 1.45, "wue": 0.8},
    "liquid":      {"label": "Liquid (closed loop)", "pue_annual": 1.15, "pue_peak": 1.25, "wue": 0.1},
}

DC_TYPE_PRESETS = {
    "ai":         {"label": "AI / GPU",           "utilization": 0.80, "default_cooling": "liquid"},
    "cloud":      {"label": "Cloud / hyperscale", "utilization": 0.65, "default_cooling": "hybrid"},
    "enterprise": {"label": "Enterprise",         "utilization": 0.50, "default_cooling": "air"},
    "edge":       {"label": "Edge",               "utilization": 0.40, "default_cooling": "air"},
}

# Impact score: piecewise-linear points (pressure -> score). Overall = lowest resource score.
SCORE_POINTS = [(0.5, 100.0), (0.8, 60.0), (1.0, 30.0), (1.2, 0.0)]

# CGWB groundwater stage-of-extraction categories (upper bound %, label)
GROUNDWATER_CATEGORIES = [(70, "safe"), (90, "semi_critical"), (100, "critical"), (float("inf"), "over_exploited")]

# Power connection screening: "likely" if a substation of at least this voltage is within this distance
CONNECTION_MAX_KM = 10
CONNECTION_MIN_KV = 132

# Nature warnings: flag a real site when a mapped feature is this close (km). Our screening choices, not legal buffers.
NATURE_WARNING_KM = {"waterway": 0.5, "forest": 1.0, "protected": 5.0}
NATURE_SEARCH_KM = 25  # nothing further than this is reported

# Site fit used to rank sites (weights and distance curves are assumed, shown to the company as a breakdown)
SITE_FIT_WEIGHTS = {"environment": 0.4, "power_access": 0.2, "water_access": 0.2, "evidence_known": 0.2}
POWER_DISTANCE_POINTS = [(2, 100), (10, 60), (25, 0)]   # km to the nearest substation -> score
WATER_DISTANCE_POINTS = [(2, 100), (10, 60), (30, 0)]   # km to the nearest reservoir or sewage plant -> score
GROUNDWATER_FIT = {"safe": 100, "semi_critical": 70, "critical": 35, "over_exploited": 0}

# Optimiser levers and change costs
OPT_RECLAIMED_SHARES = [0.0, 0.25, 0.5, 0.75, 1.0]
OPT_CAPACITY_FACTORS = [1.0, 0.8, 0.6]
OPT_PHASES = [1, 2]
OPT_CHANGE_COST = {"cooling": 1, "reclaimed": 1, "phases": 1, "capacity": 2, "site": 3}

# Projection growth of regional baseline demand per year (assumed scenarios)
GROWTH_RATES = {"low": 0.02, "base": 0.05, "high": 0.08}
HORIZON = (2026, 2055)

MONTE_CARLO_SAMPLES = 5000
MONTE_CARLO_SEED = 42
