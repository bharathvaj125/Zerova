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
    name: "CEA CO₂ Baseline Database (v22, FY2025–26)",
    url: "https://cea.nic.in/",
    domain: "cea.nic.in",
    date: "FY 2025–26",
    licence: "Public Govt Data",
    evidence: "reported",
    usage: "Grid carbon factor (0.675 t CO₂/MWh weighted average)",
  },
  {
    name: "Invest Telangana & TGIIC Industrial Parks",
    url: "https://tgiic.telangana.gov.in/",
    domain: "tgiic.telangana.gov.in",
    date: "2026-11",
    licence: "Public Govt Portal",
    evidence: "reported",
    usage: "Telangana industrial park leads (Chandanvelly, Future City, Raviryala, etc.)",
  },
  {
    name: "India Industrial Land Bank (IILB)",
    url: "https://iis.ncog.gov.in/IndustrialLandBank/",
    domain: "iis.ncog.gov.in",
    date: "2026-11",
    licence: "Public Govt GIS",
    evidence: "reported",
    usage: "Industrial land bank boundaries, zoning and enquiry links",
  },
  {
    name: "CGWB 2025 IN-GRES Groundwater Assessment",
    url: "https://ingres.iith.ac.in/",
    domain: "ingres.iith.ac.in",
    date: "2025",
    licence: "Public Govt Data",
    evidence: "reported",
    usage: "Block/district groundwater extraction stage & category",
  },
  {
    name: "India-WRIS & HMWSSB STP List",
    url: "https://indiawris.gov.in/",
    domain: "indiawris.gov.in",
    date: "2025–2026",
    licence: "Public Govt Data",
    evidence: "estimated",
    usage: "Reservoirs, surface water proximity, treated wastewater plant surplus",
  },
  {
    name: "OpenStreetMap Power & Water Infrastructure",
    url: "https://www.openstreetmap.org/",
    domain: "openstreetmap.org",
    date: "2026-11",
    licence: "ODbL",
    evidence: "estimated",
    usage: "Substation locations, voltage tags, transmission lines, water bodies",
  },
  {
    name: "geoBoundaries ADM2 (Telangana Districts)",
    url: "https://www.geoboundaries.org/",
    domain: "geoboundaries.org",
    date: "2024",
    licence: "CC BY 4.0",
    evidence: "reported",
    usage: "District polygon boundaries for 3D map extrusion & spatial joins",
  },
  {
    name: "NREL / UNU-INWEH Generation Intensity Proxies",
    url: "https://www.nrel.gov/",
    domain: "nrel.gov",
    date: "2024",
    licence: "Public Research",
    evidence: "assumed",
    usage: "Upstream generation water (2.4 m³/MWh) and land (0.00153 ha-yr/MWh) proxies",
  },
  {
    name: "WorldPop Population Grids",
    url: "https://www.worldpop.org/",
    domain: "worldpop.org",
    date: "2024",
    licence: "CC BY 4.0",
    evidence: "estimated",
    usage: "District population context for public impact view",
  },
  {
    name: "Service-Area Resource Limits (Demo Pilot)",
    url: "https://ipass.telangana.gov.in/",
    domain: "Simulated / Utility confirmation pending",
    date: "2026-11",
    licence: "Simulated Pilot",
    evidence: "simulated",
    usage: "Modeled grid MW & freshwater/reclaimed MLD caps until utility headroom is disclosed",
  },
];

export default function Methodology() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-ink">Methodology &amp; data sources</h1>
        <p className="text-sm text-muted">
          Every calculation in Zerova lives in one deterministic backend engine (<code className="rounded bg-gray-100 px-1">constants.py</code>).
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
                <li className="flex items-center gap-2"><VerdictBadge verdict="approve" /> All known pressures &lt;80%, land permitted, no essential unknown.</li>
                <li className="flex items-center gap-2"><VerdictBadge verdict="conditional" /> Any pressure 80–&lt;100%, or land/water/power &ldquo;to confirm&rdquo;.</li>
                <li className="flex items-center gap-2"><VerdictBadge verdict="reject" /> Any pressure ≥100%, or non-industrial land zoning.</li>
                <li className="flex items-center gap-2"><VerdictBadge verdict="unconfirmed" /> An essential resource limit is unknown (score greyed out).</li>
              </ul>
            </div>

            <div className="rounded-lg border border-black/10 bg-gray-50 p-2.5 text-[11px] text-muted">
              <strong>Monte Carlo &amp; Horizon:</strong> 2026–2055 projection with 5,000 seeded samples (seed 42) across
              low / base / high growth, reporting P10 / P50 / P90 uncertainty bands.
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
