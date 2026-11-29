import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Link, NavLink, useLocation, useNavigate, useOutlet } from "react-router-dom";
import { Chip } from "../components/ui";
import ThemeSwitch from "../components/ThemeSwitch";
import LivingBackdrop from "../components/LivingBackdrop";
import { Emblem, Wordmark } from "../components/brand/Brand";
import { REPLAY_EVENT } from "../components/brand/IntroSplash";
import { useAuth, useUser } from "../context/auth";
import type { Application, DemoAccount, Role } from "../types";
import { api, USE_MOCK } from "../api/client";
import { useApi } from "../hooks/useApi";
import { useLanguage } from "../lib/i18n";
import { canOpen, ROLE_LABEL } from "../lib/access";

type IconName = "home" | "building" | "chart" | "map" | "file" | "pin" | "book" | "compass" | "cube" | "logout" | "bell";

const NAV: Record<Role, { to: string; label: string; icon: IconName }[]> = {
  company: [
    { to: "/", label: "Home", icon: "home" },
    { to: "/company", label: "Requirements", icon: "building" },
    { to: "/recommendations", label: "Recommendations", icon: "chart" },
    { to: "/compare", label: "Compare sites", icon: "compass" },
    { to: "/map", label: "3D map", icon: "map" },
    { to: "/authority", label: "3D impact preview", icon: "cube" },
    { to: "/land-route", label: "Land route", icon: "pin" },
    { to: "/glossary", label: "Help & glossary", icon: "book" },
  ],
  authority: [
    { to: "/", label: "Home", icon: "home" },
    { to: "/applications", label: "Requests register", icon: "file" },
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
  logout: ["M15 17l5-5-5-5", "M20 12H9", "M11 4H5v16h6"],
  bell: ["M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9", "M10 21h4"],
};

function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {ICON_PATHS[name].map((path) => <path key={path} d={path} />)}
    </svg>
  );
}

/** Shorter names for phones; wider screens show the full page name. */
const SHORT_LABEL: Record<string, string> = {
  "/company": "Needs", "/recommendations": "Matches", "/compare": "Compare", "/authority": "Impact",
  "/applications": "Requests", "/analyst": "Compare", "/public": "District", "/glossary": "Help", "/methodology": "Method",
};

/** The menu: a dock in its own strip at the bottom of the screen. Each page is an icon above its name, and the page you are on
 *  is the highlighted capsule. When the pages do not fit, it scrolls sideways and keeps the current one in view. */
function BottomDock() {
  const user = useUser();
  const { t } = useLanguage();
  const { pathname } = useLocation();
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = scroller.current;
    const active = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!box || !active) return;
    const offset = active.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft;
    box.scrollTo({ left: offset - (box.clientWidth - active.offsetWidth) / 2, behavior: "smooth" });
  }, [pathname]);

  return (
    <div className="relative z-30 flex shrink-0 justify-center border-t border-emerald-900/10 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 print:hidden">
      <motion.nav aria-label={`${ROLE_LABEL[user.role]} navigation`} initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 220, damping: 24, delay: 0.1 }}
        className="zv-bar zv-dock max-w-full rounded-3xl border border-lime-300/40">
        <div ref={scroller} className="zv-menu overflow-x-auto rounded-3xl px-2 py-1.5">
          <div className="mx-auto flex w-max">
            {NAV[user.role].map((item) => {
              const full = user.role === "public" && PUBLIC_NAV_KEYS[item.to] ? t(PUBLIC_NAV_KEYS[item.to]) : item.label;
              // translated public labels are already short, so they are used at every width
              const short = user.role === "public" ? full : SHORT_LABEL[item.to] ?? full;
              return (
                <NavLink key={item.to} to={item.to} end={item.to === "/"} title={full} className="group flex w-[72px] shrink-0 flex-col items-center gap-0.5 rounded-2xl sm:w-[108px]">
                  {({ isActive }) => (
                    <>
                      <span className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors ${isActive ? "text-[#04210f]" : "text-[#d1fae5] group-hover:bg-white/10 group-hover:text-white"}`}>
                        {isActive && <motion.span layoutId="menu-glow" className="zv-dock-active absolute inset-0 rounded-full bg-gradient-to-r from-lime-300 to-emerald-300" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                        <Icon name={item.icon} className="relative h-5 w-5" />
                      </span>
                      <span className={`max-w-full truncate px-1 text-[11px] font-semibold leading-tight ${isActive ? "text-white" : "text-[#ecfdf5]/75 group-hover:text-white"}`}>
                        <span className="sm:hidden">{short}</span>
                        <span className="hidden sm:inline">{full}</span>
                      </span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </div>
      </motion.nav>
    </div>
  );
}

const NOTICE_STATUSES: Partial<Record<Role, Application["status"][]>> = {
  authority: ["submitted", "under_review"],
};

const BAR_BUTTON = "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#ecfdf5] transition-colors hover:bg-white/10";

/** What is waiting for the authority. */
function Notifications({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const { data, error, loading } = useApi<Application[]>(() => (open ? api.applications() : Promise.resolve([])), [open]);
  const items = (data ?? []).filter((a) => NOTICE_STATUSES[role]?.includes(a.status))
    .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at)).slice(0, 5);

  return (
    <div className="relative">
      <button type="button" title="Notifications" aria-label="Notifications" aria-expanded={open} onClick={() => setOpen((value) => !value)} className={BAR_BUTTON}>
        <Icon name="bell" />
      </button>
      {open && (
        <div className="fixed right-3 top-[68px] z-50 max-h-[calc(100dvh-84px)] w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 text-ink shadow-xl">
          <p className="text-sm font-semibold text-ink">Waiting for a decision</p>
          {loading && <p className="mt-2 text-sm text-muted">Loading…</p>}
          {error && <p className="mt-2 text-sm text-rose-700">Could not load requests.</p>}
          {!loading && !error && items.length === 0 && <p className="mt-2 text-sm text-muted">Nothing new.</p>}
          <ul className="mt-2 space-y-1">
            {items.map((a) => (
              <li key={a.id}>
                <Link to={`/authority?app=${a.id}`} onClick={() => setOpen(false)} className="block rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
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
  const initials = user.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => { window.removeEventListener("pointerdown", outside); window.removeEventListener("keydown", escape); };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Account menu" className="flex h-11 items-center gap-2 rounded-full pl-1 pr-2 transition hover:bg-white/10">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-lime-300 to-emerald-500 text-xs font-bold text-[#04210f]" aria-hidden="true">{initials}</span>
        <span className="hidden min-w-0 text-left md:block">
          <span className="block max-w-40 truncate text-sm font-semibold leading-tight text-white">{user.name}</span>
          <span className="block max-w-40 truncate text-xs leading-tight text-[#d1fae5]/70">{user.organisation ?? ROLE_LABEL[user.role]}</span>
        </span>
        <span aria-hidden="true" className={`text-xs text-lime-300 transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.97 }} transition={{ duration: 0.16 }} className="fixed right-3 top-[68px] z-50 max-h-[calc(100dvh-84px)] w-[min(19rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 text-ink shadow-2xl">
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

/** Looks only: a light that follows the pointer across panels, and the measuring line showing how far the page is read. */
function useSurfaceEffects(page: RefObject<HTMLElement | null>, pathname: string) {
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = page.current;
    if (!box) return;
    let lit: HTMLElement | null = null;
    const light = (e: PointerEvent) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>(".zv-card");
      if (lit && lit !== card) { lit.style.removeProperty("--mx"); lit.style.removeProperty("--my"); }
      lit = card;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    const read = () => {
      const room = box.scrollHeight - box.clientHeight;
      line.current?.style.setProperty("--read", String(room > 8 ? box.scrollTop / room : 0));
    };
    read();
    if (pathname !== "/map" && pathname !== "/authority") box.addEventListener("pointermove", light, { passive: true });
    box.addEventListener("scroll", read, { passive: true });
    return () => { box.removeEventListener("pointermove", light); box.removeEventListener("scroll", read); };
  }, [page, pathname]);
  return line;
}

export default function AppShell() {
  // Captured per render, so the page that is fading out keeps its own content. With <Outlet /> it would
  // already show the next page, which then loaded twice.
  const outlet = useOutlet();
  const { pathname, state } = useLocation();
  const user = useUser();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const refused = (state as { refused?: string } | null)?.refused;

  const page = useRef<HTMLElement>(null);
  useEffect(() => { page.current?.scrollTo(0, 0); }, [pathname]);
  // the map pages carry heavy 3D drawing, so they get no decoration that costs graphics time
  const onMap = pathname === "/map" || pathname === "/authority";
  const progress = useSurfaceEffects(page, pathname);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#f3f9f5] text-ink print:block print:h-auto print:overflow-visible">
      {/* no overflow, filter or transform here: any of them would trap the pop-up menus inside the bar */}
      <header className="zv-bar relative z-40 shrink-0 shadow-lg shadow-emerald-950/20 print:hidden">
        <div ref={progress} className="zv-progress" aria-hidden="true"><i /></div>
        <div className="flex h-16 items-center justify-between gap-2 px-3 sm:px-5">
          <Link to="/" aria-label="Zerova home" className="flex min-w-0 items-center gap-2">
            <Emblem className="w-12 shrink-0" />
            <Wordmark className="w-24 shrink-0 sm:w-32" />
            <span className="ml-2 hidden rounded-full border border-lime-300/30 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-lime-200 lg:inline">{ROLE_LABEL[user.role]}</span>
          </Link>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {USE_MOCK && <Chip className="hidden md:inline-flex">Mock data</Chip>}
            <ThemeSwitch />
            {canOpen(user.role, "/glossary") && (
              <Link to="/glossary" title="Help and glossary" aria-label="Help and glossary" className={`${BAR_BUTTON} hidden text-base font-bold sm:flex`}>?</Link>
            )}
            {NOTICE_STATUSES[user.role] && <Notifications key={pathname} role={user.role} />}
            <AccountMenu key={`menu-${pathname}`} />
            <button type="button" onClick={() => { navigate("/"); signOut(); }} aria-label="Sign out" title="Sign out" className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-rose-300/40 px-2.5 text-sm font-semibold text-[#ffe4e6] transition hover:bg-rose-500/25">
              <Icon name="logout" className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main ref={page} id="page-scroll" className={`zv-aurora ${onMap ? "zv-quiet " : ""}min-h-0 w-full flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-7 lg:px-8 print:overflow-visible`}>
        {!onMap && <LivingBackdrop />}
        <div className="mx-auto w-full max-w-7xl">
          {refused && <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900" role="status">Your account does not have access to that page, so you are on your home page.</p>}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={pathname} className="zv-page" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
              {outlet}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      <BottomDock />
    </div>
  );
}
