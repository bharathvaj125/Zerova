import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useOutlet } from "react-router-dom";
import { Chip, Tooltip } from "../components/ui";
import type { Application, Role } from "../types";
import { api, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { useLanguage } from "../lib/i18n";

type IconName = "home" | "building" | "chart" | "map" | "file" | "pin" | "book" | "compass" | "menu" | "bell" | "close";

const NAV: Record<Role, { to: string; label: string; icon: IconName }[]> = {
  company: [
    { to: "/company", label: "Requirements", icon: "building" },
    { to: "/recommendations", label: "Recommendations", icon: "chart" },
    { to: "/compare", label: "Compare sites", icon: "compass" },
    { to: "/map", label: "3D map", icon: "map" },
    { to: "/applications", label: "Applications", icon: "file" },
    { to: "/land-route", label: "Land route", icon: "pin" },
  ],
  authority: [
    { to: "/authority", label: "Impact simulator", icon: "chart" },
    { to: "/applications", label: "Applications", icon: "file" },
    { to: "/map", label: "3D map", icon: "map" },
  ],
  public: [
    { to: "/public", label: "My district", icon: "home" },
    { to: "/map", label: "3D map", icon: "map" },
    { to: "/glossary", label: "Help & glossary", icon: "book" },
  ],
  analyst: [
    { to: "/analyst", label: "Dashboard", icon: "home" },
    { to: "/map", label: "3D map", icon: "map" },
    { to: "/methodology", label: "Methodology", icon: "book" },
  ],
};

const ROLES: { id: Role; label: string }[] = [
  { id: "company", label: "Company" },
  { id: "authority", label: "Authority" },
  { id: "public", label: "Public" },
  { id: "analyst", label: "Analyst" },
];

const ROLE_HOME: Record<Role, string> = {
  company: "/company",
  authority: "/authority",
  public: "/public",
  analyst: "/analyst",
};

const ROLE_BY_PATH: Record<string, Role> = {
  "/company": "company",
  "/recommendations": "company",
  "/compare": "company",
  "/land-route": "company",
  "/authority": "authority",
  "/public": "public",
  "/analyst": "analyst",
  "/methodology": "analyst",
  "/glossary": "public",
};

const PAGE_TITLES: Record<string, string> = {
  "/": "Overview",
  "/company": "Requirements",
  "/recommendations": "Recommendations",
  "/compare": "Compare sites",
  "/map": "3D map",
  "/applications": "Applications",
  "/land-route": "Land route",
  "/authority": "Impact simulator",
  "/public": "My district",
  "/analyst": "Dashboard",
  "/methodology": "Methodology",
  "/glossary": "Help & glossary",
};

const ICON_PATHS: Record<IconName, string[]> = {
  home: ["M3 10.5 12 3l9 7.5", "M5.5 9v11h13V9", "M9.5 20v-6h5v6"],
  building: ["M4 21V5l8-3v19", "M12 8h8v13", "M7 8v.01", "M7 12v.01", "M7 16v.01", "M16 12v.01", "M16 16v.01", "M2 21h20"],
  chart: ["M4 19V5", "M4 19h17", "m7 15 4-4 3 2 6-7", "M17 6h3v3"],
  map: ["m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z", "M9 3v15", "M15 6v15"],
  file: ["M6 3h8l5 5v13H6z", "M14 3v6h5", "M9 13h7", "M9 17h7"],
  pin: ["M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z", "M12 10h.01"],
  book: ["M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 1 4 17.5z", "M4 17.5A2.5 2.5 0 0 1 6.5 15H20", "M8 6h7"],
  compass: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z", "m15.5 8.5-2 5-5 2 2-5z"],
  menu: ["M4 6h16", "M4 12h16", "M4 18h16"],
  bell: ["M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9", "M10 21h4"],
  close: ["m6 6 12 12", "M18 6 6 18"],
};

/** Telugu labels apply to the public workspace only. */
const PUBLIC_NAV_KEYS: Record<string, string> = { "/public": "nav.myDistrict", "/map": "nav.map", "/glossary": "nav.help" };

function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {ICON_PATHS[name].map((path) => <path key={path} d={path} />)}
    </svg>
  );
}

function RoleSwitcher({ role, onChange }: { role: Role; onChange: (nextRole: Role) => void }) {
  return (
    <div>
      <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Workspace</p>
      <div role="group" aria-label="Select workspace role" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
        {ROLES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={role === item.id}
            onClick={() => onChange(item.id)}
            className={`relative rounded-lg px-2 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${role === item.id ? "text-brand" : "text-slate-600 hover:text-ink"}`}
          >
            {role === item.id && <motion.span layoutId="active-role" className="absolute inset-0 rounded-lg bg-white shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
            <span className="relative">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function SidebarContent({
  role,
  onRoleChange,
  onNavigate,
}: {
  role: Role;
  onRoleChange: (nextRole: Role) => void;
  onNavigate?: () => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="flex h-full flex-col bg-white">
      <NavLink to="/" onClick={onNavigate} className="flex h-[76px] items-center gap-3 border-b border-slate-100 px-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white">
          <Icon name="compass" className="h-6 w-6" />
        </span>
        <span>
          <span className="block text-lg font-bold leading-tight tracking-wide text-ink">ZEROVA</span>
          <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-wider text-muted">Resource intelligence</span>
        </span>
      </NavLink>

      <div className="border-b border-slate-100 px-4 py-4">
        <RoleSwitcher role={role} onChange={onRoleChange} />
      </div>

      <nav aria-label={`${ROLES.find((item) => item.id === role)?.label ?? "Workspace"} navigation`} className="flex-1 overflow-y-auto px-3 py-5">
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Workspace</p>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={role} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} transition={{ duration: 0.16 }} className="space-y-1">
            {NAV[role].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? "bg-brand-light text-brand" : "text-slate-600 hover:bg-slate-50 hover:text-ink"}`}
              >
                <Icon name={item.icon} className="h-[18px] w-[18px] shrink-0" />
                <span>{role === "public" && PUBLIC_NAV_KEYS[item.to] ? t(PUBLIC_NAV_KEYS[item.to]) : item.label}</span>
              </NavLink>
            ))}
          </motion.div>
        </AnimatePresence>
      </nav>

      <div className="border-t border-slate-100 px-5 py-4">
        <p className="text-xs font-medium text-ink">ZEROVA workspace</p>
        <p className="mt-1 text-xs text-muted">Decision support platform</p>
      </div>
    </div>
  );
}

function getPageTitle(pathname: string) {
  if (pathname.startsWith("/report/")) return "Project report";
  return PAGE_TITLES[pathname] ?? "ZEROVA";
}

const NOTICE_STATUSES: Record<Role, Application["status"][]> = {
  company: ["submitted", "under_review", "approved", "conditional", "rejected"],
  authority: ["submitted", "under_review"],
  // submitted proposals are private until the authority takes them up
  public: ["under_review", "approved", "conditional"],
  analyst: ["under_review", "approved", "conditional"],
};

/** The latest applications that matter to the current workspace. */
function Notifications({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const { data, error, loading } = useApi<Application[]>(() => (open ? api.applications() : Promise.resolve([])), [open]);
  const items = (data ?? [])
    .filter((a) => NOTICE_STATUSES[role].includes(a.status))
    .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))
    .slice(0, 5);

  return (
    <div className="relative">
      <Tooltip content="Notifications">
        <button
          type="button"
          aria-label="Notifications"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="relative rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <Icon name="bell" />
        </button>
      </Tooltip>
      {open && (
        <div className="fixed right-3 top-[68px] z-50 w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <p className="text-sm font-semibold text-ink">{role === "authority" ? "Waiting for a decision" : "Latest applications"}</p>
          {loading && <p className="mt-2 text-sm text-muted">Loading…</p>}
          {error && <p className="mt-2 text-sm text-rose-700">Could not load applications.</p>}
          {!loading && !error && items.length === 0 && <p className="mt-2 text-sm text-muted">Nothing new.</p>}
          <ul className="mt-2 space-y-1">
            {items.map((a) => (
              <li key={a.id}>
                <Link
                  to={role === "authority" ? `/authority?app=${a.id}` : role === "company" ? `/report/${a.id}` : `/public?district=${a.proposal.region_id}`}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
                >
                  <span className="block font-medium text-ink">{a.company}</span>
                  <span className="block text-xs text-muted">{a.id} · {a.status.replace("_", " ")} · {a.proposal.it_mw} MW</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function AppShell() {
  // Captured per render, so the page that is fading out keeps its own content. With <Outlet /> it would
  // already show the next page, which then loaded twice.
  const outlet = useOutlet();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [chosenRole, setRole] = useState<Role>(ROLE_BY_PATH[pathname] ?? "company");
  // Decided during this render. Waiting for the effect below would build a new page twice (once with the
  // old role), and the first copy's 3D map would be thrown away while still loading.
  const role = ROLE_BY_PATH[pathname] ?? chosenRole;
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const routeRole = ROLE_BY_PATH[pathname];
    if (routeRole) setRole(routeRole);
  }, [pathname]);

  const changeRole = (nextRole: Role) => {
    setRole(nextRole);
    setMobileNavOpen(false);
    navigate(ROLE_HOME[nextRole]);
  };

  const title = getPageTitle(pathname);
  const activeRole = ROLES.find((item) => item.id === role)?.label ?? "Company";

  return (
    <div className="min-h-screen bg-slate-50 text-ink lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200 lg:block print:hidden">
        <SidebarContent role={role} onRoleChange={changeRole} />
      </aside>

      <AnimatePresence>
        {mobileNavOpen && (
          <motion.div className="fixed inset-0 z-40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button type="button" className="absolute inset-0 bg-slate-950/40" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Main navigation"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 36 }}
              className="relative h-full w-[min(18rem,88vw)] shadow-2xl"
            >
              <SidebarContent role={role} onRoleChange={changeRole} onNavigate={() => setMobileNavOpen(false)} />
              <button type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation menu" className="absolute right-3 top-5 rounded-lg p-2 text-muted hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand">
                <Icon name="close" />
              </button>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation menu" className="rounded-lg p-2 text-muted hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand lg:hidden">
              <Icon name="menu" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-ink sm:text-lg">{title}</p>
              <p className="hidden text-xs text-muted sm:block">{activeRole} workspace</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            {USE_MOCK && <Chip className="hidden sm:inline-flex">Mock data</Chip>}
            <Tooltip content="Help and glossary">
              <Link to="/glossary" aria-label="Help and glossary" className="flex h-9 w-9 items-center justify-center rounded-lg text-base font-bold text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                ?
              </Link>
            </Tooltip>
            <Notifications key={`${role}:${pathname}`} role={role} />
            <span className="h-8 w-px bg-slate-200" aria-hidden="true" />
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-light text-sm font-semibold text-brand" aria-hidden="true">Z</span>
              <span className="hidden min-w-0 sm:block">
                <span className="block max-w-32 truncate text-sm font-semibold text-ink">Workspace user</span>
                <span className="block text-xs text-muted">{activeRole}</span>
              </span>
            </div>
          </div>
        </header>

        <main className="w-full flex-1 px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={`${role}:${pathname}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
                {outlet}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
}
