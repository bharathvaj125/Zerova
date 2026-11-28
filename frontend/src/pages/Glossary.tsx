// Owner: Lingesh — glossary, help, FAQ and public feedback (work split page 8, tasks 8 & 11).
import { useMemo, useState } from "react";
import { api } from "../api/client";
import { Card } from "../components/ui";

interface TermItem {
  term: string;
  category: "Energy & Carbon" | "Water" | "Land & Policy" | "Modelling";
  plain: string;
}

const TERMS: TermItem[] = [
  {
    term: "PUE (Power Usage Effectiveness)",
    category: "Energy & Carbon",
    plain: "Total facility power divided by IT equipment power. A PUE of 1.40 means 40% extra electricity goes to cooling, lighting, and power losses.",
  },
  {
    term: "WUE (Water Usage Effectiveness)",
    category: "Water",
    plain: "Litres of water used on-site per kilowatt-hour (kWh) of IT energy. Evaporative cooling uses much more water (≈1.8 L/kWh) than closed-loop liquid cooling (≈0.1 L/kWh).",
  },
  {
    term: "IT MW vs Peak Facility MW",
    category: "Energy & Carbon",
    plain: "IT MW is the power delivered to servers; Peak Facility MW multiplies IT MW by peak PUE (e.g., 50 MW IT × 1.4 = 70 MW peak) to size grid substations.",
  },
  {
    term: "Headroom",
    category: "Modelling",
    plain: "How much usable grid power, water, or industrial land remains in a service area before existing + committed + proposed demand hits 100% of the limit.",
  },
  {
    term: "Grid Carbon Factor (0.675 t CO₂/MWh)",
    category: "Energy & Carbon",
    plain: "The CEA v22 (FY2025–26) weighted average CO₂ emitted per MWh of Indian grid electricity.",
  },
  {
    term: "Groundwater Categories (CGWB)",
    category: "Water",
    plain: "Safe (≤70% of annual extractable groundwater pumped), Semi-critical (70–90%), Critical (90–100%), and Over-exploited (>100%). Critical/over-exploited blocks should avoid borewells.",
  },
  {
    term: "Treated / Reclaimed Water (STP)",
    category: "Water",
    plain: "Treated wastewater from a Sewage Treatment Plant (such as HMWSSB STPs) reused for data centre cooling instead of drinking-grade freshwater.",
  },
  {
    term: "TGIIC & TG-iPASS",
    category: "Land & Policy",
    plain: "Telangana Industrial Infrastructure Corporation (land allotment in industrial parks) and Telangana Industrial Project Approval System (single-window clearances).",
  },
  {
    term: "Evidence Badges",
    category: "Modelling",
    plain: "Every number is tagged Reported, Estimated, Assumed, Simulated, or Unknown. Unknown stays Unknown — never replaced with zero.",
  },
  {
    term: "Person-Equivalent Water (135 L/day)",
    category: "Water",
    plain: "An illustrative volume comparison dividing daily site water (litres/day) by 135 L/person/day. It shows scale, not a literal transfer from households.",
  },
  {
    term: "Monte Carlo Bands (P10 / P50 / P90)",
    category: "Modelling",
    plain: "5,000 seeded samples that vary utilisation, PUE and WUE by ±10%. P10 and P90 mark the lower and upper edge of the band; P50 is the middle. Low, base and high growth are separate scenarios. A sensitivity check, not a forecast.",
  },
];

const FAQS: [string, string][] = [
  [
    "Why not just ask ChatGPT or an AI search tool?",
    "Zerova gives a repeatable calculation with listed sources, a shared ledger of approved demand and comparable reports. The engine does all the maths; the AI, when switched on, is instructed to explain using only the engine's numbers.",
  ],
  [
    "Does GIS proximity to a substation or reservoir guarantee capacity?",
    "No. Public data shows that infrastructure is nearby, not that capacity is allocated. Zerova marks unconfirmed capacity as 'to confirm with TSTRANSCO / HMWSSB'.",
  ],
  [
    "Why does a rejected site get 'Approve with conditions' after switching to treated wastewater?",
    "When freshwater pressure exceeds 100% (e.g., 113.4%, score 10), switching cooling to 100% treated wastewater removes the freshwater breach. Rejection comes from any resource reaching 100% of its limit (or zoning that is not permitted), not from a score cut-off. The treated-water supply, quality and pipeline still have to be confirmed.",
  ],
  [
    "Why are some jobs or investment numbers shown as 'Not disclosed'?",
    "Operators do not always publish site-level headcount or capex. Zerova never invents local jobs or tax benefits.",
  ],
];

export default function Glossary() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [fbDistrict, setFbDistrict] = useState("");
  const [fbMsg, setFbMsg] = useState("");
  const [fbSent, setFbSent] = useState(false);
  const [fbSending, setFbSending] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TERMS.filter((t) => {
      if (category !== "All" && t.category !== category) return false;
      if (!q) return true;
      return t.term.toLowerCase().includes(q) || t.plain.toLowerCase().includes(q);
    });
  }, [query, category]);

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbMsg.trim()) return;
    setFbSending(true);
    try {
      await api.feedback(fbMsg.trim(), fbDistrict.trim() || undefined);
      setFbSent(true);
      setFbMsg("");
    } catch {
      window.alert("Your note could not be sent. Please try again.");
    } finally {
      setFbSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-ink">Glossary, FAQ &amp; corrections</h1>
        <p className="text-sm text-muted">
          Plain-language definitions for energy, water, land, and modelling terms used across Zerova.
        </p>
      </div>

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {["All", "Energy & Carbon", "Water", "Land & Policy", "Modelling"].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  category === cat
                    ? "border-brand bg-brand text-white"
                    : "border-slate-200 bg-white text-muted hover:text-ink"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search terms (e.g. PUE, STP, headroom)…"
            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-brand sm:w-72"
          />
        </div>

        <dl className="mt-4 grid gap-3 md:grid-cols-2">
          {filtered.map((item) => (
            <div key={item.term} className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-sm font-bold text-ink">{item.term}</dt>
                <span className="rounded bg-brand-light px-2 py-0.5 text-[10px] font-semibold text-brand">
                  {item.category}
                </span>
              </div>
              <dd className="mt-1.5 text-xs leading-relaxed text-muted">{item.plain}</dd>
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="col-span-2 py-6 text-center text-sm text-muted">No matching glossary terms.</p>
          )}
        </dl>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Frequently Asked Questions">
          <div className="space-y-3">
            {FAQS.map(([q, a]) => (
              <details key={q} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <summary className="cursor-pointer font-semibold text-ink">{q}</summary>
                <p className="mt-2 leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </Card>

        <Card title="Submit a data correction or local feedback">
          {fbSent ? (
            <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-xs text-green-900">
              <p className="font-semibold">Thank you — your feedback has been recorded.</p>
              <p className="mt-1 text-green-800">
                Local corrections help keep district water, land, and jobs disclosures accurate.
              </p>
              <button
                type="button"
                onClick={() => setFbSent(false)}
                className="mt-3 rounded bg-brand px-3 py-1 text-xs font-semibold text-white"
              >
                Submit another note
              </button>
            </div>
          ) : (
            <form onSubmit={submitFeedback} className="space-y-3 text-xs">
              <p className="text-muted">
                Spot an outdated facility status, missing local job disclosure, or water constraint? Send a note for review.
              </p>
              <label className="block">
                <span className="mb-1 block font-medium text-ink">District / Area (optional)</span>
                <input
                  type="text"
                  value={fbDistrict}
                  onChange={(e) => setFbDistrict(e.target.value)}
                  placeholder="e.g. Ranga Reddy / Chandanvelly"
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-brand"
                />
              </label>
              <label className="block">
                <span className="mb-1 block font-medium text-ink">Correction or comment</span>
                <textarea
                  required
                  rows={3}
                  value={fbMsg}
                  onChange={(e) => setFbMsg(e.target.value)}
                  placeholder="Describe the correction, source link, or local concern…"
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-brand"
                />
              </label>
              <button
                type="submit"
                disabled={fbSending}
                className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                {fbSending ? "Sending…" : "Submit feedback"}
              </button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
