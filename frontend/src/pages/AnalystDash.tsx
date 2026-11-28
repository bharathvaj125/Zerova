// Owner: Poojasri — analyst dashboard (work split page 7, section C).
// TODO: district comparison charts (Recharts), use vs available, burden vs benefit matrix, CSV download.
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Card, DevJson, PageHeader } from "../components/ui";

export default function AnalystDash() {
  const { data, loading } = useApi(() => api.analystSummary());
  if (loading || !data) return <p>Loading…</p>;
  return (
    <div>
      <PageHeader title="Regional comparison" owner="Poojasri" />
      <Card><p className="text-sm text-muted">Charts go here.</p></Card>
      <DevJson data={data} />
    </div>
  );
}
