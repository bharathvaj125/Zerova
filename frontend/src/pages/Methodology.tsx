// Owner: Lingesh — methodology and sources (work split page 8, task 7).
// TODO: formulas (page 3), score rule, sources table (name, link, date, licence, evidence type).
import { Card, PageHeader } from "../components/ui";

export default function Methodology() {
  return (
    <div>
      <PageHeader title="Methodology and sources" owner="Lingesh" />
      <Card title="Formulas">
        <ul className="list-disc pl-5 text-sm">
          <li>IT energy (MWh/yr) = IT MW × utilisation × 8,760</li>
          <li>Facility energy = IT energy × PUE; peak MW = IT MW × peak PUE</li>
          <li>Carbon (t CO₂/yr) = facility MWh × 0.675 (CEA v22)</li>
          <li>Site water (m³/yr) = IT MWh × WUE (L/kWh)</li>
          <li>Impact score: lowest resource score; 50% → 100, 80% → 60, 100% → 30, 120% → 0</li>
        </ul>
      </Card>
    </div>
  );
}
