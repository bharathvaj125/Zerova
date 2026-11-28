import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useOutlet } from "react-router-dom";
import { Chip, Tooltip } from "../components/ui";
import { Emblem, Wordmark } from "../components/brand/Brand";
import { REPLAY_EVENT } from "../components/brand/IntroSplash";
import { useAuth, useUser } from "../context/auth";
import type { Application, DemoAccount, Role } from "../types";
import { api, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { useLanguage } from "../lib/i18n";
import { canOpen, ROLE_LABEL } from "../lib/access";

type IconName = "home" | "building" | "chart" | "map" | "file" | "pin" | "book" | "compass" | "cube" | "menu" | "bell" | "close";

const NAV: Record<Role, { to: string; label: string; icon: IconName }[]> = {
  company: [
    { to: "/", label: "Home", icon: "home" },
    { to: "/company", label: "Requirements", icon: "building" },
    { to: "/recommendations", label: "Recommendations", icon: "chart" },
    { to: "/compare", label: "Compare sites", icon: "compass" },
    { to: "/map", label: "3D map", icon: "map" },
    { to: "/authority", label: "3D impact preview", icon: "cube" },
    { to: "/applications", label: "My requests", icon: "file" },
    { to: "/land-route", label: "Land route", icon: "pin" },
    { to: "/glossary", label: "Help & glossary", icon: "book" },
  ],
  authority: [
    { to: "/", label: "Home", icon: "home" },
    { to: "/applications", label: "Incoming requests", icon: "file" },
    { to: "/authority", label: "Impact simulator", icon: "cube" },
    { to: "/map", label: "3D map", icon: "map" },
    { to: "/public", label: "District view", icon: "pin" },
    { to: "/analyst", label: "District comparison", icon: "chart" },
    { to: "/methodology", label: "Methodology", icon: "book" },
  ],
  public: [
    { to: "/", label: "Home", icon: "home" },
    { to: "/public", label: "My district", icon: "pin" },
    { to: "/map", label: "3D map", icon: "map" },
    { to: "/glossary", label: "Help & glossary", icon: "book" },
  ],
  analyst: [
    { to: "/", label: "Home", icon: "home" },
    { to: "/analyst", label: "Dashboard", icon: "chart" },
    { to: "/public", label: "District view", icon: "pin" },
    { to: "/map", label: "3D map", icon: "map" },
    { to: "/methodology", label: "Methodology", icon: "book" },
  ],
};

/** Telugu labels apply to the public workspace only. */
const PUBLIC_NAV_KEYS: Record<string, string> = { "/public": "nav.myDistrict", "/map": "nav.map", "/glossary": "nav.help" };

const ICON_PATHS: Record<IconName, string[]> = {
  home: ["M3 10.5 12 3l9 7.5", "M5.5 9v11h13V9", "M9.5 20v-6h5v6"],
  building: ["M4 21V5l8-3v19", "M12 8h8v13", "M7 8v.01", "M7 12v.01", "M7 16v.01", "M16 12v.01", "M16 16v.01", "M2 21h20"],
  chart: ["M4 19V5", "M4 19h17", "m7 15 4-4 3 2 6-7", "M17 6h3v3"],
  map: ["m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z", "M9 3v15", "M15 6v15"],
  file: ["M6 3h8l5 5v13H6z", "M14 3v6h5", "M9 13h7", "M9 17h7"],
  pin: ["M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z", "M12 10h.01"],
  book: ["M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 1 4 17.5z", "M4 17.5A2.5 2.5 0 0 1 6.5 15H20", "M8 6h7"],
  compass: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z", "m15.5 8.5-2 5-5 2 2-5z"],
  cube: ["m12 3 8 4.5v9L12 21l-8-4.5v-9z", "m4 7.5 8 4.5 8-4.5", "M12 12v9"],
  menu: ["M4 6h16", "M4 12h16", "M4 18h16"],
  bell: ["M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9", "M10 21h4"],
  close: ["m6 6 12 12", "M18 6 6 18"],
};

function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {ICON_PATHS[name].map((path) => <path key={path} d={path} />)}
    </svg>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const user = useUser();
  const { t } = useLanguage();
  return (
    <div className="zv-night flex h-full flex-col">
      <NavLink to="/" onClick={onNavigate} className="flex h-[76px] shrink-0 items-center gap-2 border-b border-white/10 px-4" aria-label="Zerova home">
        <Emblem className="w-12 shrink-0" />
        <span className="min-w-0">
          <Wordmark className="w-32" />
          <span className="mt-0.5 block text-[9px] font-medium uppercase tracking-[0.2em] text-lime-200/70">Site intelligence</span>
        </span>
      </NavLink>

      <div className="px-4 pt-4">
        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-lime-300">{ROLE_LABEL[user.role]}</p>
          <p className="truncate text-sm font-semibold text-white">{user.organisation ?? user.name}</p>
        </div>
      </div>

      <nav aria-label={`${ROLE_LABEL[user.role]} navigation`} className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV[user.role].map((item) => (
          <NavLink key={item.to} to={item.to} end={item.to === "/"} onClick={onNavigate} className="relative block">
            {({ isActive }) => (
              <span className={`relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all ${isActive ? "text-[#04210f]" : "text-emerald-50/80 hover:translate-x-1 hover:bg-white/10 hover:text-white"}`}>
                {isActive && <motion.span layoutId="nav-glow" className="absolute inset-0 rounded-lg bg-gradient-to-r from-lime-300 to-emerald-300 shadow-[0_0_22px_rgba(163,230,53,0.45)]" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                <Icon name={item.icon} className="relative h-[18px] w-[18px] shrink-0" />
                <span className="relative">{user.role === "public" && PUBLIC_NAV_KEYS[item.to] ? t(PUBLIC_NAV_KEYS[item.to]) : item.label}</span>
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 px-5 py-4 text-xs text-emerald-100/60">For sustainable data centres</div>
    </div>
  );
}

const TITLES: Record<string, string> = {
  "/": "Home", "/company": "Requirements", "/recommendations": "Recommendations", "/compare": "Compare sites",
  "/map": "3D map", "/land-route": "Land route", "/public": "District view", "/analyst": "District comparison",
  "/methodology": "Methodology", "/glossary": "Help & glossary",
};

function pageTitle(pathname: string, role: Role) {
  if (pathname.startsWith("/report/")) return "Decision report";
  const own = NAV[role].find((item) => item.to === pathname);
  return own?.label ?? TITLES[pathname] ?? "Zerova";
}

const NOTICE_STATUSES: Partial<Record<Role, Application["status"][]>> = {
  company: ["submitted", "under_review", "approved", "conditional", "rejected"],
  authority: ["submitted", "under_review"],
};

/** A company's latest requests, or what is waiting for the authority. */
function Notifications({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const { data, error, loading } = useApi<Application[]>(() => (open ? api.applications() : Promise.resolve([])), [open]);
  const items = (data ?? []).filter((a) => NOTICE_STATUSES[role]?.includes(a.status))
    .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at)).slice(0, 5);

  return (
    <div className="relative">
      <Tooltip content="Notifications">
        <button type="button" aria-label="Notifications" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="relative rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          <Icon name="bell" />
        </button>
      </Tooltip>
      {open && (
        <div className="fixed right-3 top-[68px] z-50 w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <p className="text-sm font-semibold text-ink">{role === "authority" ? "Waiting for a decision" : "Your latest requests"}</p>
          {loading && <p className="mt-2 text-sm text-muted">Loading…</p>}
          {error && <p className="mt-2 text-sm text-rose-700">Could not load requests.</p>}
          {!loading && !error && items.length === 0 && <p className="mt-2 text-sm text-muted">Nothing new.</p>}
          <ul className="mt-2 space-y-1">
            {items.map((a) => (
              <li key={a.id}>
                <Link to={role === "authority" ? `/authority?app=${a.id}` : `/report/${a.id}`} onClick={() => setOpen(false)} className="block rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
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

function AccountMenu() {
  const user = useUser();
  const { signOut, useDemo: switchTo } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const demos = useApi<DemoAccount[]>(() => (open ? api.demoAccounts() : Promise.resolve([])), [open]);
  const initials = (user.organisation ?? user.name).split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Account menu" className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-1 transition hover:bg-slate-100 sm:pr-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-lime-300 to-emerald-600 text-xs font-bold text-[#04210f]" aria-hidden="true">{initials}</span>
        <span className="hidden min-w-0 text-left sm:block">
          <span className="block max-w-40 truncate text-sm font-semibold text-ink">{user.name}</span>
          <span className="block text-xs text-muted">{ROLE_LABEL[user.role]}</span>
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.97 }} transition={{ duration: 0.16 }} className="fixed right-3 top-[68px] z-50 w-[min(19rem,calc(100vw-1.5rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl">
            <p className="text-sm font-semibold text-ink">{user.name}</p>
            <p className="text-xs text-muted">{ROLE_LABEL[user.role]}{user.organisation ? ` · ${user.organisation}` : ""} · @{user.username}</p>
            {(demos.data?.length ?? 0) > 0 && (
              <>
                <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Switch demo account</p>
                <ul className="mt-1">
                  {demos.data!.filter((a) => a.username !== user.username).map((a) => (
                    <li key={a.username}>
                      <button type="button" data-switch={a.username} onClick={() => switchTo(a).then(() => navigate("/")).catch((e: Error) => setError(e.message))} className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-brand-light">
                        <span className="font-medium text-ink">{a.organisation ?? ROLE_LABEL[a.role]}</span>
                        <span aria-hidden="true" className="text-brand">→</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {error && <p className="mt-1 text-xs text-rose-700" role="alert">{error}</p>}
            <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
              <button type="button" onClick={() => { setOpen(false); window.dispatchEvent(new Event(REPLAY_EVENT)); }} className="w-full rounded-lg px-2 py-1.5 text-left text-sm text-ink hover:bg-slate-50">▶ Replay intro</button>
              <button type="button" onClick={() => { navigate("/"); signOut(); }} className="w-full rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50">Sign out</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AppShell() {
  // Captured per render, so the page that is fading out keeps its own content. With <Outlet /> it would
  // already show the next page, which then loaded twice.
  const outlet = useOutlet();
  const { pathname, state } = useLocation();
  const user = useUser();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const refused = (state as { refused?: string } | null)?.refused;

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="min-h-screen bg-[#f3f9f5] text-ink lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block print:hidden">
        <SidebarContent />
      </aside>

      <AnimatePresence>
        {mobileNavOpen && (
          <motion.div className="fixed inset-0 z-40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button type="button" className="absolute inset-0 bg-slate-950/50" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />
            <motion.aside role="dialog" aria-modal="true" aria-label="Main navigation" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 360, damping: 36 }} className="relative h-full w-[min(18rem,88vw)] shadow-2xl">
              <SidebarContent onNavigate={() => setMobileNavOpen(false)} />
              <button type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation menu" className="absolute right-2 top-5 rounded-lg p-2 text-white/80 hover:bg-white/10">
                <Icon name="close" />
              </button>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between gap-3 border-b border-emerald-900/10 bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation menu" className="rounded-lg p-2 text-muted hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand lg:hidden">
              <Icon name="menu" />
            </button>
            <div className="min-w-0">
              <motion.p key={pathname} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="truncate text-base font-semibold text-ink sm:text-lg">{pageTitle(pathname, user.role)}</motion.p>
              <p className="hidden text-xs text-muted sm:block">{ROLE_LABEL[user.role]} workspace</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            {USE_MOCK && <Chip className="hidden sm:inline-flex">Mock data</Chip>}
            {canOpen(user.role, "/glossary") && (
              <Tooltip content="Help and glossary">
                <Link to="/glossary" aria-label="Help and glossary" className="flex h-9 w-9 items-center justify-center rounded-lg text-base font-bold text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink">?</Link>
              </Tooltip>
            )}
            {NOTICE_STATUSES[user.role] && <Notifications key={pathname} role={user.role} />}
            <span className="h-8 w-px bg-slate-200" aria-hidden="true" />
            <AccountMenu key={`menu-${pathname}`} />
          </div>
        </header>

        <main className="zv-aurora w-full flex-1 px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            {refused && <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900" role="status">Your account does not have access to that page, so you are on your home page.</p>}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={pathname} className="zv-page" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
                {outlet}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
}
