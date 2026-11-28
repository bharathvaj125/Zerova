import { AnimatePresence, motion } from "framer-motion";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, USE_MOCK } from "../api/client";
import { Card, Chip, Stepper } from "../components/ui";
import { useApi } from "../hooks/useApi";
import { loadRequirements, saveRequirements } from "../lib/requirements";
import type { Cooling, DcType, Requirements } from "../types";

interface RegionOption {
  id: string;
  name: string;
  district: string;
  pilot: boolean;
}

type ChoiceOption<Value extends string> = {
  value: Value;
  label: string;
  description?: string;
};

const STEPS = [
  { label: "Region" },
  { label: "Land" },
  { label: "Power" },
  { label: "Water" },
  { label: "Type & cooling" },
  { label: "Review" },
];

const TENURE_OPTIONS: ChoiceOption<"buy" | "lease" | "either">[] = [
  { value: "buy", label: "Buy", description: "Purchase the site" },
  { value: "lease", label: "Lease", description: "Lease the site" },
  { value: "either", label: "Buy or lease", description: "Open to both" },
];

const TENURE_LABELS: Record<"buy" | "lease" | "either", string> = { buy: "Buy", lease: "Lease", either: "Buy or lease" };

/** Choosing this searches every district and ranks the best sites anywhere in the state. */
const ANY_REGION = "all";
const LATEST_DATE = "2055-12-31"; // the end of the impact timeline

/** Today's date as the visitor's calendar shows it (not UTC). */
function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const WATER_OPTIONS: ChoiceOption<NonNullable<Requirements["water_source"]>>[] = [
  { value: "any", label: "No preference", description: "Consider any source" },
  { value: "freshwater", label: "Freshwater", description: "Municipal or other freshwater" },
  { value: "treated", label: "Treated water", description: "Reclaimed or treated supply" },
  { value: "mixed", label: "Mixed sources", description: "A combination of sources" },
];

const DC_TYPE_OPTIONS: ChoiceOption<DcType>[] = [
  { value: "ai", label: "AI / GPU", description: "Accelerated computing" },
  { value: "cloud", label: "Cloud / Hyperscale", description: "Large-scale cloud services" },
  { value: "enterprise", label: "Enterprise", description: "Business workloads" },
  { value: "edge", label: "Edge", description: "Distributed, low-latency workloads" },
];

const COOLING_OPTIONS: ChoiceOption<Cooling>[] = [
  { value: "air", label: "Air Dry", description: "Air-based cooling" },
  { value: "evaporative", label: "Evaporative", description: "Evaporative cooling" },
  { value: "hybrid", label: "Hybrid", description: "Combined cooling approach" },
  { value: "liquid", label: "Liquid Closed Loop", description: "Closed-loop liquid cooling" },
];

const INPUT_CLASS = "mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-ink shadow-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";
const ERROR_CLASS = "mt-1.5 text-sm text-rose-700";

function ChoiceGroup<Value extends string>({
  name,
  legend,
  value,
  options,
  onChange,
  error,
  columns = 2,
}: {
  name: string;
  legend: string;
  value: Value | undefined;
  options: ChoiceOption<Value>[];
  onChange: (value: Value) => void;
  error?: string;
  columns?: 2 | 3 | 4;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-ink">{legend}</legend>
      <div className={`mt-3 grid gap-2 ${columns === 4 ? "sm:grid-cols-2 xl:grid-cols-4" : columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex min-h-[72px] cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors hover:border-brand/50 ${value === option.value ? "border-brand bg-brand-light/70" : "border-slate-200 bg-white"}`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="mt-1 h-4 w-4 accent-[#0f7a4f]"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink">{option.label}</span>
              {option.description && <span className="mt-1 block text-xs leading-5 text-muted">{option.description}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && <p className={ERROR_CLASS} role="alert">{error}</p>}
    </fieldset>
  );
}

function validateStep(step: number, requirements: Requirements, availabilityDate: string): Record<string, string> {
  const errors: Record<string, string> = {};
  if (step === 0 && !requirements.region) errors.region = "Choose a district, or search all of Telangana.";
  if (step === 1) {
    if (!requirements.min_acres || requirements.min_acres <= 0) errors.min_acres = "Enter a land area greater than zero acres.";
    if (!requirements.max_price_cr || requirements.max_price_cr <= 0) errors.max_price_cr = "Enter a budget greater than zero.";
    if (!requirements.tenure) errors.tenure = "Choose buy, lease, or both.";
  }
  if (step === 2) {
    if (!requirements.it_mw || requirements.it_mw <= 0) errors.it_mw = "Enter a power capacity greater than zero MW.";
    if (!availabilityDate) errors.availabilityDate = "Choose when the site needs to be available.";
    else if (availabilityDate < today()) errors.availabilityDate = "That date has passed. Choose today or a later date.";
    else if (availabilityDate > LATEST_DATE) errors.availabilityDate = "Choose a date up to 2055.";
  }
  if (step === 3) {
    if (!requirements.water_mld || requirements.water_mld <= 0) errors.water_mld = "Enter a water requirement greater than zero MLD.";
    if (!requirements.water_source) errors.water_source = "Choose a preferred water source.";
  }
  if (step === 4) {
    if (!requirements.dc_type) errors.dc_type = "Choose a data centre type.";
    if (!requirements.cooling) errors.cooling = "Choose a cooling preference.";
  }
  return errors;
}

function formatNumber(value: number | null | undefined, unit: string) {
  return value == null ? "Not provided" : `${value.toLocaleString()} ${unit}`;
}

export default function CompanyWizard() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [requirements, setRequirements] = useState<Requirements>(() => {
    const saved = loadRequirements();
    return saved ? { ...saved, region: saved.region ?? ANY_REGION } : {};
  });
  const [availabilityDate, setAvailabilityDate] = useState(() => {
    const saved = loadRequirements()?.available_from ?? "";
    return saved >= today() ? saved : "";
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { data: rawRegions, error: regionLoadError, loading: regionsLoading } = useApi(() => api.regions());

  const regions: RegionOption[] = (rawRegions ?? []).flatMap((record) => {
    const id = typeof record.id === "string" ? record.id : "";
    const name = typeof record.name === "string" ? record.name : "";
    const district = typeof record.district === "string" ? record.district : "";
    if (!id || !district) return [];
    return [{ id, name, district, pilot: record.pilot === true }];
  });

  const updateRequirement = <Key extends keyof Requirements>(key: Key, value: Requirements[Key]) => {
    setRequirements((current) => ({ ...current, [key]: value }));
    setErrors({});
  };

  const goToStep = (nextStep: number) => {
    setStep(Math.max(0, Math.min(STEPS.length - 1, nextStep)));
    setErrors({});
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateStep(step, requirements, availabilityDate);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (step < STEPS.length - 1) {
      goToStep(step + 1);
      return;
    }

    // every earlier step is checked again, so a saved or edited value cannot slip through
    for (let earlier = 0; earlier < STEPS.length - 1; earlier += 1) {
      const problems = validateStep(earlier, requirements, availabilityDate);
      if (Object.keys(problems).length > 0) {
        setStep(earlier);
        setErrors(problems);
        return;
      }
    }

    const year = Number(availabilityDate.slice(0, 4));
    const submitted: Requirements = {
      ...requirements,
      region: requirements.region === ANY_REGION ? null : requirements.region,
      start_year: Math.min(2055, Math.max(2026, year)),
      available_from: availabilityDate,
    };
    saveRequirements(submitted);
    navigate("/recommendations", { state: submitted });
  };

  const selectedRegion = regions.find((region) => region.id === requirements.region);
  const progress = ((step + 1) / STEPS.length) * 100;

  return (
    <div className="mx-auto w-full max-w-5xl pb-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand">Company workspace</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">What does your data centre need?</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted sm:text-base">Share your project requirements to explore candidate sites and resource context.</p>
        </div>
        <Chip>{`STEP ${step + 1} OF ${STEPS.length}`}</Chip>
      </div>

      <Card className="mb-5 overflow-hidden p-4 sm:p-6">
        <Stepper steps={STEPS} activeStep={step} className="mb-3" />
        <div
          className="h-1.5 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-label="Wizard progress"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
          aria-valuetext={`Step ${step + 1} of ${STEPS.length}`}
        >
          <motion.div
            className="h-full rounded-full bg-brand"
            initial={false}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.35, ease: "easeInOut" }}
          />
        </div>
        <p className="mt-2 text-right text-xs text-muted" aria-live="polite">Step {step + 1} of {STEPS.length}</p>
      </Card>

      {USE_MOCK && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Demo mode is active. Region choices and recommendations use the project mock data.
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <Card className="p-4 sm:p-7">
          <AnimatePresence mode="wait" initial={false}>
            <motion.section
              key={step}
              aria-labelledby="wizard-step-title"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18 }}
            >
              <div className="mb-6">
                <p className="text-xs font-bold uppercase tracking-wider text-brand">Step {step + 1}</p>
                <h2 id="wizard-step-title" className="mt-1 text-xl font-semibold text-ink sm:text-2xl">
                  {[
                    "Choose a region",
                    "Set your land requirements",
                    "Define power capacity",
                    "Set water requirements",
                    "Choose facility and cooling",
                    "Review your requirements",
                  ][step]}
                </h2>
              </div>

              {step === 0 && (
                <div className="max-w-xl">
                  <label htmlFor="region" className="block text-sm font-semibold text-ink">Region or district</label>
                  <p className="mt-1 text-sm text-muted">Choose a district, or search the whole state. If a district has no suitable listed site, the nearest alternatives are suggested.</p>
                  <select
                    id="region"
                    value={requirements.region ?? ""}
                    onChange={(event) => updateRequirement("region", event.target.value || undefined)}
                    className={INPUT_CLASS}
                    aria-invalid={Boolean(errors.region)}
                    aria-describedby={errors.region ? "region-error" : undefined}
                    disabled={regionsLoading || Boolean(regionLoadError)}
                  >
                    <option value="">{regionsLoading ? "Loading regions…" : "Select a region or district"}</option>
                    {!regionsLoading && <option value={ANY_REGION}>All of Telangana (suggest the best)</option>}
                    {regions.map((region) => (
                      <option key={region.id} value={region.id}>
                        {region.district}{region.pilot ? " · Pilot area" : ""}{region.name && region.name !== region.district ? ` · ${region.name}` : ""}
                      </option>
                    ))}
                  </select>
                  {errors.region && <p id="region-error" className={ERROR_CLASS} role="alert">{errors.region}</p>}
                  {regionLoadError && <p className={ERROR_CLASS} role="alert">Could not load regions: {regionLoadError}</p>}
                  {!regionsLoading && !regionLoadError && regions.length === 0 && <p className={ERROR_CLASS} role="alert">No regions are available right now.</p>}
                </div>
              )}

              {step === 1 && (
                <div className="space-y-6">
                  <div className="grid gap-5 md:grid-cols-2">
                    <div>
                      <label htmlFor="land-area" className="block text-sm font-semibold text-ink">Required land area <span className="font-normal text-muted">(acres)</span></label>
                      <input id="land-area" type="number" min="0.1" step="0.1" inputMode="decimal" value={requirements.min_acres ?? ""} onChange={(event) => updateRequirement("min_acres", event.target.value ? Number(event.target.value) : undefined)} className={INPUT_CLASS} aria-invalid={Boolean(errors.min_acres)} aria-describedby={errors.min_acres ? "land-area-error" : undefined} />
                      {errors.min_acres && <p id="land-area-error" className={ERROR_CLASS} role="alert">{errors.min_acres}</p>}
                    </div>
                    <div>
                      <label htmlFor="budget" className="block text-sm font-semibold text-ink">Budget <span className="font-normal text-muted">(INR crore)</span></label>
                      <input id="budget" type="number" min="0.1" step="0.1" inputMode="decimal" value={requirements.max_price_cr ?? ""} onChange={(event) => updateRequirement("max_price_cr", event.target.value ? Number(event.target.value) : undefined)} className={INPUT_CLASS} aria-invalid={Boolean(errors.max_price_cr)} aria-describedby={errors.max_price_cr ? "budget-error" : undefined} />
                      {errors.max_price_cr && <p id="budget-error" className={ERROR_CLASS} role="alert">{errors.max_price_cr}</p>}
                    </div>
                  </div>
                  <ChoiceGroup
                    name="tenure"
                    legend="Land preference"
                    value={requirements.tenure}
                    options={TENURE_OPTIONS}
                    onChange={(value) => updateRequirement("tenure", value)}
                    error={errors.tenure}
                    columns={3}
                  />
                </div>
              )}

              {step === 2 && (
                <div className="grid max-w-2xl gap-5 md:grid-cols-2">
                  <div>
                    <label htmlFor="power-capacity" className="block text-sm font-semibold text-ink">Required IT load <span className="font-normal text-muted">(MW)</span></label>
                    <input id="power-capacity" type="number" min="0.1" step="0.1" inputMode="decimal" value={requirements.it_mw ?? ""} onChange={(event) => updateRequirement("it_mw", event.target.value ? Number(event.target.value) : undefined)} className={INPUT_CLASS} aria-invalid={Boolean(errors.it_mw)} aria-describedby={errors.it_mw ? "power-error" : undefined} />
                    {errors.it_mw && <p id="power-error" className={ERROR_CLASS} role="alert">{errors.it_mw}</p>}
                  </div>
                  <div>
                    <label htmlFor="availability-date" className="block text-sm font-semibold text-ink">Required availability date</label>
                    <input id="availability-date" type="date" min={today()} max={LATEST_DATE} value={availabilityDate} onChange={(event) => { setAvailabilityDate(event.target.value); setErrors({}); }} className={INPUT_CLASS} aria-invalid={Boolean(errors.availabilityDate)} aria-describedby={errors.availabilityDate ? "availability-error" : "availability-hint"} />
                    {errors.availabilityDate && <p id="availability-error" className={ERROR_CLASS} role="alert">{errors.availabilityDate}</p>}
                    <p id="availability-hint" className="mt-1.5 text-xs leading-5 text-muted">Today or later. The year becomes the project start year in the impact timeline.</p>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-6">
                  <div className="max-w-sm">
                    <label htmlFor="water-quantity" className="block text-sm font-semibold text-ink">Required water quantity <span className="font-normal text-muted">(MLD)</span></label>
                    <input id="water-quantity" type="number" min="0.1" step="0.1" inputMode="decimal" value={requirements.water_mld ?? ""} onChange={(event) => updateRequirement("water_mld", event.target.value ? Number(event.target.value) : undefined)} className={INPUT_CLASS} aria-invalid={Boolean(errors.water_mld)} aria-describedby={errors.water_mld ? "water-error" : undefined} />
                    {errors.water_mld && <p id="water-error" className={ERROR_CLASS} role="alert">{errors.water_mld}</p>}
                  </div>
                  <ChoiceGroup
                    name="water-source"
                    legend="Preferred water source"
                    value={requirements.water_source}
                    options={WATER_OPTIONS}
                    onChange={(value) => updateRequirement("water_source", value)}
                    error={errors.water_source}
                    columns={4}
                  />
                </div>
              )}

              {step === 4 && (
                <div className="space-y-7">
                  <ChoiceGroup
                    name="dc-type"
                    legend="Data centre type"
                    value={requirements.dc_type}
                    options={DC_TYPE_OPTIONS}
                    onChange={(value) => updateRequirement("dc_type", value)}
                    error={errors.dc_type}
                    columns={4}
                  />
                  <ChoiceGroup
                    name="cooling"
                    legend="Cooling preference"
                    value={requirements.cooling}
                    options={COOLING_OPTIONS}
                    onChange={(value) => updateRequirement("cooling", value)}
                    error={errors.cooling}
                    columns={4}
                  />
                </div>
              )}

              {step === 5 && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Chip>{selectedRegion?.district ?? (requirements.region === ANY_REGION ? "All of Telangana" : "Region not selected")}</Chip>
                    {selectedRegion?.pilot && <Chip>Pilot area</Chip>}
                  </div>
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    <ReviewSection title="Region" onEdit={() => goToStep(0)}>
                      <ReviewRow label="Region / district" value={selectedRegion ? `${selectedRegion.district}${selectedRegion.name && selectedRegion.name !== selectedRegion.district ? ` · ${selectedRegion.name}` : ""}` : requirements.region === ANY_REGION ? "All of Telangana" : "Not provided"} />
                    </ReviewSection>
                    <ReviewSection title="Land" onEdit={() => goToStep(1)}>
                      <ReviewRow label="Required area" value={formatNumber(requirements.min_acres, "acres")} />
                      <ReviewRow label="Budget" value={formatNumber(requirements.max_price_cr, "INR crore")} />
                      <ReviewRow label="Preference" value={requirements.tenure ? TENURE_LABELS[requirements.tenure] : "Not provided"} />
                    </ReviewSection>
                    <ReviewSection title="Power" onEdit={() => goToStep(2)}>
                      <ReviewRow label="Capacity" value={formatNumber(requirements.it_mw, "MW")} />
                      <ReviewRow label="Availability date" value={availabilityDate || "Not provided"} />
                    </ReviewSection>
                    <ReviewSection title="Water" onEdit={() => goToStep(3)}>
                      <ReviewRow label="Required quantity" value={formatNumber(requirements.water_mld, "MLD")} />
                      <ReviewRow label="Preferred source" value={WATER_OPTIONS.find((option) => option.value === requirements.water_source)?.label ?? "Not provided"} />
                    </ReviewSection>
                    <ReviewSection title="Data centre" onEdit={() => goToStep(4)}>
                      <ReviewRow label="Type" value={DC_TYPE_OPTIONS.find((option) => option.value === requirements.dc_type)?.label ?? "Not provided"} />
                      <ReviewRow label="Cooling" value={COOLING_OPTIONS.find((option) => option.value === requirements.cooling)?.label ?? "Not provided"} />
                    </ReviewSection>
                  </div>
                  <p className="text-xs leading-5 text-muted">Recommendations use these requirements. The availability year becomes the project start year. No source publishes buy or lease terms, so confirm them with the land provider.</p>
                </div>
              )}
            </motion.section>
          </AnimatePresence>

          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => goToStep(step - 1)}
              disabled={step === 0}
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-ink transition-colors hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span aria-hidden="true" className="mr-2">←</span> Back
            </button>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {step === STEPS.length - 1 ? "Find recommendations" : "Continue"}
              <span aria-hidden="true" className="ml-2">→</span>
            </button>
          </div>
        </Card>
      </form>
    </div>
  );
}

function ReviewSection({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:px-5">
      <div className="flex shrink-0 items-center justify-between gap-3 sm:w-40">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        <button type="button" onClick={onEdit} className="text-xs font-semibold text-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Change</button>
      </div>
      <div className="min-w-0 flex-1 space-y-2">{children}</div>
    </section>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
      <span className="text-muted">{label}</span>
      <span className="font-medium text-ink">{value}</span>
    </div>
  );
}
