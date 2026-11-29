// Owner: Lingesh — land route guide (work split page 8, task 6).
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Card } from "../components/ui";

interface StepItem {
  step: number;
  title: string;
  detail: string;
  docs: string[];
  portalLabel?: string;
  portalUrl?: string;
}

const GOVT_STEPS: StepItem[] = [
  {
    step: 1,
    title: "Identify industrial park & vacant plot",
    detail:
      "Search notified TGIIC industrial parks (such as Chandanvelly, E-City Raviryala, or Maheshwaram) and India Industrial Land Bank (IILB) listings for contiguous industrial/IT-ITES parcels.",
    docs: ["Required acreage & contiguous layout", "Target MW & water demand estimate"],
    portalLabel: "TGIIC Official Portal",
    portalUrl: "https://tgiic.telangana.gov.in/",
  },
  {
    step: 2,
    title: "Submit online land allotment application & EMD",
    detail:
      "File the online allotment application on TGIIC / TG-iPASS with the applicant's profile, Detailed Project Report (DPR), utility load projections, and Earnest Money Deposit (EMD).",
    docs: ["Detailed Project Report (DPR)", "MOA / AOA or Incorporation Certificate", "IEM / Udyam Registration", "Plant & green-belt layout"],
    portalLabel: "Invest Telangana",
    portalUrl: "https://invest.telangana.gov.in/",
  },
  {
    step: 3,
    title: "Scrutiny & Provisional Allotment Letter",
    detail:
      "TGIIC scrutinizes project viability, environmental category, and employment potential. Upon committee approval, an Allotment Letter is issued specifying plot cost and payment schedule.",
    docs: ["Committee scrutiny clarifications", "Balance land cost payment schedule"],
  },
  {
    step: 4,
    title: "Lease/Sale deed & TG-iPASS single-window clearances",
    detail:
      "Execute the lease-cum-sale agreement, take physical possession, and apply via TG-iPASS for building approval (IALA/HMDA), TSPCB Consent to Establish, TSTRANSCO power sanction, and HMWSSB/water allocation.",
    docs: ["Executed Lease / Sale Deed", "TSPCB Consent to Establish (CTE)", "TSTRANSCO power feasibility", "Water allocation letter"],
    portalLabel: "TG-iPASS Single Window",
    portalUrl: "https://ipass.telangana.gov.in/",
  },
];

const PRIVATE_STEPS: StepItem[] = [
  {
    step: 1,
    title: "Verify zoning & master plan compatibility",
    detail:
      "Confirm that the private parcel falls under permitted Industrial, IT/ITES, or Multi-Use zones in the HMDA / DTCP Master Plan. Non-industrial agricultural or conservation zones cannot host a data centre without conversion.",
    docs: ["Survey number & village map", "HMDA / DTCP zoning extract"],
    portalLabel: "HMDA Official Portal",
    portalUrl: "https://www.hmda.gov.in/",
  },
  {
    step: 2,
    title: "Title search & encumbrance verification",
    detail:
      "Conduct a 30-year title and encumbrance check through Telangana Stamps & Registration records and revenue records to rule out disputes, assigned-land restrictions, or buffer-zone overlaps.",
    docs: ["Encumbrance Certificate (EC)", "Link documents & pattadar records", "FMB / survey sketch"],
    portalLabel: "Telangana Registration Portal",
    portalUrl: "https://registration.telangana.gov.in/",
  },
  {
    step: 3,
    title: "Commercial negotiation & NALA / CLU conversion",
    detail:
      "Negotiate sale or long-term lease terms with the landowner. If the parcel is agricultural, obtain Non-Agricultural Land Assessment (NALA) and Change of Land Use (CLU) before construction.",
    docs: ["Registered Agreement / Sale Deed", "NALA & Change of Land Use (CLU) order"],
    portalLabel: "India Industrial Land Bank (IILB)",
    portalUrl: "https://iis.ncog.gov.in/IndustrialLandBank/",
  },
  {
    step: 4,
    title: "TG-iPASS statutory & utility approvals",
    detail:
      "Submit the Common Application Form on TG-iPASS for industrial building permission, TSPCB environmental consent, TSTRANSCO substation connectivity, and local water / STP reclaimed-water tie-ups.",
    docs: ["TG-iPASS Common Application Form", "TSTRANSCO grid connectivity approval", "HMWSSB / STP treated-water agreement"],
    portalLabel: "TG-iPASS Single Window",
    portalUrl: "https://ipass.telangana.gov.in/",
  },
];

function StepFlow({ title, badge, accent, steps }: { title: string; badge: string; accent: string; steps: StepItem[] }) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${accent}`}>{badge}</span>
      </div>

      <ol className="relative space-y-5 border-l-2 border-brand/25 pl-5">
        {steps.map((s) => (
          <li key={s.step} className="relative">
            <span className="absolute -left-[29px] flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
              {s.step}
            </span>
            <h3 className="text-sm font-bold text-ink">{s.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">{s.detail}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {s.docs.map((d) => (
                <span key={d} className="rounded bg-gray-100 px-2 py-0.5 text-[11px] text-ink">
                  {d}
                </span>
              ))}
            </div>
            {s.portalUrl && (
              <a
                href={s.portalUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                {s.portalLabel} ↗
              </a>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}

export default function LandRoute() {
  const [params] = useSearchParams();
  const route = params.get("route");
  const [tab, setTab] = useState<"both" | "gov" | "private">(
    route === "government" ? "gov" : route === "private" ? "private" : "both",
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">How to secure the land</h1>
          <p className="text-sm text-muted">
            Two distinct legal routes in Telangana: government industrial allotment vs. private parcel acquisition.
            Links point only to official government portals.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/recommendations" className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-slate-50">
            Back to recommendations
          </Link>
          <Link to="/compare" className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95">
            Compare sites
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ["both", "Compare both routes"],
          ["gov", "Government land (TGIIC)"],
          ["private", "Private land"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-full border px-3.5 py-1 text-xs font-semibold transition ${
              tab === key
                ? "border-brand bg-brand text-white"
                : "border-slate-200 bg-white text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={`grid gap-5 ${tab === "both" ? "lg:grid-cols-2" : "grid-cols-1"}`}>
        {(tab === "both" || tab === "gov") && (
          <StepFlow
            title="Government Land Route"
            badge="Apply for allotment"
            accent="bg-brand-light text-brand"
            steps={GOVT_STEPS}
          />
        )}
        {(tab === "both" || tab === "private") && (
          <StepFlow
            title="Private Land Route"
            badge="Negotiate & verify title"
            accent="bg-amber-100 text-amber-900"
            steps={PRIVATE_STEPS}
          />
        )}
      </div>

      <Card className="bg-brand-light/40">
        <p className="text-xs leading-relaxed text-ink">
          <strong>Important:</strong> Showing a site as a &ldquo;lead&rdquo; in Zerova means it appears in public land
          portals or industrial park directories — not that a plot is currently vacant or cleared for construction.
          Always confirm parcel availability, utility headroom (TSTRANSCO / HMWSSB), and environmental consent via
          official portals before committing capital.
        </p>
      </Card>
    </div>
  );
}
