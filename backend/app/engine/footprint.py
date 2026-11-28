"""Facility footprint: energy, peak power, carbon, water and land (Master Plan section 05)."""
from ..constants import ACRES_TO_HA, FACTORS, HOURS_PER_YEAR
from ..schemas import Footprint, Proposal


def m3_to_mld(m3_per_year: float) -> float:
    return m3_per_year / 365 / 1000


def footprint(p: Proposal) -> Footprint:
    it_mwh = p.it_mw * p.utilization * HOURS_PER_YEAR
    facility_mwh = it_mwh * p.pue_annual
    peak_mw = p.it_mw * p.pue_peak  # design peak, not average utilisation
    carbon_t = facility_mwh * FACTORS["grid_co2_t_per_mwh"]["value"]
    # WUE is L/kWh of IT energy, which equals m3/MWh
    site_water_m3 = it_mwh * p.wue
    site_water_mld = m3_to_mld(site_water_m3)
    generation_water_m3 = facility_mwh * FACTORS["generation_water_m3_per_mwh"]["value"]
    return Footprint(
        it_mwh=it_mwh,
        facility_mwh=facility_mwh,
        peak_mw=peak_mw,
        carbon_t=carbon_t,
        site_water_m3=site_water_m3,
        site_water_mld=site_water_mld,
        freshwater_mld=site_water_mld * (1 - p.reclaimed_share),
        reclaimed_mld=site_water_mld * p.reclaimed_share,
        generation_water_m3=generation_water_m3,
        generation_water_mld=m3_to_mld(generation_water_m3),
        campus_ha=p.campus_acres * ACRES_TO_HA,
        generation_land_ha_year=facility_mwh * FACTORS["generation_land_ha_year_per_mwh"]["value"],
    )
