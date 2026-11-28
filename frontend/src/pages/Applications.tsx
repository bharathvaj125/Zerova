// Owner: Lingesh — applications status page (work split page 8, task 4).
// TODO: status pills, filter by status, detail drawer with score, verdict and conditions, link to /report/:id.
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Card, PageHeader } from "../components/ui";

export default function Applications() {
  const { data, loading } = useApi(() => api.applications());
  if (loading || !data) return <p>Loading…</p>;
  return (
    <div>
      <PageHeader title="Applications" owner="Lingesh" />
      <Card>
        <table className="w-full text-left text-sm">
          <thead><tr className="text-muted"><th>ID</th><th>Company</th><th>Site</th><th>MW</th><th>Status</th><th /></tr></thead>
          <tbody>
            {data.map((a) => (
              <tr key={a.id} className="border-t">
                <td className="py-2">{a.id}</td><td>{a.company}</td><td>{a.site_id ?? "—"}</td>
                <td>{a.proposal.it_mw}</td><td>{a.status.replace("_", " ")}</td>
                <td><Link className="text-brand underline" to={`/report/${a.id}`}>Report</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
