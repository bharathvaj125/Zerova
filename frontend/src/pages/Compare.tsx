// Owner: Lingesh — compare 2-3 sites side by side (work split page 8, task 5).
// TODO: site pickers, land / water / power chips, footprint and score per site (api.recommend or api.verify).
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Card, PageHeader } from "../components/ui";

export default function Compare() {
  const { data } = useApi(() => api.recommend({ min_acres: 25, max_price_cr: 40, it_mw: 50 }));
  return (
    <div>
      <PageHeader title="Compare sites" owner="Lingesh" />
      <div className="grid gap-4 md:grid-cols-3">
        {(data ?? []).slice(0, 3).map((s) => (
          <Card key={s.site_id} title={s.name}>
            <p className="text-sm">Land: {s.land.ownership}, {s.land.zoning} · {s.land.area_acres.value ?? "?"} acres</p>
            <p className="text-sm">Groundwater: {s.water.groundwater}</p>
            <p className="text-sm">Power: {s.power.connection}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
