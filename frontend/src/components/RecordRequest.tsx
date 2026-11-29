// The authority enters a request that reached it offline, after the land and capacity procedures.
import { useState, type FormEvent } from "react";
import { api, DEMO_PROPOSAL } from "../api/client";
import { useApi } from "../hooks/useApi";
import type { Application, Cooling, DcType, Proposal } from "../types";

const INPUT = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-ink outline-none focus:border-brand";
type SiteRow = { id: string; name: string; district: string; region_id: string; sold?: boolean };
type Preset = { pue_annual: number; pue_peak: number; wue: number; label: string };

export default function RecordRequest({ onRecorded, onClose }: { onRecorded: (a: Application) => void; onClose: () => void }) {
  const sites = useApi(() => api.sites() as unknown as Promise<SiteRow[]>, []);
  const presets = useApi(() => api.presets(), []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const company = String(form.get("company") ?? "").trim();
    const site = sites.data?.find((s) => s.id === form.get("site"));
    const itMw = Number(form.get("it_mw"));
    const acres = Number(form.get("acres"));
    if (company.length < 2) return setError("Enter the applicant's organisation name.");
    if (!site) return setError("Choose the site the applicant bought.");
    if (!(itMw > 0) || !(acres > 0)) return setError("Enter the capacity and land area from the documents.");
    const cooling = String(form.get("cooling")) as Cooling;
    const preset = (presets.data?.cooling as Record<string, Preset> | undefined)?.[cooling];
    if (!preset) return setError("Cooling figures are still loading. Try again in a moment.");
    const dcType = String(form.get("dc_type")) as DcType;
    const use = (presets.data?.dc_types as Record<string, { utilization: number }> | undefined)?.[dcType]?.utilization ?? DEMO_PROPOSAL.utilization;
    const proposal: Proposal = {
      ...DEMO_PROPOSAL, region_id: site.region_id, site_id: site.id, dc_type: dcType, utilization: use, it_mw: itMw,
      campus_acres: acres, cooling, pue_annual: preset.pue_annual, pue_peak: preset.pue_peak, wue: preset.wue,
      reclaimed_share: Number(form.get("water")),
    };
    setBusy(true);
    setError(null);
    try {
      onRecorded(await api.recordApplication(company, proposal, site.id, form.get("land") === "on", String(form.get("reference") ?? "")));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="rounded-xl border border-brand/30 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Record a request received offline</h2>
          <p className="text-sm text-muted">Enter what the applicant submitted, then run it in the simulator before deciding.</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm text-muted hover:bg-slate-100">Close</button>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-semibold text-ink">Applicant (investor / planner)<input name="company" className={INPUT} maxLength={120} /></label>
        <label className="text-xs font-semibold text-ink">File or document number<input name="reference" className={INPUT} maxLength={80} /></label>
        <label className="text-xs font-semibold text-ink sm:col-span-2">Site bought
          <select name="site" className={INPUT} defaultValue="">
            <option value="" disabled>Choose a site</option>
            {(sites.data ?? []).map((s) => (
              <option key={s.id} value={s.id} disabled={s.sold}>{s.name} ({s.district}){s.sold ? " · sold" : ""}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-ink">Type
          <select name="dc_type" className={INPUT} defaultValue="ai"><option value="ai">AI / GPU</option><option value="cloud">Cloud</option><option value="enterprise">Enterprise</option><option value="edge">Edge</option></select>
        </label>
        <label className="text-xs font-semibold text-ink">IT capacity (MW)<input name="it_mw" type="number" min="0.1" step="any" className={INPUT} /></label>
        <label className="text-xs font-semibold text-ink">Land bought (acres)<input name="acres" type="number" min="0.1" step="any" className={INPUT} /></label>
        <label className="text-xs font-semibold text-ink">Cooling
          <select name="cooling" className={INPUT} defaultValue="hybrid"><option value="air">Air</option><option value="evaporative">Evaporative</option><option value="hybrid">Hybrid</option><option value="liquid">Liquid closed loop</option></select>
        </label>
        <label className="text-xs font-semibold text-ink">Water source
          <select name="water" className={INPUT} defaultValue="0"><option value="0">Freshwater</option><option value="0.5">Half treated wastewater</option><option value="1">All treated wastewater</option></select>
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink sm:col-span-2">
          <input name="land" type="checkbox" className="h-4 w-4 accent-[#0f7a4f]" /> I have verified that the applicant bought this land
        </label>
        <button type="submit" disabled={busy} className="self-end rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60">{busy ? "Saving…" : "Save and simulate"}</button>
      </div>
      {error && <p className="mt-2 text-sm text-rose-700" role="alert">{error}</p>}
    </form>
  );
}
