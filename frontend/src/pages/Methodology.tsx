// Owner: Lingesh — methodology and sources (work split page 8, task 7).
import { Card, EvidenceBadge, StatusBadge, VerdictBadge } from "../components/ui";
import type { Evidence } from "../types";

interface SourceRow {
  name: string;
  url: string;
  domain: string;
  date: string;
  licence: string;
  evidence: Evidence;
  usage: string;
}

const SOURCES: SourceRow[] = [
  {
    name: "CEA CO₂ Baseline Database, User Guide v22.0",
    url: "https://cea.nic.in/api/cdm-report-version/view-pdf/en/82",
    domain: "cea.nic.in",
    date: "Aug 2026 (FY 2025–26)",
    licence: "Government of India",
    evidence: "reported",
    usage: "Grid carbon factor (0.675 t CO₂/MWh weighted average)",
  },
  {
    name: "CGWB Dynamic Ground Water Resources of Telangana State",
    url: "https://cgwb.gov.in/cgwbpnm/publication-detail/1541",
    domain: "cgwb.gov.in",
    date: "2024 assessment",
    licence: "Government of India",
    evidence: "reported",
    usage: "District stage of groundwater extraction (Annexure-II) for all 33 districts",
  },
  {
    name: "geoBoundaries gbOpen IND ADM1 / ADM2",
    url: "https://www.geoboundaries.org/",
    domain: "geoboundaries.org",
    date: "2021 boundaries",
    licence: "ODbL 1.0",
    evidence: "reported",
    usage: "Telangana state and district polygons",
  },
  {
    name: "OpenStreetMap (© OpenStreetMap contributors)",
    url: "https://www.openstreetmap.org/copyright",
    domain: "openstreetmap.org",
    date: "Retrieved 2026-11-28",
    licence: "ODbL 1.0",
    evidence: "reported",
    usage: "Substations, power plants and lines, reservoirs, sewage treatment plants, data centres, named industrial estates. Site distances are straight-line estimates; coverage varies",
  },
  {
    name: "India data centre research inventory (pdez90/india-datacentre-ej)",
    url: "https://github.com/pdez90/india-datacentre-ej",
    domain: "github.com",
    date: "Retrieved 2026-11-28",
    licence: "CC BY-NC 4.0",
    evidence: "reported",
    usage: "Telangana data centres: operator, status, location, published MW",
  },
  {
    name: "India AI Data Center Tracker (Pantina Rajesh)",
    url: "https://github.com/PantinaRajesh/india-ai-datacenter-tracker",
    domain: "github.com",
    date: "Retrieved 2026-11-28",
    licence: "MIT",
    evidence: "reported",
    usage: "Announced AI data centre projects not already in the inventory",
  },
  {
    name: "WorldPop R2025A population counts (1 km)",
    url: "https://hub.worldpop.org/geodata/summary?id=77684",
    domain: "worldpop.org",
    date: "2025",
    licence: "CC BY 4.0",
    evidence: "estimated",
    usage: "Modelled district population",
  },
  {
    name: "WRI Aqueduct 4.0",
    url: "https://www.wri.org/data/aqueduct-global-maps-40-data",
    domain: "wri.org",
    date: "Released 2023",
    licence: "CC BY 4.0",
    evidence: "reported",
    usage: "District baseline water stress (area-weighted). A risk indicator, not an allocable water volume",
  },
  {
    name: "ESA WorldCover v200 (© ESA WorldCover project 2021)",
    url: "https://esa-worldcover.org/en/data-access",
    domain: "esa-worldcover.org",
    date: "2021",
    licence: "CC BY 4.0",
    evidence: "estimated",
    usage: "Land cover within 500 m of a site. Raises to-confirm flags only; not legal zoning or ownership",
  },
  {
    name: "Team land-lead sheet (TGIIC / Invest Telangana)",
    url: "https://tgiic.telangana.gov.in/",
    domain: "tgiic.telangana.gov.in",
    date: "Checked 2026-11-28",
    licence: "Public portals",
    evidence: "reported",
    usage: "Six land leads entered by hand. Links are portal home pages; area and price are not published; confirm each lead with the authority",
  },
  {
    name: "NREL / UNU-INWEH generation intensity proxies",
    url: "https://data.openei.org/submissions/390",
    domain: "data.openei.org",
    date: "Research values",
    licence: "Public research",
    evidence: "assumed",
    usage: "Generation water (2.4 m³/MWh, US context) and land (0.00153 ha-yr/MWh, global proxy)",
  },
  {
    name: "Service-area resource limits (demo pilot)",
    url: "https://ipass.telangana.gov.in/",
    domain: "Simulated / utility confirmation pending",
    date: "2026-11",
    licence: "Simulated pilot",
    evidence: "simulated",
    usage: "Grid, freshwater, treated-water and land limits for the 4 pilot districts. Not real utility figures",
  },
];

export default function Methodology() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-ink">Methodology &amp; data sources</h1>
        <p className="text-sm text-muted">
          Calculations run in one deterministic backend engine; factors and thresholds are set in <code className="rounded bg-gray-100 px-1">constants.py</code>.
          No UI component invents or overrides numbers.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="1. Footprint formulas (operational + upstream)">
          <div className="space-y-2.5 text-xs leading-relaxed">
            <div className="rounded-lg bg-gray-50 p-2.5">
              <div className="flex items-center justify-between font-semibold text-ink">
                <span>IT Energy (MWh/yr)</span>
                <EvidenceBadge evidence="estimated" />
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-muted">IT_MW × utilization × 8,760 h/yr</p>
            </div>
            <div className="rounded-lg bg-gray-50 p-2.5">
              <div className="flex items-center justify-between font-semibold text-ink">
                <span>Facility Energy &amp; Peak Power</span>
                <EvidenceBadge evidence="assumed" />
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-muted">
                Facility_MWh = IT_MWh × annual_PUE · Peak_MW = IT_MW × peak_PUE
              </p>
            </div>
            <div className="rounded-lg bg-gray-50 p-2.5">
              <div className="flex items-center justify-between font-semibold text-ink">
                <span>Grid Carbon Emissions (t CO₂/yr)</span>
                <EvidenceBadge evidence="reported" />
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-muted">
                Facility_MWh × 0.675 t CO₂/MWh (CEA v22 FY2025–26 weighted average)
              </p>
            </div>
            <div className="rounded-lg bg-gray-50 p-2.5">
              <div className="flex items-center justify-between font-semibold text-ink">
                <span>Direct Site Water &amp; Person-Equivalents</span>
                <EvidenceBadge evidence="assumed" />
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-muted">
                Site_m3 = IT_MWh × WUE (L/kWh) · MLD = m³ ÷ 365 ÷ 1,000 · People/day = L/day ÷ 135
              </p>
            </div>
            <div className="rounded-lg bg-gray-50 p-2.5">
              <div className="flex items-center justify-between font-semibold text-ink">
                <span>Upstream Generation Water &amp; Land (Proxies)</span>
                <EvidenceBadge evidence="assumed" />
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-muted">
                Gen_water = Facility_MWh × 2.4 m³/MWh · Gen_land = Facility_MWh × 0.00153 ha-yr/MWh
              </p>
            </div>
            <div className="rounded-lg bg-gray-50 p-2.5">
              <div className="flex items-center justify-between font-semibold text-ink">
                <span>Direct Campus Land (ha)</span>
                <EvidenceBadge evidence="reported" />
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-muted">Acres × 0.404686</p>
            </div>
          </div>
        </Card>

        <Card title="2. Impact score, thresholds &amp; verdict rules">
          <div className="space-y-4 text-xs">
            <div>
              <h3 className="font-semibold text-ink">Piecewise linear resource score (0–100)</h3>
              <p className="mt-1 text-muted">
                Each resource is scored from its post-proposal pressure ratio <code className="rounded bg-gray-100 px-1">p</code>:
              </p>
              <div className="mt-2 grid grid-cols-4 gap-2 text-center">
                <div className="rounded bg-green-50 p-2"><strong className="block text-ok">p ≤ 50%</strong>100 pts</div>
                <div className="rounded bg-amber-50 p-2"><strong className="block text-warning">p = 80%</strong>60 pts</div>
                <div className="rounded bg-red-50 p-2"><strong className="block text-breach">p = 100%</strong>30 pts</div>
                <div className="rounded bg-red-100 p-2"><strong className="block text-breach">p ≥ 120%</strong>0 pts</div>
              </div>
              <p className="mt-2 text-muted">
                <strong>Binding-constraint rule:</strong> The overall impact score is the <strong>lowest</strong> individual
                resource score, so a water or grid breach can never be masked by good scores elsewhere.
              </p>
            </div>

            <div>
              <h3 className="mb-1.5 font-semibold text-ink">Pressure thresholds</h3>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5"><StatusBadge status="ok" /> &lt; 80%</span>
                <span className="inline-flex items-center gap-1.5"><StatusBadge status="warning" /> 80–&lt;100%</span>
                <span className="inline-flex items-center gap-1.5"><StatusBadge status="breach" /> ≥ 100%</span>
                <span className="inline-flex items-center gap-1.5"><StatusBadge status="unknown" /> Missing limit</span>
              </div>
            </div>

            <div>
              <h3 className="mb-1.5 font-semibold text-ink">Authority verdict rules</h3>
              <ul className="space-y-1.5 text-muted">
                <li className="flex items-center gap-2"><VerdictBadge verdict="approve" /> All pressures &lt;80%, no unknown resource limit, and the chosen site has nothing left to confirm for land, water or power.</li>
                <li className="flex items-center gap-2"><VerdictBadge verdict="conditional" /> Any pressure 80–&lt;100%, or land, water or power still &ldquo;to confirm&rdquo; (including when no site is chosen yet).</li>
                <li className="flex items-center gap-2"><VerdictBadge verdict="reject" /> Any pressure ≥100%, or agricultural, residential or conservation zoning.</li>
                <li className="flex items-center gap-2"><VerdictBadge verdict="unconfirmed" /> No breach, but at least one resource limit is unknown.</li>
              </ul>
            </div>

            <div className="rounded-lg border border-black/10 bg-gray-50 p-2.5 text-[11px] text-muted">
              <strong>Projection &amp; uncertainty:</strong> 2026–2055. Low / base / high are separate scenarios with assumed
              yearly baseline growth of 2% / 5% / 8%. A seeded Monte Carlo (5,000 samples, seed 42) varies only the
              facility&apos;s utilisation, PUE and WUE by ±10% to draw a P10–P90 band. It is a sensitivity check, not a forecast.
            </div>
          </div>
        </Card>
      </div>

      <Card title="3. Data sources &amp; evidence registry">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-black/10 text-muted">
                <th className="py-2 pr-3">Dataset / Source</th>
                <th className="py-2 pr-3">Date / Version</th>
                <th className="py-2 pr-3">Licence</th>
                <th className="py-2 pr-3">Evidence</th>
                <th className="py-2 pr-3">Used for</th>
                <th className="py-2 text-right">Link</th>
              </tr>
            </thead>
            <tbody>
              {SOURCES.map((s) => (
                <tr key={s.name} className="border-b border-black/5">
                  <td className="py-2.5 pr-3 font-medium text-ink">{s.name}</td>
                  <td className="py-2.5 pr-3 text-muted">{s.date}</td>
                  <td className="py-2.5 pr-3 text-muted">{s.licence}</td>
                  <td className="py-2.5 pr-3"><EvidenceBadge evidence={s.evidence} /></td>
                  <td className="py-2.5 pr-3 text-muted">{s.usage}</td>
                  <td className="py-2.5 text-right">
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-brand hover:underline"
                    >
                      {s.domain} ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
