// Owner: Poojasri — app shell with role switcher. Restyle freely; keep the routes working.
import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import type { Role } from "../types";
import { USE_MOCK } from "../api/client";

const NAV: Record<Role, { to: string; label: string }[]> = {
  company: [
    { to: "/company", label: "Requirements" },
    { to: "/recommendations", label: "Recommendations" },
    { to: "/compare", label: "Compare" },
    { to: "/map", label: "3D map" },
    { to: "/applications", label: "Applications" },
    { to: "/land-route", label: "Land route" },
  ],
  authority: [
    { to: "/authority", label: "Impact simulator" },
    { to: "/applications", label: "Applications" },
    { to: "/map", label: "3D map" },
  ],
  public: [
    { to: "/public", label: "My district" },
    { to: "/map", label: "3D map" },
    { to: "/glossary", label: "Help" },
  ],
  analyst: [
    { to: "/analyst", label: "Dashboard" },
    { to: "/map", label: "3D map" },
    { to: "/methodology", label: "Methodology" },
  ],
};

const ROLES: { id: Role; label: string }[] = [
  { id: "company", label: "Company" },
  { id: "authority", label: "Authority" },
  { id: "public", label: "Public" },
  { id: "analyst", label: "Analyst" },
];

export default function AppShell() {
  const [role, setRole] = useState<Role>("company");
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 border-b border-black/5 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <NavLink to="/" className="text-lg font-bold text-brand">Zerova</NavLink>
          <div className="flex rounded-full bg-brand-light p-1 text-sm">
            {ROLES.map((r) => (
              <button key={r.id} onClick={() => setRole(r.id)}
                className={`rounded-full px-3 py-1 ${role === r.id ? "bg-brand text-white" : "text-ink"}`}>
                {r.label}
              </button>
            ))}
          </div>
          <nav className="flex flex-wrap gap-1 text-sm">
            {NAV[role].map((n) => (
              <NavLink key={n.to} to={n.to}
                className={({ isActive }) => `rounded px-2 py-1 ${isActive ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          {USE_MOCK && <span className="ml-auto rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Mock data</span>}
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
