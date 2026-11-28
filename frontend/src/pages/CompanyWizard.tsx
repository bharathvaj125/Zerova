// Owner: Poojasri — company requirement wizard (work split page 7, section B).
// TODO: animated stepper Region -> Land -> Power -> Water -> Type & cooling -> Review.
// On submit: call api.recommend(req) and go to /recommendations (pass the result via state or a store).
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, PageHeader } from "../components/ui";
import type { Requirements } from "../types";

export default function CompanyWizard() {
  const nav = useNavigate();
  const [req, setReq] = useState<Requirements>({ min_acres: 25, max_price_cr: 40, it_mw: 50, dc_type: "ai", cooling: "hybrid" });
  const num = (k: keyof Requirements) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setReq({ ...req, [k]: e.target.value === "" ? null : Number(e.target.value) });
  return (
    <div>
      <PageHeader title="What does your data centre need?" owner="Poojasri" />
      <Card>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm">Land (acres)<input className="mt-1 w-full rounded border p-2" type="number" value={req.min_acres ?? ""} onChange={num("min_acres")} /></label>
          <label className="text-sm">Budget (INR crore)<input className="mt-1 w-full rounded border p-2" type="number" value={req.max_price_cr ?? ""} onChange={num("max_price_cr")} /></label>
          <label className="text-sm">IT capacity (MW)<input className="mt-1 w-full rounded border p-2" type="number" value={req.it_mw ?? ""} onChange={num("it_mw")} /></label>
        </div>
        <button className="mt-4 rounded-lg bg-brand px-4 py-2 text-white" onClick={() => nav("/recommendations", { state: req })}>
          Find sites
        </button>
      </Card>
    </div>
  );
}
