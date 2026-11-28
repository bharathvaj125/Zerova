import { motion } from "framer-motion";
import { useState } from "react";
import { api, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Card, Chip, EvidenceBadge, Skeleton, StatTile, StatusBadge } from "../components/ui";
import type { Evidence, Num, PublicView, Resource, Status } from "../types";

interface DistrictOption {
  id: string;
  district: string;
  name: string;
  pilot: boolean;
}

const RESOURCE_LABELS: Record<Resource, string> = {
  grid_mw: "District power use",
  freshwater_mld: "District freshwater use",
  reclaimed_mld: "District reclaimed water use",
  land_ha: "District land use",
};

const RESOURCE_UNITS: Record<Resource, string> = {
  grid_mw: "MW",
  freshwater_mld: "MLD",
  reclaimed_mld: "MLD",
  land_ha: "ha",
};

const PROJECT_STATUS: Record<string, { label: string; explanation: string }> = {
  proposed: { label: "Proposed", explanation: "A project has been proposed. Approval or construction is not indicated by this status." },
  submitted: { label: "Proposed", explanation: "An application has been submitted. A decision is not indicated by this status." },
  "application submitted": { label: "Proposed", explanation: "An application has been submitted. A decision is not indicated by this status." },
  under_review: { label: "Under review", explanation: "The project application is being reviewed." },
  "under review": { label: "Under review", explanation: "The project application is being reviewed." },
  "application under_review": { label: "Under review", explanation: "The project application is being reviewed." },
  approved: { label: "Approved", explanation: "Approval is recorded. This does not mean construction has started." },
  "application approved": { label: "Approved", explanation: "Approval is recorded. This does not mean construction has started." },
  conditional: { label: "Approved with conditions", explanation: "Approval is conditional; the listed conditions may need to be met." },
  "application conditional": { label: "Approved with conditions", explanation: "Approval is conditional; the listed conditions may need to be met." },
  under_construction: { label: "Under construction", explanation: "Construction is reported as underway." },
  "under construction": { label: "Under construction", explanation: "Construction is reported as underway." },
  operating: { label: "Operational", explanation: "The project is reported as operating." },
  operational: { label: "Operational", explanation: "The project is reported as operating." },
  rejected: { label: "Rejected", explanation: "The application is reported as rejected." },
  announced: { label: "Announced", explanation: "The project has been announced. Approval or construction is not indicated by this status." },
};

function displayStatus(status: string) {
  const normalized = status.trim().toLowerCase().replaceAll("-", " ");
  const known = PROJECT_STATUS[normalized] ?? PROJECT_STATUS[normalized.replaceAll(" ", "_")];
  if (known) return known;
  if (!normalized) return { label: "Unknown", explanation: "No project status was provided." };
  return {
    label: status.replaceAll("_", " "),
    explanation: "This status was supplied by the source. A plain-language explanation is not available.",
  };
}

function EvidenceValue({
  value,
  evidence,
  unit = "",
  missingLabel = "Not disclosed",
}: {
  value: number | null | undefined;
  evidence: Evidence;
  unit?: string;
  missingLabel?: string;
}) {
  const hasValue = typeof value === "number" && Number.isFinite(value);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="font-semibold tabular-nums text-ink">
        {hasValue ? `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}` : missingLabel}
      </span>
      {hasValue && <EvidenceBadge evidence={evidence} />}
    </span>
  );
}

function getSources(data: PublicView) {
  const sources: { label: string; href?: string; identifier?: string }[] = [];
  const groundwater = data.groundwater_stage_pct;
  const sourceUrl = groundwater && "source_url" in groundwater && typeof groundwater.source_url === "string"
    ? groundwater.source_url
    : undefined;
  if (sourceUrl || groundwater?.source_id) {
    sources.push({ label: "Groundwater stage", href: sourceUrl, identifier: groundwater?.source_id ?? undefined });
  }
  for (const project of data.projects) {
    if (project.source_url) sources.push({ label: project.name || "Project information", href: project.source_url });
  }
  return sources;
}

export default function PublicDash() {
  const [districtId, setDistrictId] = useState("tg-rangareddy");
  const { data: rawDistricts, loading: districtsLoading, error: districtsError } = useApi(() => api.regions());
  const { data, loading, error } = useApi(() => api.publicView(districtId), [districtId]);

  const districts: DistrictOption[] = (rawDistricts ?? []).flatMap((record) => {
    const id = typeof record.id === "string" ? record.id : "";
    const district = typeof record.district === "string" ? record.district : "";
    const name = typeof record.name === "string" ? record.name : "";
    if (!id || !district) return [];
    return [{ id, district, name, pilot: record.pilot === true }];
  });

  const selectedDistrict = districts.find((item) => item.id === districtId);
  const isMatchingDistrict = data?.region_id === districtId;
  const sources = data && isMatchingDistrict ? getSources(data) : [];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 pb-8 sm:space-y-8">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand">Public district view</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            What is happening in {data && isMatchingDistrict ? data.district ?? data.name : selectedDistrict?.district ?? "your district"}?
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Project updates and resource information made easier to understand.</p>
        </div>
        <div className="w-full sm:max-w-xs">
          <label htmlFor="district-select" className="mb-1.5 block text-sm font-semibold text-ink">Choose a district</label>
          <select
            id="district-select"
            value={districtId}
            onChange={(event) => setDistrictId(event.target.value)}
            disabled={districtsLoading || districts.length === 0}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-ink shadow-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:bg-slate-100"
          >
            {districts.length === 0 && <option value={districtId}>{districtsLoading ? "Loading districts…" : "Districts unavailable"}</option>}
            {districts.map((district) => (
              <option key={district.id} value={district.id}>{district.district}{district.pilot ? " · Pilot area" : ""}</option>
            ))}
          </select>
          {districtsError && <p className="mt-1 text-sm text-rose-700" role="alert">Could not load districts: {districtsError}</p>}
        </div>
      </header>

      {USE_MOCK && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Demo data is active. The public dashboard mock currently contains Rangareddy data only.</p>}

      {loading && <PublicDashLoading />}

      {!loading && error && (
        <Card title="District information is unavailable" className="border-rose-200">
          <p className="text-sm text-rose-800">{error}</p>
          <p className="mt-2 text-sm text-muted">Try selecting this district again later.</p>
        </Card>
      )}

      {!loading && !error && data && !isMatchingDistrict && (
        <Card title={`No public data for ${selectedDistrict?.district ?? "this district"}`}>
          <p className="text-sm leading-6 text-muted">
            {USE_MOCK
              ? "The current public-view mock contains Rangareddy data only. Other districts will appear here when matching public data is available."
              : "The returned data does not match the selected district. No figures are shown to avoid presenting information for the wrong area."}
          </p>
        </Card>
      )}

      {!loading && !error && data && isMatchingDistrict && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="space-y-6 sm:space-y-8">
          <div className="flex flex-wrap items-center gap-2">
            {data.pilot && <Chip>Pilot area</Chip>}
            {data.note && <p className="text-sm leading-6 text-muted">{data.note}</p>}
          </div>

          <section aria-labelledby="district-overview-title">
            <div className="mb-4">
              <h2 id="district-overview-title" className="text-lg font-semibold text-ink">District overview</h2>
              <p className="mt-1 text-sm text-muted">Figures are shown with the evidence label supplied by the data.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatTile
                label="Jobs disclosed"
                value={<EvidenceValue value={data.jobs_disclosed} evidence="unknown" missingLabel="Not disclosed" />}
                supportingText={data.jobs_disclosed === null ? "No public job total is available for this district." : "District total from disclosed project records. Evidence metadata is not provided."}
              />
              <ResourceTile resource="freshwater_mld" data={data} />
              <ResourceTile resource="grid_mw" data={data} />
              <ResourceTile resource="land_ha" data={data} />
            </div>
            <div className="mt-3 max-w-sm">
              <ResourceTile resource="reclaimed_mld" data={data} />
            </div>
          </section>

          <section aria-labelledby="projects-title">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="projects-title" className="text-lg font-semibold text-ink">Projects coming to this district</h2>
                <p className="mt-1 text-sm text-muted">Only projects returned by the public data source are listed.</p>
              </div>
            </div>
            {data.projects.length === 0 ? (
              <Card>
                <p className="text-sm font-medium text-ink">No project updates are available for this district.</p>
                <p className="mt-1 text-sm text-muted">This does not confirm that no projects exist; the current public data contains no project records here.</p>
              </Card>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {data.projects.map((project, index) => {
                  const status = displayStatus(project.status);
                  return (
                    <motion.div key={`${project.name}-${project.operator ?? ""}-${index}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, delay: Math.min(index * 0.04, 0.2) }}>
                      <Card className="h-full" title={project.name || "Project name not disclosed"} actions={<Chip>{status.label}</Chip>}>
                        {project.operator && <p className="-mt-2 mb-4 text-sm text-muted">{project.operator}</p>}
                        <div className="grid gap-3 sm:grid-cols-2">
                          <ProjectValue label="Power requirement" value={project.it_mw} unit="MW" evidence={project.evidence} />
                          <ProjectValue label="Jobs disclosed" value={project.jobs} evidence={project.evidence} missingLabel="Not disclosed" />
                          <ProjectValue label="Investment disclosed" value={project.investment_cr} unit="INR crore" evidence={project.evidence} missingLabel="Not disclosed" />
                          <ProjectValue label="Project water usage" value={undefined} evidence="unknown" missingLabel="Not disclosed" />
                          <ProjectValue label="Project land use" value={undefined} unit="ha" evidence="unknown" missingLabel="Not disclosed" />
                        </div>
                        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                          <h3 className="text-sm font-semibold text-ink">Status timeline</h3>
                          <ol aria-label={`Status timeline for ${project.name || "project"}`} className="mt-3">
                            <li className="relative flex gap-3">
                              <span aria-hidden="true" className="relative mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-light ring-1 ring-brand/30"><span className="h-2 w-2 rounded-full bg-brand" /></span>
                              <div>
                                <p className="text-xs font-medium text-muted">Current status · {status.label}</p>
                                <p className="mt-1 text-sm leading-5 text-ink">{status.explanation}</p>
                              </div>
                            </li>
                          </ol>
                          <p className="mt-3 text-xs text-muted">Status history and dates are not included in the available data.</p>
                        </div>
                        {typeof project.people_equivalent === "number" && Number.isFinite(project.people_equivalent) && (
                          <p className="mt-3 text-sm leading-6 text-ink">
                            Water-use comparison: approximately {" "}
                            <EvidenceValue value={project.people_equivalent} evidence={project.evidence} />{" "}
                            people’s daily water consumption, as supplied by the API.
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <span className="text-xs text-muted">Project data evidence</span>
                          <EvidenceBadge evidence={project.evidence ?? "unknown"} />
                        </div>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </section>

          <section aria-labelledby="sources-title">
            <Card title={<span id="sources-title">Sources and data notes</span>}>
              {sources.length > 0 ? (
                <ul className="space-y-3">
                  {sources.map((source, index) => (
                    <li key={`${source.href ?? source.identifier}-${index}`} className="flex flex-col gap-1 border-b border-slate-100 pb-3 last:border-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                      <span className="text-sm font-medium text-ink">{source.label}</span>
                      <span className="break-all text-sm text-muted">
                        {source.href ? <a href={source.href} target="_blank" rel="noreferrer" className="text-brand underline decoration-brand/40 underline-offset-2 hover:decoration-brand">{source.href}</a> : source.identifier}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm leading-6 text-muted">No source links or source identifiers were provided for this district’s public records.</p>
              )}
              <p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-5 text-muted">District resource values do not include source links in the current API response. Their evidence labels are shown with each value.</p>
            </Card>
          </section>
        </motion.div>
      )}
    </div>
  );
}

function ResourceTile({ resource, data }: { resource: Resource; data: PublicView }) {
  const item = data.resources[resource];
  const status: Status = item?.status ?? "unknown";
  const supportingText = item?.limit == null ? (
    "Limit not disclosed"
  ) : (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      District limit: {item.limit.toLocaleString(undefined, { maximumFractionDigits: 2 })} {RESOURCE_UNITS[resource]}
      <EvidenceBadge evidence={item.evidence ?? "unknown"} />
    </span>
  );
  return (
    <StatTile
      label={RESOURCE_LABELS[resource]}
      value={<EvidenceValue value={item?.used} evidence={item?.evidence ?? "unknown"} unit={RESOURCE_UNITS[resource]} missingLabel="Unknown" />}
      supportingText={supportingText}
      className="h-full"
      icon={<StatusBadge status={status} />}
    />
  );
}

function ProjectValue({
  label,
  value,
  unit,
  evidence,
  missingLabel,
}: {
  label: string;
  value: number | null | undefined;
  unit?: string;
  evidence: Evidence;
  missingLabel?: string;
}) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 p-3">
      <p className="text-xs text-muted">{label}</p>
      <div className="mt-1"><EvidenceValue value={value} unit={unit} evidence={evidence} missingLabel={missingLabel} /></div>
    </div>
  );
}

function PublicDashLoading() {
  return (
    <div className="space-y-6" aria-label="Loading district information" aria-busy="true">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => <Skeleton key={item} variant="rectangular" height={120} />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((item) => <Skeleton key={item} variant="rectangular" height={280} />)}
      </div>
    </div>
  );
}
