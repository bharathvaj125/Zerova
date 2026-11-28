// Owner: Poojasri — landing page (work split page 7, section C).
// TODO: animated hero (448 TWh in 2025 -> 945 TWh by 2030, UNU report), the four questions, role entry buttons.
import { Link } from "react-router-dom";

export default function Landing() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-4xl font-bold">Where should the next data centre go?</h1>
      <p className="mx-auto mt-3 max-w-2xl text-muted">
        Zerova matches a data centre's needs to verified land, water and power, shows the authority its impact
        in 3D before approval, and shows residents what is coming to their district.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/company" className="rounded-lg bg-brand px-5 py-2 text-white">I'm a company</Link>
        <Link to="/authority" className="rounded-lg bg-ink px-5 py-2 text-white">I'm an authority</Link>
        <Link to="/public" className="rounded-lg border border-ink px-5 py-2">I live here</Link>
      </div>
    </div>
  );
}
