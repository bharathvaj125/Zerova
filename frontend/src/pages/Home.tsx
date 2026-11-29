// Each role's starting page: what needs attention, and where to go next.
import TopicIcon, { topicFor } from "../components/TopicIcon";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { Emblem, JOURNEY, JourneyIcon, Sky } from "../components/brand/Brand";
import { useUser } from "../context/auth";
import { useApi } from "../hooks/useApi";
import { ROLE_LABEL, ROLE_PROMISE } from "../lib/access";
import { DEFAULT_REQUIREMENTS, loadRequirements } from "../lib/requirements";
import type { Application, PublicView, Role, User } from "../types";

interface Stat { label: string; value: number | null; suffix?: string; note?: string }

const ACTIONS: Record<Role, { to: string; title: string; text: string }[]> = {
  company: [
    { to: "/company", title: "Enter your requirements", text: "Land, power and water your data centre needs." },
    { to: "/recommendations", title: "See recommended sites", text: "Checked for land, water and power, then ranked." },
    { to: "/authority", title: "See the impact in 3D", text: "What your facility does to the area, with water and cooling choices." },
    { to: "/map", title: "Explore the 3D map", text: "Land, water and power around each site." },
  ],
  authority: [
    { to: "/authority?new=1", title: "Record a request", text: "Enter one that arrived offline." },
    { to: "/applications", title: "Open the register", text: "Every recorded request and decision." },
    { to: "/map?view=impact", title: "All districts in 3D", text: "Water, power and data centres across 33 districts." },
    { to: "/analyst", title: "Compare districts", text: "Burden against benefit." },
  ],
  public: [
    { to: "/public", title: "See what is coming", text: "Projects, jobs and what they will use." },
    { to: "/map", title: "Explore the 3D map", text: "District pressure, water and power." },
    { to: "/glossary", title: "Understand the terms", text: "Plain-language help, and send a correction." },
  ],
  analyst: [
    { to: "/analyst", title: "Open the dashboard", text: "Compare districts and download the data." },
    { to: "/map?view=impact", title: "All districts in 3D", text: "Water, power and data centres across 33 districts." },
    { to: "/public", title: "District detail", text: "What the public sees, district by district." },
    { to: "/methodology", title: "Check the method", text: "Formulas, thresholds and sources." },
  ],
};

function count(apps: Application[], ...statuses: Application["status"][]) {
  return apps.filter((a) => statuses.includes(a.status)).length;
}

async function loadStats(user: User): Promise<Stat[]> {
  if (user.role === "company") {
    const saved = loadRequirements();
    const sites = await api.recommend(saved ?? DEFAULT_REQUIREMENTS);
    const of = (...groups: string[]) => sites.filter((s) => groups.includes(s.group)).length;
    const note = saved ? "For your requirements" : "For example requirements";
    return [
      { label: "Sites ready to pursue", value: of("viable"), note },
      { label: "Sites with evidence to confirm", value: of("to_confirm"), note },
      { label: "Sites that work with a design change", value: of("needs_change"), note },
      { label: "Sites not suitable", value: of("excluded"), note },
    ];
  }
  if (user.role === "authority") {
    const apps = await api.applications();
    return [
      { label: "Waiting for your decision", value: count(apps, "submitted", "under_review") },
      { label: "Sites marked sold", value: apps.filter((a) => a.site_id && (a.status === "approved" || a.status === "conditional")).length },
      { label: "Approved, with or without conditions", value: count(apps, "approved", "conditional") },
      { label: "Rejected", value: count(apps, "rejected") },
    ];
  }
  if (user.role === "public") {
    const view: PublicView = await api.publicView(user.district_id ?? "tg-rangareddy");
    const used = (v: number | null | undefined) => (v == null ? null : Math.round(v * 100));
    const spare = (r?: { used: number | null; limit: number | null }) => (r?.used == null || r.limit == null ? null : Math.round(r.limit - r.used));
    return [
      { label: `Data centre projects listed in ${view.district ?? view.name}`, value: view.projects.length },
      // estimated districts all start from the same assumed share in use, so show the room left instead
      ...(view.pilot
        ? [
            { label: "Of the district's power limit in use", value: used(view.resources.grid_mw?.pressure), suffix: "%", note: "Limit is simulated" },
            { label: "Of the district's freshwater limit in use", value: used(view.resources.freshwater_mld?.pressure), suffix: "%", note: "Limit is simulated" },
          ]
        : [
            { label: "MW of spare grid power", value: spare(view.resources.grid_mw), note: "Zerova estimate, not official" },
          ]),
      { label: "Jobs publicly disclosed", value: view.jobs_disclosed },
    ];
  }
  const summary = await api.analystSummary();
  const rows = (summary.regions ?? []) as { facilities: number | null; groundwater_stage_pct: number | null; applications: number | null; jobs_disclosed: number | null }[];
  const jobs = rows.map((r) => r.jobs_disclosed).filter((v): v is number => v !== null);
  return [
    { label: "Districts compared", value: rows.length },
    { label: "Listed data centres", value: rows.reduce((n, r) => n + (r.facilities ?? 0), 0) },
    { label: "Districts with groundwater figures", value: rows.filter((r) => r.groundwater_stage_pct !== null).length },
    { label: "Jobs publicly disclosed", value: jobs.length ? jobs.reduce((a, b) => a + b, 0) : null },
  ];
}

function CountUp({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const motionValue = useMotionValue(0);
  const [shown, setShown] = useState(reduced ? value : 0);
  useEffect(() => {
    if (reduced) { setShown(value); return; }
    const controls = animate(motionValue, value, { duration: 1.1, ease: "easeOut", onUpdate: (v) => setShown(Math.round(v)) });
    return () => controls.stop();
  }, [value, reduced, motionValue]);
  return <>{shown.toLocaleString()}</>;
}

export default function Home() {
  const user = useUser();
  const stats = useApi(() => loadStats(user), [user.username]);
  const district = user.district_id ? `?district=${user.district_id}` : "";

  return (
    <div className="space-y-6">
      <section className="zv-night relative overflow-hidden rounded-3xl px-6 py-8 sm:px-10 sm:py-10">
        <Sky />
        <img src="/brand/horizon.webp" alt="" className="zv-horizon opacity-60" />
        <div className="relative z-10 flex flex-col-reverse items-center gap-4 text-center md:flex-row md:justify-between md:text-left">
          <div className="max-w-xl">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-lime-300">{ROLE_LABEL[user.role]}</p>
            <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">
              Welcome, <span className="zv-gradient-text">{user.organisation ?? user.name}</span>
            </h1>
            <p className="mt-3 text-sm leading-6 text-emerald-50/90 sm:text-base">{ROLE_PROMISE[user.role]}</p>
          </div>
          <Emblem orbit className="w-40 shrink-0 sm:w-56" />
        </div>
      </section>

      <section aria-label="At a glance" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(stats.data?.filter((item) => item.value !== null) ?? Array.from({ length: 4 }, () => null)).map((stat, i) => (
          <motion.div key={stat?.label ?? i} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.08 }} whileHover={{ y: -4 }} className="zv-card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            {stat ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-3xl font-bold tabular-nums text-brand"><CountUp value={stat.value ?? 0} />{stat.suffix}</p>
                  <TopicIcon topic={topicFor(stat.label)} />
                </div>
                <p className="mt-1 text-sm leading-5 text-muted">{stat.label}</p>
                {stat.note && <p className="mt-1 text-[11px] text-slate-500">{stat.note}</p>}
              </>
            ) : (
              <div className="h-16 animate-pulse rounded-lg bg-emerald-900/5" />
            )}
          </motion.div>
        ))}
      </section>
      {stats.error && <p className="rounded-lg bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">Could not load the figures: {stats.error}</p>}

      <section aria-label="What you can do" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {ACTIONS[user.role].map((action, i) => (
          <motion.div key={action.to} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.08 }} whileHover={{ y: -6 }}>
            <Link to={action.to === "/public" ? `/public${district}` : action.to} className="zv-card group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-lime-200 to-emerald-300 text-emerald-950 transition-transform duration-300 group-hover:rotate-6 group-hover:scale-110"><JourneyIcon index={i} className="h-6 w-6" /></span>
              <span className="mt-3 text-base font-semibold text-ink">{action.title}</span>
              <span className="mt-1 flex-1 text-sm leading-6 text-muted">{action.text}</span>
              <span className="mt-3 text-sm font-semibold text-brand">Open <span className="inline-block transition-transform group-hover:translate-x-1.5">→</span></span>
            </Link>
          </motion.div>
        ))}
      </section>

      <section className="zv-night relative overflow-hidden rounded-3xl px-6 py-7">
        <ol className="relative z-10 grid grid-cols-2 gap-5 sm:grid-cols-4">
          {JOURNEY.map((label, i) => (
            <motion.li key={label} initial={{ opacity: 0, scale: 0.85 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.15 }} className="flex flex-col items-center gap-2 text-center">
              <span className="text-lime-300 drop-shadow-[0_0_10px_rgba(163,230,53,0.7)]"><JourneyIcon index={i} /></span>
              <span className="text-sm font-medium text-emerald-50">{label}</span>
            </motion.li>
          ))}
        </ol>
        <p className="relative z-10 mt-5 border-t border-white/10 pt-4 text-center text-sm leading-6 text-emerald-50/80">
          Data centres used about <strong className="text-white">415 TWh</strong> of electricity worldwide in 2024. The IEA projects about <strong className="text-white">945 TWh by 2030</strong>.{" "}
          <a href="https://www.iea.org/reports/energy-and-ai/executive-summary" target="_blank" rel="noreferrer" className="font-semibold text-lime-300 underline">IEA, Energy and AI</a>
        </p>
      </section>
    </div>
  );
}
