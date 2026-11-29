import TopicIcon, { topicFor, type Topic } from "../components/TopicIcon";
import PageHero, { type HeroFact } from "../components/PageHero";
import { AnimatePresence, motion } from "framer-motion";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { useLanguage } from "../lib/i18n";
import { useUser } from "../context/auth";
import { Card, Chip, EvidenceBadge, Skeleton, StatusBadge } from "../components/ui";
import { DISTRICT_FACTS, LIMIT_NOTE } from "../lib/districtMeasures";
import { CountUp, Meter, Ring, groundwaterClass } from "../components/viz";
import type { PublicView, Resource } from "../types";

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

const RESOURCE_TOPIC: Record<Resource, Topic> = { grid_mw: "power", freshwater_mld: "water", reclaimed_mld: "treated", land_ha: "land" };

/** The figures shown on the board. One that a district does not have is left out. */
function heroFacts(data: PublicView, groundwaterLabel: string): HeroFact[] {
  const stage = data.groundwater_stage_pct?.value ?? null;
  const people = data.population?.value ?? null;
  const facts: (HeroFact | null)[] = [
    stage === null ? null : { topic: "groundwater" as const, label: groundwaterLabel, value: `${stage}% · ${groundwaterClass(stage).label}`, colour: groundwaterClass(stage).colour },
    data.water_stress?.label ? { topic: "stress" as const, label: "Water stress", value: data.water_stress.label, colour: "#38bdf8" } : null,
    people === null ? null : { topic: "people" as const, label: "People (2025 estimate)", value: people.toLocaleString() },
    { topic: "datacentre" as const, label: "Data centre projects listed", value: data.projects.length, colour: "#fbbf24" },
  ];
  return facts.filter((fact): fact is HeroFact => fact !== null);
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
      <PageHero
        eyebrow={t("public.viewLabel")}
        title={t("public.heading", { district: data && isMatchingDistrict ? data.district ?? data.name : selectedDistrict?.district ?? "…" })}
        text={t("public.subheading")}
        facts={data && isMatchingDistrict ? heroFacts(data, t("public.groundwater")) : []}
        controls={
          <div className="inline-flex gap-1 rounded-lg border border-white/20 bg-black/30 p-1" role="group" aria-label="Language">
            {([["en", "English"], ["te", "తెలుగు"]] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                lang={id}
                aria-pressed={language === id}
                onClick={() => setLanguage(id)}
                className={`rounded-md px-3 py-1 text-sm font-semibold ${language === id ? "bg-lime-300 text-[#04210f]" : "text-[#ecfdf5] hover:bg-white/10"}`}
              >
                {label}
              </button>
            ))}
          </div>
        }
        side={
          <div>
            <label htmlFor="district-select" className="mb-1.5 block text-sm font-semibold text-[#ecfdf5]">{t("public.chooseDistrict")}</label>
            <select
              id="district-select"
              value={districtId}
              onChange={(event) => setDistrictId(event.target.value)}
              disabled={districtsLoading || districts.length === 0}
              className="min-h-11 w-full rounded-lg border border-lime-300/50 bg-white px-3 text-sm font-semibold text-ink shadow-sm outline-none focus:ring-2 focus:ring-lime-300 disabled:opacity-70"
            >
              {districts.length === 0 && <option value={districtId}>{districtsLoading ? "Loading districts…" : "Districts unavailable"}</option>}
              {districts.map((district) => (
                <option key={district.id} value={district.id}>{district.district}{district.pilot ? " · Pilot area" : ""}</option>
              ))}
            </select>
            {districtsError && <p className="mt-1 text-sm text-[#fecdd3]" role="alert">Could not load districts: {districtsError}</p>}
          </div>
        }
      />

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

          {data.pilot && <DistrictLimits data={data} districts={districts} onPick={setDistrictId} />}
          <DistrictContext data={data} />
          <OnTheGround regionId={data.region_id} />
          {!data.pilot && <DistrictLimits data={data} districts={districts} onPick={setDistrictId} />}
          <DataCentres key={`projects-${districtId}`} data={data} />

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

const heading = "text-lg font-semibold text-ink";
const panel = "zv-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
const number = (v: number, digits = 1) => v.toLocaleString(undefined, { maximumFractionDigits: digits });

/** How full each published district limit is, with a switch to see the effect of approvals made here. */
function DistrictLimits({ data, districts, onPick }: { data: PublicView; districts: DistrictOption[]; onPick: (id: string) => void }) {
  const { t } = useLanguage();
  const [without, setWithout] = useState(false);
  const resources = without && data.resources_before_approvals ? data.resources_before_approvals : data.resources;
  const keys = (Object.keys(RESOURCE_UNITS) as Resource[]).filter((key) => {
    const item = resources[key];
    return item && item.used !== null && item.limit !== null && item.limit > 0;
  });
  const approved = data.committed?.applications.length ?? 0;

  return (
    <section aria-labelledby="district-overview-title">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 id="district-overview-title" className={heading}>{t("public.overview")}</h2>
        {approved > 0 && data.resources_before_approvals && (
          <div role="group" aria-label="Compare before and after approvals" className="inline-flex rounded-full bg-slate-100 p-1 text-sm font-medium">
            {([[false, "With approvals"], [true, "Before approvals"]] as const).map(([value, label]) => (
              <button key={label} type="button" aria-pressed={without === value} onClick={() => setWithout(value)} className={`rounded-full px-3 py-1 ${without === value ? "bg-brand text-white" : "text-slate-600"}`}>{label}</button>
            ))}
          </div>
        )}
      </div>

      {!data.pilot && keys.length > 0 && (
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <strong>Estimated by Zerova, not official.</strong> We worked these out from public data and our own assumptions. Land capacity is not estimated.{" "}
          <Link to="/glossary" className="underline">Terms</Link>
        </p>
      )}
      {keys.length === 0 ? (
        <div className={panel}>
          <p className="text-sm text-ink">No capacity figure is available for this district. The pilot districts have simulated ones:</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {districts.filter((d) => d.pilot).map((d) => (
              <button key={d.id} type="button" onClick={() => onPick(d.id)} className="rounded-full border border-brand px-4 py-1.5 text-sm font-semibold text-brand hover:bg-brand-light">{d.district} →</button>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {keys.map((key, i) => {
            const item = resources[key];
            const ratio = (item.used as number) / (item.limit as number);
            return (
              <motion.div key={key} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} className={`${panel} flex flex-col items-center text-center`} data-limit={key}>
                <p className="flex items-center gap-2 text-sm font-semibold text-ink"><TopicIcon size="sm" topic={RESOURCE_TOPIC[key]} />{t(`resource.${key}`)}</p>
                {data.pilot ? (
                  <>
                    <div className="my-2"><Ring ratio={ratio} label={t(`resource.${key}`)} /></div>
                    <p className="text-sm text-ink"><strong>{number(item.used as number)}</strong> / {number(item.limit as number)} {RESOURCE_UNITS[key]}</p>
                  </>
                ) : (
                  // every estimate starts from the same assumed share in use, so the room left is what differs
                  <>
                    <p className="mt-3 text-3xl font-bold tabular-nums text-brand"><CountUp value={Math.max(0, (item.limit as number) - (item.used as number))} digits={2} /></p>
                    <p className="text-sm text-ink">{RESOURCE_UNITS[key]} spare</p>
                    <p className="mt-1 text-xs text-muted">of about {number(item.limit as number, 2)} {RESOURCE_UNITS[key]}</p>
                  </>
                )}
                <div className="mt-2 flex items-center gap-1.5">{data.pilot && <StatusBadge status={item.status} />}<EvidenceBadge evidence={item.evidence} /></div>
              </motion.div>
            );
          })}
        </div>
      )}
      {approved > 0 && data.committed && (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t("public.includes", { count: approved, grid: Number(data.committed.grid_mw.toFixed(1)), land: Number(data.committed.land_ha.toFixed(1)) })}
        </p>
      )}
    </section>
  );
}

/** Mapped power and water infrastructure, which every district has figures for. */
function OnTheGround({ regionId }: { regionId: string }) {
  const facts = DISTRICT_FACTS[regionId];
  if (!facts) return null;
  const published: string[] = [
    facts.groundwater_available_mld != null ? `Groundwater available for future use: ${facts.groundwater_available_mld.toLocaleString()} MLD (CGWB 2024; not an allotment).` : "",
    facts.vacant_plot_ha != null ? `Vacant TGIIC industrial plots: ${facts.vacant_plot_ha.toLocaleString()} ha in ${facts.vacant_plots} plots (TGIIC, checked 29 Nov 2026).` : "",
  ].filter(Boolean);
  const tiles: { label: string; value: number; note?: string }[] = [
    { label: "Substations", value: facts.substations, note: facts.max_kv ? `Up to ${facts.max_kv} kV` : undefined },
    { label: "Power plants", value: facts.power_plants },
    { label: "Reservoirs and lakes", value: facts.reservoirs },
    { label: "Sewage treatment plants", value: facts.stp },
  ];
  return (
    <section aria-label="Power and water on the ground">
      <h2 className={`${heading} mb-3`}>Power and water on the ground</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile, i) => (
          <motion.div key={tile.label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }} className={panel}>
            <div className="flex items-start justify-between gap-2">
              <p className="text-3xl font-bold tabular-nums text-brand"><CountUp value={tile.value} /></p>
              <TopicIcon topic={topicFor(tile.label)} />
            </div>
            <p className="mt-1 text-sm font-medium text-ink">{tile.label}</p>
            {tile.note && <p className="text-xs text-muted">{tile.note}</p>}
          </motion.div>
        ))}
      </div>
      {published.length > 0 && (
        <ul className={`${panel} mt-3 space-y-1 text-sm text-ink`}>{published.map((line) => <li key={line}>{line}</li>)}</ul>
      )}
      <p className="mt-2 text-xs text-muted">Counted from OpenStreetMap across {Math.round(facts.area_km2).toLocaleString()} km². A zero means none is mapped, not that none exists, and none of this shows spare capacity. <Link to="/map" className="font-semibold text-brand hover:underline">See them on the 3D map →</Link></p>
    </section>
  );
}

/** Water and people. A figure that does not exist for the district is left out. */
function DistrictContext({ data }: { data: PublicView }) {
  const { t } = useLanguage();
  const stage = data.groundwater_stage_pct?.value ?? null;
  const people = data.population?.value ?? null;
  const stress = data.water_stress;
  if (stage === null && people === null && !stress?.label) return null;
  const groundwater = stage === null ? null : groundwaterClass(stage);

  return (
    <section aria-label="Water and people" className="grid gap-3 md:grid-cols-3">
      {stage !== null && groundwater && (
        <div className={panel}>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink"><TopicIcon size="sm" topic="groundwater" />{t("public.groundwater")}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-ink"><CountUp value={stage} digits={1} />%</p>
          <p className="mb-2 text-sm font-semibold" style={{ color: groundwater.colour }}>{groundwater.label}</p>
          <Meter value={stage} max={Math.max(120, stage)} colour={groundwater.colour} marks={[70, 90, 100]} />
          <p className="mt-2 text-xs text-muted">Share of the yearly recharge that is pumped out. CGWB: safe up to 70%, over-exploited above 100%. <EvidenceBadge evidence={data.groundwater_stage_pct!.evidence} /></p>
        </div>
      )}
      {stress?.label && (
        <div className={panel}>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink"><TopicIcon size="sm" topic="stress" />{t("public.waterStress")}</p>
          <p className="mt-1 text-xl font-bold text-ink">{stress.label}</p>
          {typeof stress.category === "number" && stress.category >= 0 && (
            <div className="mt-3 flex gap-1" aria-hidden="true">
              {["#1fa866", "#9ccc3c", "#e8c20c", "#f2873d", "#e5484d"].map((colour, i) => (
                <motion.div key={colour} className="h-3 flex-1 rounded-full" style={{ background: colour }} initial={{ opacity: 0.15 }} animate={{ opacity: i <= stress.category! ? 1 : 0.18 }} transition={{ delay: i * 0.12 }} />
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-muted">WRI Aqueduct: how much of the available water is already taken. <EvidenceBadge evidence={stress.evidence} /></p>
        </div>
      )}
      {people !== null && (
        <div className={panel}>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink"><TopicIcon size="sm" topic="people" />{t("public.population")}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-ink"><CountUp value={Math.round(people)} /></p>
          <p className="mt-2 text-xs text-muted">WorldPop estimate{data.population?.year ? `, ${data.population.year}` : ""}. <EvidenceBadge evidence={data.population!.evidence} /></p>
        </div>
      )}
    </section>
  );
}

const STAGES = ["Announced", "Under review", "Approved", "Under construction", "Operational"];
const stageOf = (label: string) => (label === "Proposed" ? "Under review" : label === "Approved with conditions" ? "Approved" : label);

/** The district's data centres: filter by stage, open one for what is published about it. */
function DataCentres({ data }: { data: PublicView }) {
  const { t } = useLanguage();
  const [stage, setStage] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const projects = data.projects.map((project, index) => ({ project, id: `${project.name}-${index}`, status: displayStatus(project.status) }));
  const counts = STAGES.map((name) => ({ name, count: projects.filter((p) => stageOf(p.status.label) === name).length }));
  const shown = projects.filter((p) => stage === null || stageOf(p.status.label) === stage);
  const stageName = (name: string) => (STATUS_KEYS[name] ? t(STATUS_KEYS[name]) : name);

  return (
    <section aria-labelledby="projects-title">
      <h2 id="projects-title" className={heading}>{t("public.projects")}</h2>
      {projects.length === 0 ? (
        <div className={`${panel} mt-3`}>
          <p className="text-sm font-medium text-ink">No project updates are available for this district.</p>
          <p className="mt-1 text-sm text-muted">This does not confirm that no projects exist; the current public data contains no project records here.</p>
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">Tap a stage to filter, and a project to see what is published about it.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" role="group" aria-label="Filter by stage">
            {[{ name: null as string | null, count: projects.length }, ...counts].map((item) => (
              <button key={item.name ?? "all"} type="button" aria-pressed={stage === item.name} disabled={item.count === 0} onClick={() => setStage(item.name)} className={`rounded-xl border px-3 py-2 text-left transition ${stage === item.name ? "border-brand bg-brand text-white shadow-md" : "border-slate-200 bg-white text-ink hover:border-brand disabled:opacity-45"}`}>
                <span className="block text-2xl font-bold tabular-nums">{item.count}</span>
                <span className="block text-xs font-medium">{item.name ? stageName(item.name) : "All"}</span>
              </button>
            ))}
          </div>
          <motion.ul layout className="mt-3 grid items-start gap-3 md:grid-cols-2">
            <AnimatePresence mode="popLayout">
              {shown.map(({ project, id, status }) => (
                <ProjectCard key={id} project={project} status={status} open={open === id} onToggle={() => setOpen(open === id ? null : id)} />
              ))}
            </AnimatePresence>
          </motion.ul>
        </>
      )}
    </section>
  );
}

function ProjectCard({ project, status, open, onToggle }: {
  project: PublicView["projects"][number];
  status: { label: string; explanation: string };
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useLanguage();
  // only what has actually been published or calculated is shown
  const facts = ([
    [t("public.power"), project.it_mw, "MW"],
    [t("public.jobs"), project.jobs, ""],
    [t("public.investment"), project.investment_cr, "INR crore"],
    [t("public.waterUse"), project.site_water_mld, "MLD"],
    [t("public.landUse"), project.campus_ha, "ha"],
  ] as const).filter((fact) => typeof fact[1] === "number");
  const current = STAGES.indexOf(stageOf(status.label));

  return (
    <motion.li layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} className={`${panel} list-none`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start justify-between gap-3 text-left">
        <span className="min-w-0">
          <span className="block font-semibold text-ink">{project.name || "Unnamed project"}</span>
          {project.operator && <span className="block text-sm text-muted">{project.operator}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2"><Chip>{STATUS_KEYS[status.label] ? t(STATUS_KEYS[status.label]) : status.label}</Chip><span aria-hidden="true" className={`text-brand transition-transform ${open ? "rotate-180" : ""}`}>▾</span></span>
      </button>
      {current >= 0 && (
        <div className="mt-3 flex gap-1" aria-label={`Stage ${current + 1} of ${STAGES.length}`}>
          {STAGES.map((name, i) => <motion.div key={name} title={name} className={`h-1.5 flex-1 rounded-full ${i <= current ? "bg-brand" : "bg-slate-200"}`} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} style={{ originX: 0 }} transition={{ delay: i * 0.08 }} />)}
        </div>
      )}
      {facts.length > 0 && (
        <dl className="mt-3 flex flex-wrap gap-2">
          {facts.map(([label, value, unit]) => (
            <div key={label} className="rounded-lg bg-slate-50 px-3 py-1.5">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-sm font-semibold tabular-nums text-ink">{number(value as number, 2)} {unit}</dd>
            </div>
          ))}
        </dl>
      )}
      {typeof project.people_equivalent === "number" && (
        <p className="mt-2 text-sm text-ink">{t("public.waterEquivalent", { people: project.people_equivalent.toLocaleString() })}</p>
      )}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <p className="mt-3 text-sm leading-6 text-ink">{status.explanation}</p>
            {project.investment_note && <p className="mt-2 text-sm text-ink">{project.investment_note}</p>}
            {project.conditions && project.conditions.length > 0 && (
              <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <h3 className="text-sm font-semibold text-ink">{t("public.conditions")}</h3>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink">{project.conditions.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>Record evidence</span><EvidenceBadge evidence={project.evidence ?? "unknown"} />
              {project.source_url && <a href={project.source_url} target="_blank" rel="noreferrer" className="font-semibold text-brand underline">Source ↗</a>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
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
