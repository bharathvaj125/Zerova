// Owner: Lingesh — applications status page (work split page 8, task 4).
import { createPortal } from "react-dom";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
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

const isQueued = (status: Application["status"]) => status === "submitted" || status === "under_review";

function ApplicationDrawer({
  app,
  peersInQueue,
  onClose,
}: {
  app: Application;
  peersInQueue: Application[];
  onClose: () => void;
}) {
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
  const peerMw = peersInQueue.reduce((sum, p) => sum + p.proposal.it_mw, 0);

  // placed on <body>: inside the page area it would be trapped underneath the top bar and the menu
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Application ${app.id} details`}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-brand">{app.id}</span>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_META[app.status].pill}`}>
                {STATUS_META[app.status].label}
              </span>
              {app.land_verified && (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                  Land verified
                </span>
              )}
              <EvidenceBadge evidence={app.evidence} />
            </div>
            <h2 className="mt-1 text-xl font-bold text-ink">{app.company}</h2>
            <p className="text-xs text-muted">
              Site: <span className="font-medium text-ink">{app.site_id ?? "Unassigned"}</span> · Region:{" "}
              <span className="font-medium text-ink">{app.proposal.region_id}</span> · Submitted{" "}
              {new Date(app.submitted_at).toLocaleDateString()}
              {app.reference ? ` · Ref: ${app.reference}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-muted hover:bg-slate-50 hover:text-ink"
          >
            Close
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {peersInQueue.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-semibold">
                Pending queue contention in {app.proposal.region_id}: +{peerMw} MW IT across {peersInQueue.length} other{" "}
                {peersInQueue.length === 1 ? "request" : "requests"}
              </p>
              <p className="mt-1 text-[11px] opacity-90">
                Also waiting for review: {peersInQueue.map((p) => `${p.id} (${p.company}, ${p.proposal.it_mw} MW)`).join(" · ")}.
                Approving this request reduces available headroom for the rest of the queue.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 rounded-xl bg-brand-light/70 p-4">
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

          {app.submitted_proposal && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
              <p className="font-semibold">Modified design approved by authority</p>
              <p className="mt-0.5 text-[11px]">
                Original submission: {app.submitted_proposal.it_mw} MW IT · {app.submitted_proposal.cooling} cooling ·{" "}
                {Math.round(app.submitted_proposal.reclaimed_share * 100)}% reclaimed water → updated to{" "}
                {app.proposal.it_mw} MW IT · {app.proposal.cooling} · {Math.round(app.proposal.reclaimed_share * 100)}% reclaimed water.
              </p>
            </div>
          )}

          <section>
            <h3 className="mb-2 text-sm font-semibold text-ink">Proposed configuration</h3>
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <span className="text-muted">IT Load</span>
                <p className="font-semibold text-ink">{app.proposal.it_mw} MW</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <span className="text-muted">Utilisation</span>
                <p className="font-semibold text-ink">{Math.round(app.proposal.utilization * 100)}%</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <span className="text-muted">Annual PUE / WUE</span>
                <p className="font-semibold text-ink">{app.proposal.pue_annual} / {app.proposal.wue} L/kWh</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <span className="text-muted">Cooling</span>
                <p className="font-semibold capitalize text-ink">{app.proposal.cooling}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <span className="text-muted">Reclaimed water</span>
                <p className="font-semibold text-ink">{Math.round(app.proposal.reclaimed_share * 100)}%</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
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
              <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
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
                <div className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-2.5 text-[11px] text-muted">
                  <div>
                    Site water: <strong className="text-ink">{sim.footprint.site_water_mld.toFixed(3)} MLD</strong>{" "}
                    (≈ {sim.people_equivalent.toLocaleString()} people/day)
                  </div>
                  <div>
                    Power-plant water: <strong className="text-ink">{sim.footprint.generation_water_mld.toFixed(3)} MLD</strong>{" "}
                    <EvidenceBadge evidence="assumed" />
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted">Simulation unavailable for this proposal.</p>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold text-ink">Authority conditions</h3>
            {app.conditions.length > 0 ? (
              <ul className="list-disc space-y-1 rounded-xl border border-amber-200 bg-amber-50/70 py-2.5 pl-7 pr-3 text-xs text-amber-950">
                {app.conditions.map((c, idx) => <li key={idx}>{c}</li>)}
              </ul>
            ) : (
              <p className="text-xs text-muted">No conditions attached yet.</p>
            )}
          </section>
        </div>

        <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
          <Link
            to={`/report/${app.id}`}
            className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
          >
            Open decision report (A4 PDF)
          </Link>
          <Link
            to={`/authority?app=${app.id}`}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50"
          >
            Review and decide in 3D
          </Link>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function Applications() {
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

  const queueByRegion = useMemo(() => {
    const map: Record<string, Application[]> = {};
    for (const a of data ?? []) {
      if (!isQueued(a.status)) continue;
      (map[a.proposal.region_id] ??= []).push(a);
    }
    return map;
  }, [data]);

  const contendedRegions = useMemo(
    () =>
      Object.entries(queueByRegion)
        .filter(([, list]) => list.length > 1)
        .map(([region, list]) => ({
          region,
          count: list.length,
          totalMw: list.reduce((sum, a) => sum + a.proposal.it_mw, 0),
        })),
    [queueByRegion],
  );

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
          <h1 className="text-2xl font-bold text-ink">Requests register</h1>
          <p className="text-sm text-muted">
            Requests received offline and what was decided. An approved site is marked sold and is no longer suggested.
          </p>
        </div>
        <Link to="/authority?new=1" className="rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95">
          + Record a request
        </Link>
      </div>

      {contendedRegions.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span className="font-semibold">Queue contention detected:</span>{" "}
          {contendedRegions
            .map((c) => `${c.region} has ${c.count} pending requests totalling ${c.totalMw} MW IT`)
            .join(" · ")}
          . Reviewing one request without checking the queue can leave the next applicant over the grid or water limit.
        </div>
      )}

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
                      : "border-slate-200 bg-white text-muted hover:border-brand/40 hover:text-ink"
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
            placeholder="Search ID, applicant, site, region…"
            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-brand sm:w-64"
          />
        </div>

        {loading && <p className="py-8 text-center text-sm text-muted">Loading applications…</p>}
        {error && <p className="py-8 text-center text-sm text-breach">Failed to load applications: {error}</p>}

        {!loading && !error && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-muted">
                  <th className="py-2.5 pr-3">ID</th>
                  <th className="py-2.5 pr-3">Applicant</th>
                  <th className="py-2.5 pr-3">Site / Region</th>
                  <th className="py-2.5 pr-3">Spec</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-3">Score / Verdict</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => {
                  const peers = isQueued(a.status)
                    ? (queueByRegion[a.proposal.region_id] ?? []).filter((p) => p.id !== a.id)
                    : [];
                  const peerMw = peers.reduce((sum, p) => sum + p.proposal.it_mw, 0);
                  return (
                    <tr
                      key={a.id}
                      className="cursor-pointer border-b border-slate-100 transition hover:bg-brand-light/40"
                      onClick={() => setSelected(a)}
                    >
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-brand">
                        <div className="flex items-center gap-1.5">
                          <span>{a.id}</span>
                          <EvidenceBadge evidence={a.evidence} />
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-medium text-ink">
                        <div>{a.company}</div>
                        {peers.length > 0 && (
                          <span className="mt-0.5 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                            +{peerMw} MW also queued in region
                          </span>
                        )}
                      </td>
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
                            className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-ink hover:bg-slate-50"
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
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-muted">
                      No requests match the selected filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selected && (
        <ApplicationDrawer
          app={selected}
          peersInQueue={
            isQueued(selected.status)
              ? (queueByRegion[selected.proposal.region_id] ?? []).filter((p) => p.id !== selected.id)
              : []
          }
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
