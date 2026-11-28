import { lazy, Suspense, type ReactElement } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import IntroSplash from "./components/brand/IntroSplash";
import { useAuth } from "./context/auth";
import { useTheme } from "./lib/theme";
import AppShell from "./layouts/AppShell";
import { canOpen } from "./lib/access";
import Home from "./pages/Home";
import SignIn from "./pages/SignIn";
import CompanyWizard from "./pages/CompanyWizard";
import Recommendations from "./pages/Recommendations";
import PublicDash from "./pages/PublicDash";
import AnalystDash from "./pages/AnalystDash";
import Applications from "./pages/Applications";
import Compare from "./pages/Compare";
import LandRoute from "./pages/LandRoute";
import Methodology from "./pages/Methodology";
import Glossary from "./pages/Glossary";
import Report from "./pages/Report";

// Code-split heavy 3D MapLibre + deck.gl pages so initial load stays fast on mobile hotspots
const MapExplore = lazy(() => import("./pages/MapExplore"));
const AuthoritySim = lazy(() => import("./pages/AuthoritySim"));

/** Sends people away from pages their role has no use for. The server refuses the data in any case. */
function Guard({ children }: { children: ReactElement }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (user && !canOpen(user.role, pathname)) return <Navigate to="/" replace state={{ refused: pathname }} />;
  return children;
}

const PAGES: [string, ReactElement][] = [
  ["/", <Home />],
  ["/company", <CompanyWizard />],
  ["/recommendations", <Recommendations />],
  ["/map", <MapExplore />],
  ["/authority", <AuthoritySim />],
  ["/applications", <Applications />],
  ["/compare", <Compare />],
  ["/land-route", <LandRoute />],
  ["/methodology", <Methodology />],
  ["/glossary", <Glossary />],
  ["/report/:id", <Report />],
  ["/public", <PublicDash />],
  ["/analyst", <AnalystDash />],
];

export default function App() {
  const { user } = useAuth();
  useTheme(); // keeps the page in step with the chosen theme and the device, including on the sign-in screen
  return (
    <>
      <IntroSplash />
      {!user ? (
        <SignIn />
      ) : (
        // keyed by account, so nothing from the previous account stays on screen after switching
        <Routes key={user.username}>
          <Route element={<AppShell />}>
            {PAGES.map(([path, element]) => (
              <Route
                key={path}
                path={path}
                element={
                  <Guard>
                    <Suspense fallback={<p className="py-10 text-center text-sm text-muted">Loading view…</p>}>
                      {element}
                    </Suspense>
                  </Guard>
                }
              />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      )}
    </>
  );
}
