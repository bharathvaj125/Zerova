// Owner: Poojasri — public district dashboard, mobile-first, English + Telugu (work split page 7, section C).
// TODO: district picker, project status timeline, jobs ("Not disclosed" when missing), people-equivalents,
// plain-language status, sources, feedback form (Lingesh builds the form component).
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Card, DevJson, Gauge, PageHeader } from "../components/ui";

export default function PublicDash() {
  const { data, loading } = useApi(() => api.publicView("tg-rangareddy"));
  if (loading || !data) return <p>Loading…</p>;
  return (
    <div>
      <PageHeader title={`What is coming to ${data.name}`} owner="Poojasri" />
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Projects">
          <ul className="space-y-1 text-sm">
            {data.projects.map((p) => (
              <li key={p.name}>{p.name} — {p.status.replace("_", " ")} · {p.it_mw ?? "?"} MW · jobs: {p.jobs ?? "Not disclosed"}</li>
            ))}
          </ul>
        </Card>
        <Card title="Resources used today">
          <div className="space-y-3">
            {Object.entries(data.resources).map(([k, v]) => <Gauge key={k} label={k} value={v.pressure} />)}
          </div>
        </Card>
      </div>
      <p className="mt-3 text-xs text-muted">{data.note}</p>
      <DevJson data={data} />
    </div>
  );
}
