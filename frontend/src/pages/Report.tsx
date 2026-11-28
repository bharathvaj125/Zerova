// Owner: Lingesh — printable decision report (work split page 8, task 10).
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Card, EvidenceBadge, StatusBadge, VerdictBadge } from "../components/ui";
import type { SiteVerification } from "../types";

const RESOURCE_NAME: Record<string, string> = {
  grid_mw: "Grid power (MW)",
  freshwater_mld: "Freshwater (MLD)",
  reclaimed_mld: "Reclaimed water (MLD)",
  land_ha: "Industrial land (ha)",
};

export default function Report() {
  const { id } = useParams();
  const apps = useApi(() => api.applications());
  const app = apps.data?.find((a) => a.id === id);

  const sim = useApi(
    () => (app ? api.simulate(app.proposal) : Promise.resolve(null)),
    [app?.id],
  );
  const siteVerify = useApi(
    () => (app?.site_id ? api.verify(app.site_id) : Promise.resolve(null)),
    [app?.site_id],
  );

  if (apps.loading) return <p className="text-sm text-muted">Loading report…</p>;
  if (!app) {
    return (
      <Card title="Application not found">
        <p className="text-sm text-muted">No application with ID &ldquo;{id}&rdquo; was found.</p>
        <Link to="/applications" className="mt-3 inline-block text-sm font-semibold text-brand underline">
          Back to applications
        </Link>
      </Card>
    );
  }

  const verifiedSite = siteVerify.data as unknown as SiteVerification | null;
  const queuedPeers = (apps.data ?? []).filter(
    (other) =>
      other.id !== app.id &&
      other.proposal.region_id === app.proposal.region_id &&
      (other.status === "submitted" || other.status === "under_review"),
  );
  const queuedPeerMw = queuedPeers.reduce((sum, p) => sum + p.proposal.it_mw, 0);

  return (
    <div className="mx-auto max-w-4xl space-y-5 print:max-w-none print:space-y-3">
      <style>{`
        @media print {
          @page { size: A4; margin: 12mm; }
          header, nav, .no-print { display: none !important; }
          body { background: #ffffff !important; color: #17262e !important; }
          .print-break-avoid { break-inside: avoid; }
        }
      `}</style>

      {/* Top action bar (hidden in print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link to="/applications" className="text-xs font-semibold text-brand hover:underline">
          ← Back to Applications
        </Link>
        <div className="flex gap-2">
          <Link
            to="/methodology"
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-slate-50"
          >
            Methodology &amp; formulas
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-ink px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            Download PDF (Print A4)
          </button>
        </div>
      </div>

      {/* Report masthead */}
      <Card className="print-break-avoid border-t-4 border-t-brand">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-brand">
              Zerova · Resource-Aware Siting Decision Report
            </p>
            <h1 className="mt-1 text-2xl font-bold text-ink">
              {app.company} — {app.id}
            </h1>
            <p className="mt-1 text-xs text-muted">
              Region: <strong className="text-ink">{app.proposal.region_id}</strong> · Site:{" "}
              <strong className="text-ink">{app.site_id ?? "Unassigned"}</strong> · Submitted:{" "}
              {new Date(app.submitted_at).toLocaleDateString()} · Application status:{" "}
              <strong className="capitalize text-ink">{app.status.replace("_", " ")}</strong>
              {app.reference ? ` · Ref: ${app.reference}` : ""}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <EvidenceBadge evidence={app.evidence} />
            {(app.verdict ?? sim.data?.verdict) && (
              <VerdictBadge verdict={(app.verdict ?? sim.data?.verdict)!} />
            )}
            <p className="text-sm font-bold text-ink">
              Impact score:{" "}
              {(app.score ?? sim.data?.score) !== null && (app.score ?? sim.data?.score) !== undefined
                ? `${Math.round((app.score ?? sim.data?.score)!)} / 100`
                : "Unconfirmed"}
            </p>
          </div>
        </div>
      </Card>

      {/* Proposal & Operational Footprint */}
      {sim.data && (
        <div className="grid gap-4 md:grid-cols-2 print-break-avoid">
          <Card title="1. Proposed facility parameters">
            <dl className="grid grid-cols-2 gap-y-2 text-xs">
              <dt className="text-muted">Data centre type</dt>
              <dd className="font-semibold uppercase text-ink">{sim.data.proposal.dc_type}</dd>
              <dt className="text-muted">IT capacity</dt>
              <dd className="font-semibold text-ink">{sim.data.proposal.it_mw} MW</dd>
              <dt className="text-muted">Utilisation</dt>
              <dd className="font-semibold text-ink">{Math.round(sim.data.proposal.utilization * 100)}%</dd>
              <dt className="text-muted">Cooling / Annual PUE</dt>
              <dd className="font-semibold capitalize text-ink">
                {sim.data.proposal.cooling} · {sim.data.proposal.pue_annual}
              </dd>
              <dt className="text-muted">Site WUE</dt>
              <dd className="font-semibold text-ink">{sim.data.proposal.wue} L/kWh</dd>
              <dt className="text-muted">Reclaimed water share</dt>
              <dd className="font-semibold text-ink">{Math.round(sim.data.proposal.reclaimed_share * 100)}%</dd>
              <dt className="text-muted">Campus area</dt>
              <dd className="font-semibold text-ink">
                {sim.data.proposal.campus_acres} acres ({sim.data.footprint.campus_ha.toFixed(2)} ha)
              </dd>
            </dl>
          </Card>

          <Card title="2. Annual local &amp; power-plant footprint">
            <dl className="grid grid-cols-2 gap-y-2 text-xs">
              <dt className="text-muted">IT energy</dt>
              <dd className="font-semibold text-ink">{Math.round(sim.data.footprint.it_mwh).toLocaleString()} MWh/yr</dd>
              <dt className="text-muted">Facility energy</dt>
              <dd className="font-semibold text-ink">{Math.round(sim.data.footprint.facility_mwh).toLocaleString()} MWh/yr</dd>
              <dt className="text-muted">Peak facility power</dt>
              <dd className="font-semibold text-ink">{sim.data.footprint.peak_mw.toFixed(1)} MW</dd>
              <dt className="text-muted">Grid CO₂ (CEA v22)</dt>
              <dd className="font-semibold text-ink">
                {Math.round(sim.data.footprint.carbon_t).toLocaleString()} t CO₂/yr{" "}
                <EvidenceBadge evidence="reported" />
              </dd>
              <dt className="text-muted">Site water (local district)</dt>
              <dd className="font-semibold text-ink">
                {sim.data.footprint.site_water_mld.toFixed(3)} MLD (≈ {sim.data.people_equivalent.toLocaleString()} people/day)
              </dd>
              <dt className="text-muted">Power-plant water (upstream)</dt>
              <dd className="font-semibold text-ink">
                {sim.data.footprint.generation_water_mld.toFixed(3)} MLD <EvidenceBadge evidence="assumed" />
              </dd>
              <dt className="text-muted">Power-plant land (proxy)</dt>
              <dd className="font-semibold text-ink">
                {sim.data.footprint.generation_land_ha_year.toFixed(1)} ha-yr/yr <EvidenceBadge evidence="assumed" />
              </dd>
            </dl>
          </Card>
        </div>
      )}

      {/* Regional Resource Checks */}
      {sim.data && (
        <Card title="3. Regional before / after resource pressure" className="print-break-avoid">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-muted">
                  <th className="py-2 pr-3">Resource</th>
                  <th className="py-2 pr-3">Baseline</th>
                  <th className="py-2 pr-3">After +1</th>
                  <th className="py-2 pr-3">Modeled limit</th>
                  <th className="py-2 pr-3">After %</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Evidence</th>
                </tr>
              </thead>
              <tbody>
                {sim.data.checks.map((c) => (
                  <tr key={c.resource} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-medium text-ink">{RESOURCE_NAME[c.resource] ?? c.resource}</td>
                    <td className="py-2 pr-3">{c.baseline.value !== null ? c.baseline.value.toFixed(2) : "Unknown"}</td>
                    <td className="py-2 pr-3 font-semibold text-ink">{c.after.value !== null ? c.after.value.toFixed(2) : "Unknown"}</td>
                    <td className="py-2 pr-3">{c.limit.value !== null ? `${c.limit.value.toFixed(2)} ${c.limit.unit}` : "Unknown"}</td>
                    <td className="py-2 pr-3 font-semibold">
                      {c.pressure_after !== null ? `${(c.pressure_after * 100).toFixed(1)}%` : "Unknown"}
                    </td>
                    <td className="py-2 pr-3"><StatusBadge status={c.status} /></td>
                    <td className="py-2"><EvidenceBadge evidence={c.limit.evidence} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sim.data.binding && (
            <p className="mt-2 text-xs text-muted">
              Binding constraint (lowest resource score drives overall score):{" "}
              <strong className="text-ink">{RESOURCE_NAME[sim.data.binding] ?? sim.data.binding}</strong>.
            </p>
          )}
        </Card>
      )}

      {/* Conditions & Site Verification */}
      <div className="grid gap-4 md:grid-cols-2 print-break-avoid">
        <Card title="4. Conditions &amp; planner notes">
          {app.conditions.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-xs text-ink">
              {app.conditions.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          ) : (
            <p className="text-xs text-muted">No authority conditions recorded.</p>
          )}
          {queuedPeers.length > 0 && (
            <p className="mt-3 rounded border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
              <strong>Pending queue in {app.proposal.region_id}:</strong> {queuedPeers.length} other{" "}
              {queuedPeers.length === 1 ? "application" : "applications"} ({queuedPeerMw} MW IT total:{" "}
              {queuedPeers.map((p) => p.id).join(", ")}) awaiting decision.
            </p>
          )}
          {sim.data && sim.data.notes.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 border-t border-slate-200 pl-5 pt-2 text-[11px] text-muted">
              {sim.data.notes.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          )}
        </Card>

        <Card title="5. Site verification summary">
          {verifiedSite?.land ? (
            <dl className="grid grid-cols-2 gap-y-1.5 text-xs">
              <dt className="text-muted">Land route</dt>
              <dd className="font-medium text-ink">{verifiedSite.land.route.replace("_", " ")}</dd>
              <dt className="text-muted">Zoning / Ownership</dt>
              <dd className="font-medium capitalize text-ink">
                {verifiedSite.land.zoning} · {verifiedSite.land.ownership}
              </dd>
              <dt className="text-muted">Groundwater</dt>
              <dd className="font-medium capitalize text-ink">{verifiedSite.water.groundwater.replace("_", " ")}</dd>
              <dt className="text-muted">Power connection</dt>
              <dd className="font-medium capitalize text-ink">
                {verifiedSite.power.connection.replace("_", " ")}
                {verifiedSite.power.substation_name ? ` (${verifiedSite.power.substation_name})` : ""}
              </dd>
              {verifiedSite.water.stp_name && (
                <>
                  <dt className="text-muted">Nearest STP</dt>
                  <dd className="font-medium text-ink">
                    {verifiedSite.water.stp_name}
                    {verifiedSite.water.stp_km.value !== null ? ` (${verifiedSite.water.stp_km.value} km)` : ""}
                  </dd>
                </>
              )}
            </dl>
          ) : (
            <p className="text-xs text-muted">Site-level verification details not attached to this application.</p>
          )}
        </Card>
      </div>

      {/* Honesty / Boundary Disclosure */}
      <Card className="print-break-avoid bg-slate-50">
        <p className="text-[11px] leading-relaxed text-muted">
          <strong>Boundary &amp; Data Honesty Notice:</strong> This report is a partial operational environmental screening
          (facility + attributable grid generation). Construction embodied carbon and hardware lifecycle are excluded.
          Public GIS proximity and simulated or Zerova-estimated limits do not constitute utility allocation or legal land
          clearance; final power headroom and water allocation must be confirmed with TSTRANSCO / HMWSSB and TGIIC.
        </p>
      </Card>
    </div>
  );
}
