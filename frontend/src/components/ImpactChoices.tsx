// What a facility does to the place, and the water and cooling choices that change it.
import { motion } from "framer-motion";
import { api, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { EvidenceBadge, VerdictBadge } from "./ui";
import type { Choice, FixOption, Proposal, ResourceCheck, SimulateResult, SiteVerification } from "../types";

const NAMES: Record<string, string> = {
  grid_mw: "Grid power", freshwater_mld: "Freshwater (drinking-grade)", reclaimed_mld: "Treated wastewater", land_ha: "Industrial land",
};
const UNITS: Record<string, string> = { grid_mw: "MW", freshwater_mld: "MLD", reclaimed_mld: "MLD", land_ha: "ha" };
const pct = (v: number | null) => (v === null ? "no limit published" : `${Math.round(v * 100)}%`);
const barColour = (v: number) => (v >= 1 ? "bg-breach" : v >= 0.8 ? "bg-warning" : "bg-ok");
const num = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 2 });

function ImpactRow({ check }: { check: ResourceCheck }) {
  const before = check.pressure_before;
  const after = check.pressure_after;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs">
        <span className="font-semibold text-ink">{NAMES[check.resource]}</span>
        <span className="text-muted">
          {after === null ? "District limit not published" : <>{pct(before)} → <strong className="text-ink">{pct(after)}</strong> of the district limit</>}
        </span>
      </div>
      {after !== null && (
        <div className="relative mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100">
          <motion.div className={`absolute inset-y-0 left-0 ${barColour(after)}`} initial={{ width: 0 }} animate={{ width: `${Math.min(after / 1.2, 1) * 100}%` }} transition={{ duration: 0.8 }} />
          {before !== null && <div className="absolute inset-y-0 left-0 bg-slate-500/45" style={{ width: `${Math.min(before / 1.2, 1) * 100}%` }} />}
          <div className="absolute inset-y-0 w-0.5 bg-ink/70" style={{ left: `${(1 / 1.2) * 100}%` }} title="The limit" />
        </div>
      )}
      {check.after.value !== null && check.limit.value !== null && check.baseline.value !== null && (
        <p className="mt-0.5 text-[11px] text-muted">
          Adds {num(check.after.value - check.baseline.value)} {UNITS[check.resource]}: {num(check.after.value)} of {num(check.limit.value)} {UNITS[check.resource]} used
        </p>
      )}
    </div>
  );
}

/** What to do when a design does not work here: change the design, or take the same design elsewhere. */
function Alternatives({ proposal, onFix, onSite }: { proposal: Proposal; onFix: (o: FixOption) => void; onSite: (row: SiteVerification) => void }) {
  const fixes = useApi<FixOption[]>(() => (USE_MOCK ? Promise.resolve([]) : api.optimise(proposal)), [proposal]);
  const sites = useApi<SiteVerification[]>(() => (USE_MOCK ? Promise.resolve([]) : api.recommend({
    region: null, it_mw: proposal.it_mw, min_acres: proposal.campus_acres, dc_type: proposal.dc_type, cooling: proposal.cooling,
    water_source: proposal.reclaimed_share >= 1 ? "treated" : proposal.reclaimed_share > 0 ? "mixed" : "any", start_year: proposal.start_year,
  })), [proposal]);
  // moves to another district are covered by the real sites listed below
  const here = (fixes.data ?? []).filter((o) => o.proposal.region_id === proposal.region_id);
  const works = (v: string | null | undefined) => v === "approve" || v === "conditional";
  const elsewhere = (sites.data ?? [])
    .filter((s) => s.site_id !== proposal.site_id && s.proposal && s.group !== "excluded" && works(s.requested_verdict ?? s.verdict))
    .slice(0, 3);
  const heading = "text-sm font-semibold text-ink";
  const card = "flex flex-col rounded-lg border border-slate-200 p-3";
  const action = "mt-2 self-start rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark";
  const marks = (verdict: SiteVerification["verdict"], score: number | null) => (
    <div className="flex items-center justify-between gap-2">
      <VerdictBadge verdict={verdict} />
      <span className="text-lg font-bold tabular-nums text-ink">{score === null ? "–" : Math.round(score)}<span className="text-xs font-normal text-muted"> / 100</span></span>
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="zv-card rounded-xl border-2 border-amber-300 bg-white p-4 shadow-sm xl:col-span-2" data-alternatives>
      <h2 className="text-base font-semibold text-ink">Ways to make it work</h2>
      <p className={`mt-3 ${heading}`}>1. Keep this place and change the design</p>
      {fixes.loading && <p className="mt-1 animate-pulse text-sm text-muted">Trying combinations of cooling, treated water, size and phasing…</p>}
      {fixes.error && <p className="mt-1 text-sm text-rose-700" role="alert">Could not work out design changes: {fixes.error}</p>}
      {!fixes.loading && !fixes.error && here.length === 0 && <p className="mt-1 text-sm text-muted">No tested combination passes at this place. Take the project to another site.</p>}
      <ul className="mt-2 grid gap-2 md:grid-cols-3">
        {here.map((o) => (
          <li key={o.label} className={card}>
            {marks(o.verdict, o.score)}
            <ul className="mt-1.5 flex-1 list-disc space-y-0.5 pl-4 text-sm text-ink">{o.changes.map((change) => <li key={change}>{change}</li>)}</ul>
            <button type="button" onClick={() => onFix(o)} className={action}>Try it on the map</button>
          </li>
        ))}
      </ul>

      <p className={`mt-4 ${heading}`}>2. Keep the design and choose another site</p>
      {sites.loading && <p className="mt-1 animate-pulse text-sm text-muted">Checking the listed sites…</p>}
      {sites.error && <p className="mt-1 text-sm text-rose-700" role="alert">Could not check other sites: {sites.error}</p>}
      {!sites.loading && !sites.error && elsewhere.length === 0 && <p className="mt-1 text-sm text-muted">No other listed site takes {proposal.it_mw} MW on {proposal.campus_acres} acres as designed. Reduce the size or change the cooling.</p>}
      <ul className="mt-2 grid gap-2 md:grid-cols-3">
        {elsewhere.map((s) => (
          <li key={s.site_id} className={card}>
            {marks(s.requested_verdict ?? s.verdict, s.requested_score ?? s.score)}
            <p className="mt-1.5 flex-1 text-sm text-ink"><strong>{s.name}</strong><br /><span className="text-muted">{s.district}{s.land.area_acres.value !== null ? ` · ${s.land.area_acres.value} acres` : ""}</span></p>
            <button type="button" onClick={() => { onSite(s); document.getElementById("page-scroll")?.scrollTo({ top: 0, behavior: "smooth" }); }} className={action}>Preview this site</button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-muted">Preliminary engine screening on simulated pilot limits. Land, clearances and the decision happen offline.</p>
    </motion.div>
  );
}

export default function ImpactChoices({ proposal, sim, place, onUse, onFix, onSite }: {
  proposal: Proposal;
  sim: SimulateResult;
  place: string;
  onUse: (choice: Choice) => void;
  onFix: (option: FixOption) => void;
  onSite: (row: SiteVerification) => void;
}) {
  const request = useApi<Choice[]>(() => (USE_MOCK ? Promise.resolve([]) : api.choices(proposal)), [proposal]);
  const rows = request.data ?? [];
  const current = rows.find((c) => c.key === "current");
  // choices still loading for a previous design must not be offered for this one
  const fresh = current && JSON.stringify(current.proposal) === JSON.stringify(sim.proposal);
  const best = fresh ? rows.find((c) => c.recommended) : undefined;
  const strained = sim.checks.filter((c) => c.pressure_after !== null && c.pressure_after >= 0.8);
  const unscored = sim.score === null;

  return (
    <section aria-label="Impact on this area" className="grid gap-4 xl:grid-cols-[1fr_1.25fr]">
      <div className="zv-card rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">What this does to {place}</h2>
          <span className="flex items-center gap-2"><VerdictBadge verdict={sim.verdict} /><EvidenceBadge evidence="simulated" /></span>
        </div>
        <p className="mt-1.5 text-sm leading-6 text-ink">
          Water used on site is about what <strong>{sim.people_equivalent.toLocaleString()} people</strong> use in a day. Peak power draw is <strong>{num(sim.footprint.peak_mw)} MW</strong>, with <strong>{Math.round(sim.footprint.carbon_t).toLocaleString()} t CO₂</strong> a year.
        </p>
        <div className="mt-3 space-y-3">{sim.checks.map((c) => <ImpactRow key={c.resource} check={c} />)}</div>
        <p className="mt-2 text-[11px] text-muted">Grey is today; colour is after this project; the dark line is the limit. District limits are simulated for the pilot.</p>
      </div>

      <div className="zv-card rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-ink">Water and cooling choices</h2>

        {fresh && best && best.key !== "current" && (sim.verdict === "reject" || strained.length > 0) && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
            <p className="text-sm font-semibold text-ink">
              As entered, this {sim.verdict === "reject" ? "is not sustainable here" : "puts strain on this area"}
              {strained.length ? `: ${strained.map((c) => `${NAMES[c.resource].toLowerCase()} reaches ${pct(c.pressure_after)}`).join(", ")}` : ""}.
            </p>
            <p className="mt-1 text-sm text-ink">Corrected design: <strong>{best.label}</strong> gives {best.score === null ? "an unscored result" : `${Math.round(best.score)} / 100`}.</p>
            <button type="button" onClick={() => onUse(best)} className="mt-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">Use the corrected design</button>
          </motion.div>
        )}
        {fresh && best?.key === "current" && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">Your design is already the most sustainable of these choices here.</p>}
        {fresh && !best && !unscored && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-900">No single water or cooling change makes this pass here. Try a smaller facility or another site: see the ways to make it work below.</p>}
        {unscored && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-ink">This district has no published limits, so choices can be compared by water and power use but not scored.</p>}
        {request.error && <p className="mt-2 text-sm text-rose-700" role="alert">Could not compare choices: {request.error}</p>}
        {!fresh && !request.error && <p className="mt-2 animate-pulse text-sm text-muted">Comparing choices…</p>}

        {fresh && (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {rows.map((c) => (
              <li key={c.key} className={`rounded-lg border p-2.5 ${c.recommended ? "border-brand bg-brand-light/60" : "border-slate-200"}`}>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">{c.label}</span>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-ink">{c.score === null ? "–" : Math.round(c.score)}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <VerdictBadge verdict={c.verdict} />
                  {c.recommended && <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-white">Most sustainable</span>}
                </div>
                <p className="mt-1 text-xs text-muted">Freshwater {c.freshwater_mld} MLD · treated {c.reclaimed_mld} MLD · {c.peak_mw} MW peak</p>
                {c.note && <p className="mt-1 text-[11px] leading-4 text-muted">{c.note}</p>}
                {c.key !== "current" && <button type="button" onClick={() => onUse(c)} className="mt-1.5 text-xs font-semibold text-brand hover:underline">Show this choice</button>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[11px] text-muted">Changing the cooling type uses that type’s assumed water and energy figures.</p>
      </div>

      {(sim.verdict === "reject" || strained.length > 0) && <Alternatives proposal={proposal} onFix={onFix} onSite={onSite} />}
    </section>
  );
}
