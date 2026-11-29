// The night-sky board from the home page, used to head the district and comparison pages.
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { Sky } from "./brand/Brand";
import { TopicGlyph, type Topic } from "./TopicIcon";

export interface HeroFact { label: string; value: ReactNode; colour?: string; topic?: Topic }

export default function PageHero({ eyebrow, title, text, controls, side, facts = [] }: {
  eyebrow: ReactNode;
  title: ReactNode;
  text?: ReactNode;
  controls?: ReactNode;
  side?: ReactNode;
  facts?: HeroFact[];
}) {
  return (
    <header className="zv-night zv-hero relative overflow-hidden rounded-3xl px-5 py-6 sm:px-8 sm:py-8">
      <Sky />
      <img src="/brand/horizon.webp" alt="" className="zv-horizon opacity-50" />
      <div className="relative z-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-lime-300">{eyebrow}</p>
          <h1 className="mt-2 text-2xl font-semibold leading-tight text-[#ffffff] sm:text-4xl">{title}</h1>
          {text && <p className="mt-2 max-w-2xl text-sm leading-6 text-[#d1fae5]">{text}</p>}
          {controls && <div className="mt-4 flex flex-wrap items-center gap-2">{controls}</div>}
        </div>
        {side && <div className="w-full shrink-0 lg:w-72">{side}</div>}
      </div>
      {facts.length > 0 && (
        <dl className="relative z-10 mt-6 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          {facts.map((fact, i) => (
            <motion.div key={fact.label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 + i * 0.08 }} whileHover={{ y: -3 }}
              className="rounded-xl border border-white/15 bg-black/30 px-3.5 py-3" style={{ borderLeft: `3px solid ${fact.colour ?? "#bef264"}` }}>
              <dt className="flex items-center gap-1.5 text-xs text-[#d1fae5]">{fact.topic && <span style={{ color: fact.colour ?? "#bef264" }}><TopicGlyph topic={fact.topic} /></span>}{fact.label}</dt>
              <dd className="mt-1 text-lg font-bold leading-snug text-[#ffffff] sm:text-xl">{fact.value}</dd>
            </motion.div>
          ))}
        </dl>
      )}
    </header>
  );
}
