// Owner: Lingesh — printable decision report (work split page 8, task 10).
// TODO: full report layout, print CSS for A4 (@media print), "Download PDF" button calling window.print().
import { useParams } from "react-router-dom";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Card, PageHeader } from "../components/ui";

export default function Report() {
  const { id } = useParams();
  const apps = useApi(() => api.applications());
  const app = apps.data?.find((a) => a.id === id);
  const sim = useApi(() => (app ? api.simulate(app.proposal) : Promise.resolve(null)), [app?.id]);
  if (!app) return <p>Loading…</p>;
  return (
    <div>
      <PageHeader title={`Decision report · ${app.id}`} owner="Lingesh" />
      <Card>
        <p className="text-sm">{app.company} · {app.proposal.it_mw} MW · status {app.status}</p>
        {sim.data && <p className="text-sm">Score {Math.round(sim.data.score ?? 0)} · verdict {sim.data.verdict}</p>}
        <button className="mt-3 rounded bg-ink px-3 py-1 text-sm text-white" onClick={() => window.print()}>Download PDF</button>
      </Card>
    </div>
  );
}
