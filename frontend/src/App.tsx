import { Route, Routes } from "react-router-dom";
import AppShell from "./layouts/AppShell";
import Landing from "./pages/Landing";
import CompanyWizard from "./pages/CompanyWizard";
import Recommendations from "./pages/Recommendations";
import PublicDash from "./pages/PublicDash";
import AnalystDash from "./pages/AnalystDash";
import MapExplore from "./pages/MapExplore";
import AuthoritySim from "./pages/AuthoritySim";
import Applications from "./pages/Applications";
import Compare from "./pages/Compare";
import LandRoute from "./pages/LandRoute";
import Methodology from "./pages/Methodology";
import Glossary from "./pages/Glossary";
import Report from "./pages/Report";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Landing />} />
        <Route path="/company" element={<CompanyWizard />} />
        <Route path="/recommendations" element={<Recommendations />} />
        <Route path="/map" element={<MapExplore />} />
        <Route path="/authority" element={<AuthoritySim />} />
        <Route path="/applications" element={<Applications />} />
        <Route path="/compare" element={<Compare />} />
        <Route path="/land-route" element={<LandRoute />} />
        <Route path="/methodology" element={<Methodology />} />
        <Route path="/glossary" element={<Glossary />} />
        <Route path="/report/:id" element={<Report />} />
        <Route path="/public" element={<PublicDash />} />
        <Route path="/analyst" element={<AnalystDash />} />
      </Route>
    </Routes>
  );
}
