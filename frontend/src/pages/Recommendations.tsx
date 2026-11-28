// Owner: Poojasri — recommendation cards (work split page 7, section B).
// TODO: chips for land / water / power, land route wording, footprint preview,
// "View on 3D map", "Compare" and "Send to authority" (api.submitApplication) buttons, animations.
import { useLocation } from "react-router-dom";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Card, PageHeader } from "../components/ui";
import type { Requirements } from "../types";

const ROUTE = {
  apply_allotment: "Government land: apply for allotment",
  negotiate_owner: "Private land: negotiate with owner",
  not_permitted: "Zoning does not permit a data centre",
  to_confirm: "Land status to confirm",
};

export default function Recommendations() {
  const req = (useLocation().state as Requirements) ?? { min_acres: 25, max_price_cr: 40, it_mw: 50 };
  const { data, loading } = useApi(() => api.recommend(req));
  if (loading || !data) return <p>Loading…</p>;
  return (
    <div>
      <PageHeader title="Recommended sites" owner="Poojasri" />
      <div className="grid gap-4 md:grid-cols-2">
        {data.map((s) => (
          <Card key={s.site_id} title={`${s.name} · ${s.group.replace("_", " ")}`}>
            <p className="text-sm">{ROUTE[s.land.route]}</p>
            <p className="text-sm text-muted">Groundwater: {s.water.groundwater.replace("_", "-")} · Power connection: {s.power.connection.replace("_", " ")}</p>
            <ul className="mt-2 list-disc pl-5 text-sm">{s.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            {s.rank_score !== null && <p className="mt-2 text-sm font-medium">Rank score {s.rank_score}</p>}
          </Card>
        ))}
      </div>
    </div>
  );
}
