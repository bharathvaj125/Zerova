import { motion } from "framer-motion";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { useLanguage } from "../lib/i18n";
import { useUser } from "../context/auth";
import { Card, Chip, EvidenceBadge, Skeleton, StatTile, StatusBadge } from "../components/ui";
import type { Evidence, Num, PublicView, Resource, Status } from "../types";

interface DistrictOption {
  id: string;
  district: string;
  name: string;
  pilot: boolean;
}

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

const STATUS_KEYS: Record<string, string> = {
  Operational: "status.operating", "Under construction": "status.underConstruction",
  Announced: "status.announced", "Under review": "status.underReview",
  Approved: "status.approved", "Approved with conditions": "status.conditional",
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
  const [params, setParams] = useSearchParams();
  const user = useUser();
  const districtId = params.get("district") ?? user.district_id ?? "tg-rangareddy";
  const setDistrictId = (id: string) => setParams({ district: id }, { replace: true });
  const { language, setLanguage, t } = useLanguage();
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
          <p className="text-xs font-bold uppercase tracking-wider text-brand">{t("public.viewLabel")}</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {t("public.heading", { district: data && isMatchingDistrict ? data.district ?? data.name : selectedDistrict?.district ?? "…" })}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{t("public.subheading")}</p>
          <div className="mt-3 inline-flex gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Language">
            {([["en", "English"], ["te", "తెలుగు"]] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                lang={id}
                aria-pressed={language === id}
                onClick={() => setLanguage(id)}
                className={`rounded-md px-3 py-1 text-sm font-medium ${language === id ? "bg-white text-brand shadow-sm" : "text-slate-600 hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="w-full sm:max-w-xs">
          <label htmlFor="district-select" className="mb-1.5 block text-sm font-semibold text-ink">{t("public.chooseDistrict")}</label>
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
              <h2 id="district-overview-title" className="text-lg font-semibold text-ink">{t("public.overview")}</h2>
              <p className="mt-1 text-sm text-muted">Figures are shown with the evidence label supplied by the data.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatTile
                label={t("public.jobs")}
                value={<EvidenceValue value={data.jobs_disclosed} evidence="unknown" missingLabel={t("public.notDisclosed")} />}
                supportingText={data.jobs_disclosed === null ? "No public job total is available for this district." : "District total from disclosed project records. Evidence metadata is not provided."}
              />
              <ResourceTile resource="freshwater_mld" data={data} />
              <ResourceTile resource="grid_mw" data={data} />
              <ResourceTile resource="land_ha" data={data} />
            </div>
            {data.committed && data.committed.applications.length > 0 && (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {t("public.includes", {
                  count: data.committed.applications.length,
                  grid: Number(data.committed.grid_mw.toFixed(1)),
                  land: Number(data.committed.land_ha.toFixed(1)),
                })}
              </p>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <ResourceTile resource="reclaimed_mld" data={data} />
              <StatTile
                label={t("public.groundwater")}
                value={<EvidenceValue value={data.groundwater_stage_pct?.value} evidence={data.groundwater_stage_pct?.evidence ?? "unknown"} unit="%" missingLabel={t("status.unknown")} />}
                supportingText="CGWB stage of extraction for the district"
                className="h-full"
              />
              <StatTile
                label={t("public.waterStress")}
                value={<span className="inline-flex flex-wrap items-center gap-1.5"><span className="font-semibold text-ink">{data.water_stress?.label ?? t("status.unknown")}</span>{data.water_stress?.label && <EvidenceBadge evidence={data.water_stress.evidence} />}</span>}
                supportingText="WRI Aqueduct baseline water stress"
                className="h-full"
              />
              <StatTile
                label={t("public.population")}
                value={<EvidenceValue value={data.population?.value == null ? data.population?.value : Math.round(data.population.value)} evidence={data.population?.evidence ?? "unknown"} missingLabel={t("status.unknown")} />}
                supportingText={data.population?.year ? `WorldPop estimate, ${data.population.year}` : "WorldPop estimate"}
                className="h-full"
              />
            </div>
          </section>

          <section aria-labelledby="projects-title">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="projects-title" className="text-lg font-semibold text-ink">{t("public.projects")}</h2>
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
                      <Card className="h-full" title={project.name || "Project name not disclosed"} actions={<Chip>{STATUS_KEYS[status.label] ? t(STATUS_KEYS[status.label]) : status.label}</Chip>}>
                        {project.operator && <p className="-mt-2 mb-4 text-sm text-muted">{project.operator}</p>}
                        <div className="grid gap-3 sm:grid-cols-2">
                          <ProjectValue label={t("public.power")} value={project.it_mw} unit="MW" evidence={project.evidence} missingLabel={t("public.notDisclosed")} />
                          <ProjectValue label={t("public.jobs")} value={project.jobs} evidence={project.evidence} missingLabel={t("public.notDisclosed")} />
                          <ProjectValue label={t("public.investment")} value={project.investment_cr} unit="INR crore" evidence={project.evidence} missingLabel={project.investment_note ?? t("public.notDisclosed")} />
                          <ProjectValue label={t("public.waterUse")} value={project.site_water_mld} unit="MLD" evidence={project.site_water_mld == null ? "unknown" : "simulated"} missingLabel={t("public.notDisclosed")} />
                          <ProjectValue label={t("public.landUse")} value={project.campus_ha} unit="ha" evidence={project.campus_ha == null ? "unknown" : "simulated"} missingLabel={t("public.notDisclosed")} />
                        </div>
                        {project.conditions && project.conditions.length > 0 && (
                          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                            <h3 className="text-sm font-semibold text-ink">{t("public.conditions")}</h3>
                            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-ink">
                              {project.conditions.map((condition) => <li key={condition}>{condition}</li>)}
                            </ul>
                          </div>
                        )}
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
                            {t("public.waterEquivalent", { people: project.people_equivalent.toLocaleString() })}{" "}
                            <EvidenceBadge evidence={project.evidence} />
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
            <Card title={<span id="sources-title">{t("public.sources")}</span>}>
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

          <FeedbackForm key={districtId} district={data.district ?? data.name} />
        </motion.div>
      )}
    </div>
  );
}

function FeedbackForm({ district }: { district: string }) {
  const { t } = useLanguage();
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!message.trim()) return;
    setState("sending");
    try {
      await api.feedback(message.trim(), district);
      setState("sent");
      setMessage("");
    } catch {
      setState("failed");
    }
  };

  return (
    <section aria-label={t("public.feedback")}>
      <Card title={t("public.feedback")}>
        <form onSubmit={submit} className="space-y-3">
          <label htmlFor="public-feedback" className="block text-sm text-muted">{t("public.feedbackHint")}</label>
          <textarea
            id="public-feedback"
            required
            rows={3}
            maxLength={1000}
            value={message}
            onChange={(event) => { setMessage(event.target.value); setState("idle"); }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={state === "sending" || !message.trim()} className="min-h-10 rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60">
              {t("public.send")}
            </button>
            <Link to="/glossary" className="text-sm text-brand hover:underline">{t("nav.help")}</Link>
            <p role="status" className="text-sm">
              {state === "sent" && <span className="text-emerald-800">{t("public.thanks")}</span>}
              {state === "failed" && <span className="text-rose-700">{t("public.feedbackError")}</span>}
            </p>
          </div>
        </form>
      </Card>
    </section>
  );
}

function ResourceTile({ resource, data }: { resource: Resource; data: PublicView }) {
  const { t } = useLanguage();
  const item = data.resources[resource];
  const status: Status = item?.status ?? "unknown";
  const supportingText = item?.limit == null ? (
    "Limit not disclosed"
  ) : (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {t("public.limit")}: {item.limit.toLocaleString(undefined, { maximumFractionDigits: 2 })} {RESOURCE_UNITS[resource]}
      <EvidenceBadge evidence={item.evidence ?? "unknown"} />
    </span>
  );
  return (
    <StatTile
      label={t(`resource.${resource}`)}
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
