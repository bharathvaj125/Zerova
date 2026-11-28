// Owner: Lingesh — applications status page (work split page 8, task 4).
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useUser } from "../context/auth";
import { useApi } from "../hooks/useApi";
import { Card, EvidenceBadge, Gauge, StatusBadge, VerdictBadge } from "../components/ui";
import type { Application, SimulateResult } from "../types";

type StatusFilter = "all" | Application["status"];

const STATUS_META: Record<Application["status"], { label: string; pill: string }> = {
  submitted: { label: "Submitted", pill: "bg-slate-100 text-slate-700 border-slate-200" },
  under_review: { label: "Under review", pill: "bg-sky-50 text-sky-800 border-sky-200" },
  approved: { label: "Approved", pill: "bg-green-50 text-green-800 border-green-200" },
  conditional: { label: "Conditions", pill: "bg-amber-50 text-amber-800 border-amber-200" },
  rejected: { label: "Rejected", pill: "bg-red-50 text-red-800 border-red-200" },
};

const RESOURCE_LABEL: Record<string, string> = {
  grid_mw: "Grid power (MW)",
  freshwater_mld: "Freshwater (MLD)",
  reclaimed_mld: "Reclaimed water (MLD)",
  land_ha: "Industrial land (ha)",
};

function ApplicationDrawer({ app, onClose }: { app: Application; onClose: () => void }) {
  const isAuthority = useUser().role === "authority";
  const [sim, setSim] = useState<SimulateResult | null>(null);
  const [simLoading, setSimLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setSimLoading(true);
    api.simulate(app.proposal)
      .then((res) => { if (active) setSim(res); })
      .catch(() => { if (active) setSim(null); })
      .finally(() => { if (active) setSimLoading(false); });
    return () => { active = false; };
  }, [app]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const effectiveScore = app.score ?? sim?.score ?? null;
  const effectiveVerdict = app.verdict ?? sim?.verdict ?? null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/40 backdrop-blur-[1px]" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Application ${app.id} details`}>
      <div
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-black/10 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-brand">{app.id}</span>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_META[app.status].pill}`}>
                {STATUS_META[app.status].label}
              </span>
              <EvidenceBadge evidence={app.evidence} />
            </div>
            <h2 className="mt-1 text-xl font-bold text-ink">{app.company}</h2>
            <p className="text-xs text-muted">
              Site: <span className="font-medium text-ink">{app.site_id ?? "Unassigned"}</span> · Region:{" "}
              <span className="font-medium text-ink">{app.proposal.region_id}</span> · Submitted{" "}
              {new Date(app.submitted_at).toLocaleDateString()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-black/10 px-2.5 py-1 text-xs font-medium text-muted hover:bg-gray-50 hover:text-ink"
          >
            Close
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-brand-light/60 p-4">
            <div>
              <p className="text-xs text-muted">Impact score (0–100)</p>
              <p className="mt-0.5 text-2xl font-bold text-ink">
                {effectiveScore !== null ? Math.round(effectiveScore) : "Unconfirmed"}
              </p>
              {app.score === null && sim?.score !== null && (
                <p className="text-[11px] text-muted">From live +1 simulation preview</p>
              )}
            </div>
            <div className="flex flex-col items-start justify-center">
              <p className="mb-1 text-xs text-muted">Verdict</p>
              {effectiveVerdict ? <VerdictBadge verdict={effectiveVerdict} /> : <span className="text-sm text-muted">Pending</span>}
            </div>
          </div>

          <section>
            <h3 className="mb-2 text-sm font-semibold text-ink">Proposed configuration</h3>
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <div className="rounded-lg border border-black/5 bg-gray-50 p-2.5">
                <span className="text-muted">IT Load</span>
                <p className="font-semibold text-ink">{app.proposal.it_mw} MW</p>
              </div>
              <div className="rounded-lg border border-black/5 bg-gray-50 p-2.5">
                <span className="text-muted">Utilisation</span>
                <p className="font-semibold text-ink">{Math.round(app.proposal.utilization * 100)}%</p>
              </div>
              <div className="rounded-lg border border-black/5 bg-gray-50 p-2.5">
                <span className="text-muted">Annual PUE / WUE</span>
                <p className="font-semibold text-ink">{app.proposal.pue_annual} / {app.proposal.wue} L/kWh</p>
              </div>
              <div className="rounded-lg border border-black/5 bg-gray-50 p-2.5">
                <span className="text-muted">Cooling</span>
                <p className="font-semibold capitalize text-ink">{app.proposal.cooling}</p>
              </div>
              <div className="rounded-lg border border-black/5 bg-gray-50 p-2.5">
                <span className="text-muted">Reclaimed water</span>
                <p className="font-semibold text-ink">{Math.round(app.proposal.reclaimed_share * 100)}%</p>
              </div>
              <div className="rounded-lg border border-black/5 bg-gray-50 p-2.5">
                <span className="text-muted">Campus / Start</span>
                <p className="font-semibold text-ink">{app.proposal.campus_acres} ac · {app.proposal.start_year}</p>
              </div>
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">Resource pressure checks</h3>
              {sim?.binding && (
                <span className="text-xs text-muted">
                  Binding: <strong className="text-ink">{RESOURCE_LABEL[sim.binding] ?? sim.binding}</strong>
                </span>
              )}
            </div>
            {simLoading ? (
              <p className="text-xs text-muted">Running resource check…</p>
            ) : sim ? (
              <div className="space-y-3 rounded-xl border border-black/5 p-3.5">
                {sim.checks.map((c) => (
                  <div key={c.resource} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={c.status} />
                      <div className="flex items-center gap-1.5 text-[11px] text-muted">
                        <span>
                          {c.after.value !== null ? c.after.value.toFixed(2) : "Unknown"} /{" "}
                          {c.limit.value !== null ? c.limit.value.toFixed(2) : "Unknown"} {c.limit.unit}
                        </span>
                        <EvidenceBadge evidence={c.limit.evidence} />
                      </div>
                    </div>
                    <Gauge value={c.pressure_after} label={RESOURCE_LABEL[c.resource] ?? c.resource} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">Simulation unavailable for this proposal.</p>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold text-ink">Authority conditions</h3>
            {app.conditions.length > 0 ? (
              <ul className="list-disc space-y-1 rounded-xl border border-amber-200 bg-amber-50/60 py-2.5 pl-7 pr-3 text-xs text-amber-950">
                {app.conditions.map((c, idx) => <li key={idx}>{c}</li>)}
              </ul>
            ) : (
              <p className="text-xs text-muted">No conditions attached yet.</p>
            )}
          </section>
        </div>

        <div className="mt-6 flex flex-wrap gap-2 border-t border-black/10 pt-4">
          <Link
            to={`/report/${app.id}`}
            className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
          >
            Open decision report (A4 PDF)
          </Link>
          <Link
            to={`/authority?app=${app.id}`}
            className="rounded-lg border border-black/15 px-4 py-2 text-xs font-semibold text-ink hover:bg-gray-50"
          >
            {isAuthority ? "Review and decide in 3D" : "See it in 3D"}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function Applications() {
  const user = useUser();
  const isCompany = user.role === "company";
  const { data, loading, error } = useApi(() => api.applications());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Application | null>(null);

  const counts = useMemo(() => {
    const map: Record<StatusFilter, number> = {
      all: data?.length ?? 0,
      submitted: 0,
      under_review: 0,
      approved: 0,
      conditional: 0,
      rejected: 0,
    };
    for (const a of data ?? []) map[a.status] += 1;
    return map;
  }, [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.id.toLowerCase().includes(q) ||
        a.company.toLowerCase().includes(q) ||
        (a.site_id ?? "").toLowerCase().includes(q) ||
        a.proposal.region_id.toLowerCase().includes(q)
      );
    });
  }, [data, statusFilter, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">{isCompany ? "My requests" : "Incoming requests"}</h1>
          <p className="text-sm text-muted">
            {isCompany
              ? `Only requests sent by ${user.organisation}. The authority decides each one.`
              : "Every proposal sent by companies. Open one in the 3D simulator to decide."}
          </p>
        </div>
        {isCompany && (
          <Link to="/company" className="rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95">
            + New requirement wizard
          </Link>
        )}
      </div>

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter applications by status">
            {(["all", "submitted", "under_review", "approved", "conditional", "rejected"] as StatusFilter[]).map((key) => {
              const active = statusFilter === key;
              const label = key === "all" ? "All" : STATUS_META[key].label;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "border-brand bg-brand text-white"
                      : "border-black/10 bg-white text-muted hover:border-brand/40 hover:text-ink"
                  }`}
                >
                  {label} <span className="ml-1 opacity-75">({counts[key]})</span>
                </button>
              );
            })}
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ID, company, site, region…"
            className="w-full rounded-lg border border-black/15 px-3 py-1.5 text-sm outline-none focus:border-brand sm:w-64"
          />
        </div>

        {loading && <p className="py-8 text-center text-sm text-muted">Loading applications…</p>}
        {error && <p className="py-8 text-center text-sm text-breach">Failed to load applications: {error}</p>}

        {!loading && !error && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-black/10 text-xs uppercase tracking-wide text-muted">
                  <th className="py-2.5 pr-3">ID</th>
                  <th className="py-2.5 pr-3">Company</th>
                  <th className="py-2.5 pr-3">Site / Region</th>
                  <th className="py-2.5 pr-3">Spec</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-3">Score / Verdict</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr
                    key={a.id}
                    className="cursor-pointer border-b border-black/5 transition hover:bg-brand-light/40"
                    onClick={() => setSelected(a)}
                  >
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-brand">
                      <div className="flex items-center gap-1.5">
                        <span>{a.id}</span>
                        <EvidenceBadge evidence={a.evidence} />
                      </div>
                    </td>
                    <td className="py-3 pr-3 font-medium text-ink">{a.company}</td>
                    <td className="py-3 pr-3 text-xs text-muted">
                      <div className="font-medium text-ink">{a.site_id ?? "Unassigned"}</div>
                      <div>{a.proposal.region_id}</div>
                    </td>
                    <td className="py-3 pr-3 text-xs text-muted">
                      <span className="font-semibold text-ink">{a.proposal.it_mw} MW</span> · {a.proposal.campus_acres} ac ·{" "}
                      <span className="capitalize">{a.proposal.cooling}</span>
                    </td>
                    <td className="py-3 pr-3">
                      <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_META[a.status].pill}`}>
                        {STATUS_META[a.status].label}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-xs">
                      {a.verdict ? (
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-ink">{a.score !== null ? Math.round(a.score) : "—"}</span>
                          <VerdictBadge verdict={a.verdict} />
                        </div>
                      ) : (
                        <span className="text-muted">Click to inspect</span>
                      )}
                    </td>
                    <td className="py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelected(a)}
                          className="rounded border border-black/15 px-2.5 py-1 text-xs font-medium text-ink hover:bg-gray-50"
                        >
                          Details
                        </button>
                        <Link
                          className="rounded bg-ink px-2.5 py-1 text-xs font-medium text-white hover:opacity-90"
                          to={`/report/${a.id}`}
                        >
                          Report
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-muted">
                      {isCompany && (data?.length ?? 0) === 0
                        ? "You have not sent a request yet. Start with your requirements, then send a recommended site."
                        : "No requests match the selected filter."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selected && <ApplicationDrawer app={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
