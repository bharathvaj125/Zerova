// Owner: Lingesh — glossary, help and FAQ (work split page 8, task 8).
// TODO: search box, more terms, FAQ section.
import { Card, PageHeader } from "../components/ui";

const TERMS: [string, string][] = [
  ["PUE", "Total facility power divided by IT power. 1.4 means 40% extra goes to cooling and lights."],
  ["WUE", "Litres of water used per kWh of IT energy."],
  ["Headroom", "How much room is left before an area reaches its limit."],
  ["Semi-critical groundwater", "70–90% of the yearly recharge is already being pumped (CGWB category)."],
];

export default function Glossary() {
  return (
    <div>
      <PageHeader title="Glossary" owner="Lingesh" />
      <Card>
        <dl className="space-y-2 text-sm">
          {TERMS.map(([t, d]) => (<div key={t}><dt className="font-semibold">{t}</dt><dd className="text-muted">{d}</dd></div>))}
        </dl>
      </Card>
    </div>
  );
}
