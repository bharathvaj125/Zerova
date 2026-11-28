// Owner: Keerthana — Authority 3D impact simulator, the showpiece (work split page 6, section B).
// TODO: click a location -> 3D building rises (deck.gl extruded polygon / ColumnLayer), animated rings,
// district column grows, score dial, Approve / Conditions / Reject (api.decideApplication),
// Fix options drawer with Apply, 2026-2055 timeline slider (api.projection).
import { useState } from "react";
import { api, DEMO_PROPOSAL } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Card, DevJson, Gauge, PageHeader, VerdictBadge } from "../components/ui";
import type { FixOption, Proposal, Suggestion } from "../types";

const LABEL = { grid_mw: "Grid power", freshwater_mld: "Freshwater", reclaimed_mld: "Treated water", land_ha: "Land" };

export default function AuthoritySim() {
  const [proposal, setProposal] = useState<Proposal>(DEMO_PROPOSAL);
  const sim = useApi(() => api.simulate(proposal), [proposal]);
  const [options, setOptions] = useState<FixOption[] | null>(null);
  const [advice, setAdvice] = useState<Suggestion["advice"] | null>(null);
  const findFixes = () =>
    api.suggest(proposal).then((s) => { setOptions(s.options); setAdvice(s.advice); });

  if (sim.loading || !sim.data) return <p>Loading…</p>;
  const r = sim.data;
  return (
    <div>
      <PageHeader title="Authority impact simulator" owner="Keerthana" />
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Decision" className="md:col-span-1">
          <div className="text-5xl font-bold">{r.score === null ? "—" : Math.round(r.score)}</div>
          <p className="mb-3 text-sm text-muted">Impact score / 100 (lowest resource score)</p>
          <VerdictBadge verdict={r.verdict} />
          <p className="mt-3 text-sm">Water use ≈ {r.people_equivalent.toLocaleString()} people's daily water</p>
          {r.verdict === "reject" && (
            <button className="mt-4 rounded-lg bg-brand px-4 py-2 text-white"
              onClick={findFixes}>
              Find fixes
            </button>
          )}
        </Card>
        <Card title="Region before → after" className="md:col-span-2">
          <div className="space-y-3">
            {r.checks.map((c) => <Gauge key={c.resource} label={LABEL[c.resource]} value={c.pressure_after} />)}
          </div>
          <p className="mt-3 text-xs text-muted">{r.notes.join(" ")}</p>
        </Card>
      </div>
      {advice && (
        <Card title={advice.source === "ai" ? "AI advice" : "Advice"} className="mt-4">
          <p className="text-sm">{advice.text}</p>
          <p className="mt-1 text-xs text-muted">
            {advice.source === "ai" ? `Written by ${advice.model} from the engine's numbers` : "Template text (AI off)"}
          </p>
        </Card>
      )}
      {options && (
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {options.map((o) => (
            <Card key={o.label} title={o.label}>
              <p className="text-sm">{o.ai_explanation}</p>
              <button className="mt-3 rounded bg-ink px-3 py-1 text-sm text-white"
                onClick={() => { setProposal(o.proposal); setOptions(null); setAdvice(null); }}>
                Apply
              </button>
            </Card>
          ))}
        </div>
      )}
      <DevJson data={r} />
    </div>
  );
}
