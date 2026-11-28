import { lazy, Suspense, useState } from "react";
import { api, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Card, Chip, PageHeader, Skeleton } from "../components/ui";

interface RegionSummary {
  region_id: string;
  name: string;
  district: string | null;
  pilot: boolean;
  groundwater_stage_pct: number | null;
  facilities: number | null;
  reported_it_mw: number | null;
  investment_notes: string[];
  water_stress_label: string | null;
  approved_mw: number | null;
  approved_count: number;
  jobs_disclosed: number | null;
  applications: number | null;
  grid_mw: number | null;
  freshwater_mld: number | null;
  reclaimed_mld: number | null;
  land_ha: number | null;
}

interface AnalystSummary {
  regions: RegionSummary[];
  evidence?: string;
  note?: string;
}

type DistrictFilter = "all" | "pilot";

interface ChartDatum {
  district: string;
  gridPressure: number | null;
  freshwaterPressure: number | null;
  reclaimedPressure: number | null;
  landPressure: number | null;
  facilities: number | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readSummary(value: Record<string, unknown> | null): AnalystSummary {
  if (!value || !Array.isArray(value.regions)) return { regions: [] };

  const regions = value.regions.flatMap((item): RegionSummary[] => {
    if (!isRecord(item) || typeof item.region_id !== "string") return [];
    return [{
      region_id: item.region_id,
      name: typeof item.name === "string" ? item.name : "",
      district: typeof item.district === "string" ? item.district : null,
      pilot: item.pilot === true,
      groundwater_stage_pct: readNumber(item.groundwater_stage_pct),
      facilities: readNumber(item.facilities),
      reported_it_mw: readNumber(item.reported_it_mw),
      investment_notes: Array.isArray(item.investment_notes) ? item.investment_notes.filter((v): v is string => typeof v === "string") : [],
      water_stress_label: typeof item.water_stress_label === "string" ? item.water_stress_label : null,
      approved_mw: readNumber((item.committed as { grid_mw?: unknown } | null | undefined)?.grid_mw),
      approved_count: (item.committed as { applications?: unknown[] } | null | undefined)?.applications?.length ?? 0,
      jobs_disclosed: readNumber(item.jobs_disclosed),
      applications: readNumber(item.applications),
      grid_mw: readNumber(item.grid_mw),
      freshwater_mld: readNumber(item.freshwater_mld),
      reclaimed_mld: readNumber(item.reclaimed_mld),
      land_ha: readNumber(item.land_ha),
    }];
  });

  return {
    regions,
    evidence: typeof value.evidence === "string" ? value.evidence : undefined,
    note: typeof value.note === "string" ? value.note : undefined,
  };
}

function asPercent(value: number | null) {
  return value === null ? null : value * 100;
}

function displayValue(value: number | null, unit = "") {
  return value === null ? "Not disclosed" : `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;
}

function csvCell(value: string | number | boolean | null) {
  if (value === null) return "";
  return `"${String(value).replaceAll('"', '""')}"`;
}

function downloadCsv(regions: RegionSummary[]) {
  const columns: { label: string; value: (region: RegionSummary) => string | number | boolean | null }[] = [
    { label: "District", value: (region) => region.district ?? region.name },
    { label: "Region ID", value: (region) => region.region_id },
    { label: "Pilot area", value: (region) => region.pilot },
    { label: "Recorded facilities", value: (region) => region.facilities },
    { label: "Applications", value: (region) => region.applications },
    { label: "Reported IT capacity (MW)", value: (region) => region.reported_it_mw },
    { label: "Jobs disclosed", value: (region) => region.jobs_disclosed },
    { label: "Grid pressure ratio", value: (region) => region.grid_mw },
    { label: "Freshwater pressure ratio", value: (region) => region.freshwater_mld },
    { label: "Reclaimed water pressure ratio", value: (region) => region.reclaimed_mld },
    { label: "Land pressure ratio", value: (region) => region.land_ha },
    { label: "Groundwater stage (%)", value: (region) => region.groundwater_stage_pct },
  ];
  const rows = [
    columns.map((column) => csvCell(column.label)).join(","),
    ...regions.map((region) => columns.map((column) => csvCell(column.value(region))).join(",")),
  ];
  const blob = new Blob(["\uFEFF", rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "zerova-district-comparison.csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AnalystDash() {
  const { data: rawData, loading, error } = useApi(() => api.analystSummary());
  const [districtFilter, setDistrictFilter] = useState<DistrictFilter>("all");
  const summary = readSummary(rawData);
  const regions = summary.regions.filter((region) => districtFilter === "all" || region.pilot);
  const chartData: ChartDatum[] = regions.map((region) => ({
    district: region.district ?? region.name,
    gridPressure: asPercent(region.grid_mw),
    freshwaterPressure: asPercent(region.freshwater_mld),
    reclaimedPressure: asPercent(region.reclaimed_mld),
    landPressure: asPercent(region.land_ha),
    facilities: region.facilities,
  }));
  const chartHeight = Math.max(360, chartData.length * 34);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 pb-8 sm:space-y-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand">Analyst workspace</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Regional comparison</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Compare reported district indicators and resource-pressure ratios.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {USE_MOCK && <Chip>Demo data</Chip>}
          {summary.evidence && <Chip>Evidence: {summary.evidence}</Chip>}
        </div>
      </header>

      {loading && <AnalystLoading />}

      {!loading && error && (
        <Card title="Analyst summary unavailable" className="border-rose-200">
          <p className="text-sm text-rose-800">{error}</p>
        </Card>
      )}

      {!loading && !error && rawData && regions.length === 0 && (
        <Card title="No regional data available">
          <p className="text-sm text-muted">The analyst summary did not return any district rows.</p>
        </Card>
      )}

      {!loading && !error && rawData && regions.length > 0 && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="w-full sm:max-w-xs">
              <label htmlFor="district-filter" className="mb-1.5 block text-sm font-semibold text-ink">Districts to compare</label>
              <select
                id="district-filter"
                value={districtFilter}
                onChange={(event) => setDistrictFilter(event.target.value as DistrictFilter)}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-ink shadow-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
              >
                <option value="all">All districts</option>
                <option value="pilot">Pilot areas only</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => downloadCsv(regions)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <DownloadIcon />
              Download CSV
            </button>
          </div>

          {summary.note && <p className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm leading-6 text-muted">{summary.note}</p>}
          <p className="text-xs leading-5 text-muted">Resource indicators are pressure ratios supplied by the summary API and shown as percentages for chart readability. Missing values remain blank in charts and exports. Evidence coverage: {summary.evidence ?? "not specified"}.</p>

          <div className="grid gap-4 xl:grid-cols-2">
            <Suspense fallback={<Skeleton variant="rectangular" height={420} />}>
              <AnalystCharts chartData={chartData} chartHeight={chartHeight} />
            </Suspense>
          </div>

          <BurdenBenefit regions={regions} />

          <Card title="District data table" className="p-0 sm:p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3">District</th>
                    <th scope="col" className="px-4 py-3">Facilities</th>
                    <th scope="col" className="px-4 py-3">Applications</th>
                    <th scope="col" className="px-4 py-3">Reported IT MW</th>
                    <th scope="col" className="px-4 py-3">Jobs disclosed</th>
                    <th scope="col" className="px-4 py-3">Grid pressure</th>
                    <th scope="col" className="px-4 py-3">Water pressure</th>
                    <th scope="col" className="px-4 py-3">Land pressure</th>
                  </tr>
                </thead>
                <tbody>
                  {regions.map((region) => (
                    <tr key={region.region_id} className="border-t border-slate-100 even:bg-slate-50/50">
                      <th scope="row" className="whitespace-nowrap px-4 py-3 font-medium text-ink">{region.district ?? region.name}</th>
                      <td className="px-4 py-3 tabular-nums">{displayValue(region.facilities)}</td>
                      <td className="px-4 py-3 tabular-nums">{displayValue(region.applications)}</td>
                      <td className="px-4 py-3 tabular-nums">{displayValue(region.reported_it_mw, "MW")}</td>
                      <td className="px-4 py-3 tabular-nums">{displayValue(region.jobs_disclosed)}</td>
                      <td className="px-4 py-3 tabular-nums">{displayPercent(region.grid_mw)}</td>
                      <td className="px-4 py-3 tabular-nums">{displayPercent(region.freshwater_mld)}</td>
                      <td className="px-4 py-3 tabular-nums">{displayPercent(region.land_ha)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

/** What a district gives (power, water, land) against what has been publicly promised back. */
function BurdenBenefit({ regions }: { regions: RegionSummary[] }) {
  const rows = regions.filter((r) => r.pilot || (r.facilities ?? 0) > 0 || (r.applications ?? 0) > 0);
  const cell = "px-4 py-3 align-top";
  return (
    <Card title="Burden against benefit" className="p-0 sm:p-0">
      <p className="px-4 pb-3 text-xs leading-5 text-muted">
        Districts with listed data centres, applications or pilot limits. Pressures include applications approved here and use
        simulated pilot limits. A benefit that nobody has published shows as “Not disclosed”, never as zero.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase text-muted">
            <tr>
              <th scope="col" rowSpan={2} className="px-4 py-2 align-bottom">District</th>
              <th scope="colgroup" colSpan={5} className="border-l border-slate-200 px-4 py-2">Burden</th>
              <th scope="colgroup" colSpan={2} className="border-l border-slate-200 px-4 py-2">Benefit</th>
            </tr>
            <tr>
              <th scope="col" className="border-l border-slate-200 px-4 py-2">Grid used</th>
              <th scope="col" className="px-4 py-2">Freshwater used</th>
              <th scope="col" className="px-4 py-2">Groundwater</th>
              <th scope="col" className="px-4 py-2">Water stress</th>
              <th scope="col" className="px-4 py-2">Approved here</th>
              <th scope="col" className="border-l border-slate-200 px-4 py-2">Jobs</th>
              <th scope="col" className="px-4 py-2">Investment</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.region_id} className="border-t border-slate-100 even:bg-slate-50/50">
                <th scope="row" className="whitespace-nowrap px-4 py-3 align-top font-medium text-ink">{r.district ?? r.name}</th>
                <td className={`${cell} border-l border-slate-100 tabular-nums`}>{displayPercent(r.grid_mw)}</td>
                <td className={`${cell} tabular-nums`}>{displayPercent(r.freshwater_mld)}</td>
                <td className={`${cell} tabular-nums`}>{r.groundwater_stage_pct == null ? "Unknown" : `${r.groundwater_stage_pct}%`}</td>
                <td className={cell}>{r.water_stress_label ?? "Unknown"}</td>
                <td className={`${cell} tabular-nums`}>{r.approved_count ? `${r.approved_count} · ${Number((r.approved_mw ?? 0).toFixed(1))} MW peak` : "None"}</td>
                <td className={`${cell} border-l border-slate-100 tabular-nums`}>{r.jobs_disclosed ?? "Not disclosed"}</td>
                <td className={`${cell} max-w-56`}>{r.investment_notes.length ? r.investment_notes.join("; ") : "Not disclosed"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

const AnalystCharts = lazy(() => import("recharts").then((charts) => ({
  default: function AnalystCharts({ chartData, chartHeight }: { chartData: ChartDatum[]; chartHeight: number }) {
    return (
      <>
        <Card title="Resource pressure by district">
          <p className="mb-3 text-xs text-muted">Share of the supplied district limit used. Missing ratios are not plotted.</p>
          <div className="max-h-[38rem] overflow-y-auto overflow-x-hidden">
            <charts.ResponsiveContainer width="100%" height={chartHeight}>
              <charts.BarChart data={chartData} layout="vertical" margin={{ top: 8, right: 20, bottom: 8, left: 4 }} barCategoryGap={8}>
                <charts.CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <charts.XAxis type="number" domain={[0, 100]} unit="%" tick={{ fill: "#5b6b73", fontSize: 11 }} />
                <charts.YAxis type="category" dataKey="district" width={130} tick={{ fill: "#17262e", fontSize: 11 }} />
                <charts.Tooltip formatter={(value) => [typeof value === "number" ? `${value.toFixed(1)}%` : "Unknown", "Pressure"]} />
                <charts.Legend />
                <charts.Bar dataKey="gridPressure" name="Grid" fill="#0f7a4f" />
                <charts.Bar dataKey="freshwaterPressure" name="Freshwater" fill="#22b573" />
                <charts.Bar dataKey="reclaimedPressure" name="Reclaimed water" fill="#9bdc7a" />
                <charts.Bar dataKey="landPressure" name="Land" fill="#D48806" />
              </charts.BarChart>
            </charts.ResponsiveContainer>
          </div>
        </Card>

        <Card title="Recorded facilities by district">
          <p className="mb-3 text-xs text-muted">Facility counts from the returned regional summary. This is not a forecast.</p>
          <div className="max-h-[38rem] overflow-y-auto overflow-x-hidden">
            <charts.ResponsiveContainer width="100%" height={chartHeight}>
              <charts.BarChart data={chartData} layout="vertical" margin={{ top: 8, right: 20, bottom: 8, left: 4 }}>
                <charts.CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <charts.XAxis type="number" allowDecimals={false} tick={{ fill: "#5b6b73", fontSize: 11 }} />
                <charts.YAxis type="category" dataKey="district" width={130} tick={{ fill: "#17262e", fontSize: 11 }} />
                <charts.Tooltip formatter={(value) => [typeof value === "number" ? value : "Unknown", "Recorded facilities"]} />
                <charts.Bar dataKey="facilities" name="Recorded facilities" fill="#0f7a4f" />
              </charts.BarChart>
            </charts.ResponsiveContainer>
          </div>
        </Card>
      </>
    );
  },
})));

function displayPercent(value: number | null) {
  return value === null ? "Unknown" : `${(value * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
}

function DownloadIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v4h16v-4" />
    </svg>
  );
}

function AnalystLoading() {
  return (
    <div className="space-y-4" aria-label="Loading analyst summary" aria-busy="true">
      <div className="grid gap-4 xl:grid-cols-2">
        {[0, 1].map((item) => <Skeleton key={item} variant="rectangular" height={420} />)}
      </div>
      <Skeleton variant="rectangular" height={300} />
    </div>
  );
}
