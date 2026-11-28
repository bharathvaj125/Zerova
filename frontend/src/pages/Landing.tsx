import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Card, Chip } from "../components/ui";

const CHALLENGES = [
  {
    code: "POWER",
    title: "Increasing electricity consumption",
    description: "Understand grid capacity and energy constraints before a site decision is made.",
  },
  {
    code: "WATER",
    title: "Water scarcity",
    description: "Bring local water availability and competing demand into the planning process.",
  },
  {
    code: "LAND",
    title: "Unsuitable land selection",
    description: "Screen for land that aligns with project requirements and local conditions.",
  },
  {
    code: "IMPACT",
    title: "Environmental impact",
    description: "Make resource pressures visible before development decisions are final.",
  },
];

const STEPS = [
  { number: "01", title: "Enter Requirements", description: "Describe the facility, land and infrastructure needs." },
  { number: "02", title: "Verify Resources", description: "Review evidence about power, water and site conditions." },
  { number: "03", title: "Discover Suitable Sites", description: "Compare candidate locations against project requirements." },
  { number: "04", title: "Evaluate Environmental Impact", description: "Explore resource pressures and impacts before proceeding." },
];

const FEATURES = [
  {
    index: "01",
    title: "Intelligent Site Recommendations",
    description: "Compare candidate sites against operational needs and local resource context.",
    tag: "Site selection",
  },
  {
    index: "02",
    title: "3D Impact Simulation",
    description: "Explore how a proposed development may interact with its surrounding region.",
    tag: "Scenario planning",
  },
  {
    index: "03",
    title: "Resource Intelligence",
    description: "Bring land, water and energy evidence into one decision-making workspace.",
    tag: "Verified context",
  },
  {
    index: "04",
    title: "Sustainability Analytics",
    description: "Review resource constraints and environmental considerations with clarity.",
    tag: "Clear decisions",
  },
];

const ROLES = [
  {
    title: "Company",
    description: "Find and compare sites that align with your project requirements.",
    to: "/company",
    label: "Site planning",
  },
  {
    title: "Authority",
    description: "Review proposals and explore regional impact scenarios.",
    to: "/authority",
    label: "Review & simulate",
  },
  {
    title: "Public",
    description: "Explore district information and understand what is changing locally.",
    to: "/public",
    label: "Community view",
  },
  {
    title: "Analyst",
    description: "Review regional signals, data sources and methodology.",
    to: "/analyst",
    label: "Regional insight",
  },
];

const reveal = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.55, ease: "easeOut" as const } },
};

export default function Landing() {
  return (
    <div id="top" className="space-y-16 pb-10 sm:space-y-20 lg:space-y-24">
      <nav aria-label="Landing page navigation" className="flex min-h-14 items-center justify-between gap-4 border-b border-slate-200/80 pb-3">
        <Link to="/" aria-label="ZEROVA home" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-base font-bold text-white">Z</span>
          <span>
            <span className="block text-sm font-bold tracking-wide text-ink">ZEROVA</span>
            <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted">Site intelligence</span>
          </span>
        </Link>
        <div className="hidden items-center gap-6 md:flex">
          <a href="#challenges" className="text-sm font-medium text-slate-600 transition-colors hover:text-brand">The challenge</a>
          <a href="#how-it-works" className="text-sm font-medium text-slate-600 transition-colors hover:text-brand">How it works</a>
          <a href="#platform" className="text-sm font-medium text-slate-600 transition-colors hover:text-brand">Platform</a>
        </div>
        <Link to="/company" className="hidden min-h-10 items-center justify-center rounded-lg bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0f5859] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:inline-flex">
          Open workspace <span aria-hidden="true" className="ml-2">→</span>
        </Link>
      </nav>

      <section aria-labelledby="hero-title" className="grid items-center gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12">
        <motion.div initial="hidden" animate="visible" variants={reveal} className="max-w-2xl">
          <Chip className="mb-5">LAND · WATER · ENERGY INTELLIGENCE</Chip>
          <h1 id="hero-title" className="text-4xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-[3.5rem]">
            Building a Sustainable Future for Data Centres.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
            Intelligent site selection powered by land, water and energy intelligence. Making data centre development more sustainable, transparent and responsible.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/company" className="inline-flex min-h-12 items-center justify-center rounded-lg bg-brand px-5 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-[#0f5859] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              Explore Zerova <span aria-hidden="true" className="ml-2">→</span>
            </Link>
            <a href="#how-it-works" className="inline-flex min-h-12 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-ink transition-colors hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              Discover How It Works
            </a>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200 pt-5 text-xs font-medium text-slate-500">
            <span>Evidence-led site planning</span>
            <span aria-hidden="true" className="hidden h-1 w-1 rounded-full bg-brand sm:block" />
            <span>Built for shared decisions</span>
          </div>
        </motion.div>

        <motion.figure
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="relative min-w-0 overflow-hidden rounded-xl bg-slate-200"
        >
          <img
            src="https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1500&q=85"
            alt="Rows of server racks inside a modern data centre"
            className="aspect-[4/3] w-full object-cover sm:aspect-[16/10]"
            fetchPriority="high"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent px-5 pb-5 pt-20 text-white sm:px-7 sm:pb-7">
            <figcaption className="max-w-sm text-sm font-medium leading-6 sm:text-base">
              Better site decisions start with a clearer view of local resources.
            </figcaption>
            <p className="mt-2 text-xs font-medium text-white/75">Land · Water · Energy</p>
          </div>
        </motion.figure>
      </section>

      <motion.section
        id="challenges"
        aria-labelledby="challenges-title"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.12 }}
        variants={{ visible: { transition: { staggerChildren: 0.08 } } }}
      >
        <div className="mb-7 max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-brand">Why better planning matters</p>
          <h2 id="challenges-title" className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Data centre growth brings connected challenges.</h2>
          <p className="mt-3 leading-7 text-slate-600">Responsible development starts by understanding the pressures around a potential site, not just the needs inside the fence.</p>
          <p className="mt-4 rounded-lg border border-brand/20 bg-brand-light px-4 py-3 text-sm leading-6 text-ink">
            Data centres used about <strong>415 TWh</strong> of electricity worldwide in 2024. The IEA projects about <strong>945 TWh by 2030</strong>.{" "}
            <a href="https://www.iea.org/reports/energy-and-ai/executive-summary" target="_blank" rel="noreferrer" className="font-semibold text-brand underline">IEA, Energy and AI</a>
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {CHALLENGES.map((item) => (
            <motion.div key={item.code} variants={reveal}>
              <Card className="h-full border-slate-200/90 p-5 transition-all hover:-translate-y-1 hover:border-brand/30 hover:shadow-md">
                <span className="inline-flex rounded-md bg-brand-light px-2 py-1 text-[10px] font-bold tracking-wider text-brand">{item.code}</span>
                <h3 className="mt-4 text-base font-semibold leading-6 text-ink">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{item.description}</p>
              </Card>
            </motion.div>
          ))}
        </div>
      </motion.section>

      <motion.section
        id="how-it-works"
        aria-labelledby="workflow-title"
        className="-mx-4 bg-white px-4 py-10 sm:-mx-6 sm:px-6 sm:py-12 lg:-mx-8 lg:px-8"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.12 }}
        variants={{ visible: { transition: { staggerChildren: 0.08 } } }}
      >
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-brand">A clearer path forward</p>
              <h2 id="workflow-title" className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">How it works</h2>
              <p className="mt-3 leading-7 text-slate-600">Move from project needs to a more informed view of site suitability and impact.</p>
            </div>
            <Link to="/company" className="text-sm font-semibold text-brand hover:text-[#0f5859] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              Start with requirements <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {STEPS.map((step) => (
              <motion.div key={step.number} variants={reveal}>
                <Card className="h-full border-transparent bg-slate-50 p-5">
                  <span className="text-xs font-bold tabular-nums text-brand">STEP {step.number}</span>
                  <h3 className="mt-5 text-base font-semibold text-ink">{step.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{step.description}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      <motion.section
        id="platform"
        aria-labelledby="platform-title"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.12 }}
        variants={{ visible: { transition: { staggerChildren: 0.08 } } }}
      >
        <div className="mb-7 max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-brand">One connected platform</p>
          <h2 id="platform-title" className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">From site discovery to impact review.</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {FEATURES.map((feature) => (
            <motion.div key={feature.index} variants={reveal}>
              <Card className="flex h-full flex-col justify-between gap-7 p-5 sm:flex-row sm:items-end sm:p-6">
                <div className="max-w-xl">
                  <span className="text-xs font-bold tabular-nums text-brand">{feature.index}</span>
                  <h3 className="mt-3 text-lg font-semibold text-ink">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{feature.description}</p>
                </div>
                <Chip className="self-start whitespace-nowrap sm:self-auto">{feature.tag}</Chip>
              </Card>
            </motion.div>
          ))}
        </div>
      </motion.section>

      <section aria-labelledby="roles-title" className="border-t border-slate-200 pt-10 sm:pt-12">
        <div className="mb-7 max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-brand">One shared view, distinct perspectives</p>
          <h2 id="roles-title" className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Choose your workspace</h2>
          <p className="mt-3 leading-7 text-slate-600">Start from the view that fits your role in the site decision.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {ROLES.map((role) => (
            <Link key={role.title} to={role.to} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              <Card className="h-full transition-all group-hover:-translate-y-1 group-hover:border-brand/40 group-hover:shadow-md group-focus-visible:border-brand">
                <Chip>{role.label}</Chip>
                <h3 className="mt-4 text-lg font-semibold text-ink">{role.title}</h3>
                <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">{role.description}</p>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand">
                  Open {role.title} workspace <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">→</span>
                </span>
              </Card>
            </Link>
          ))}
        </div>
      </section>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 text-xs text-muted">
        <span>ZEROVA · Data Centre Site Intelligence</span>
        <a href="#top" className="font-medium text-slate-600 hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Back to top ↑</a>
      </footer>
    </div>
  );
}
