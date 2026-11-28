// The ONLY place the frontend talks to the backend.
// Mock mode (default) serves src/mocks/*.json so every page works before the backend is running.
// Real API: create frontend/.env.local with  VITE_USE_MOCK=false  and run the backend on :8000.
import type {
  Application, FeatureCollection, FixOption, Footprint, Projection, Proposal, PublicView,
  Requirements, SimulateResult, SiteVerification,
} from "../types";

export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";
const BASE = import.meta.env.VITE_API_BASE ?? "/api";

const mocks = import.meta.glob("../mocks/*.json", { eager: true, import: "default" }) as Record<string, unknown>;

function mock<T>(name: string): Promise<T> {
  const data = mocks[`../mocks/${name}.json`];
  if (data === undefined) return Promise.reject(new Error(`No mock named ${name}.json`));
  // small delay so loading states are visible during development
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(data) as T), 250));
}

async function http<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

const call = <T,>(mockName: string, method: string, path: string, body?: unknown) =>
  USE_MOCK ? mock<T>(mockName) : http<T>(method, path, body);

export const api = {
  presets: () => call<Record<string, unknown>>("presets", "GET", "/presets"),
  regions: () => call<Record<string, unknown>[]>("regions", "GET", "/regions"),
  facilities: () => call<Record<string, unknown>[]>("facilities", "GET", "/facilities"),
  layer: (name: "districts" | "sites" | "datacentres" | "substations" | "reservoirs" | "stp") =>
    call<FeatureCollection>(`layer_${name}`, "GET", `/layers/${name}`),
  footprint: (p: Proposal) => call<Footprint>("footprint", "POST", "/footprint", p),
  recommend: (req: Requirements) => call<SiteVerification[]>("recommend", "POST", "/recommend", req),
  verify: (siteId: string) => call<Record<string, unknown>>("verify", "GET", `/sites/${siteId}/verify`),
  simulate: (p: Proposal) => call<SimulateResult>("simulate", "POST", "/simulate", p),
  optimise: (p: Proposal) => call<FixOption[]>("optimise", "POST", "/optimise", p),
  projection: (p: Proposal, growth: "low" | "base" | "high" = "base") =>
    call<Projection>("projection", "POST", "/projection", { proposal: p, growth }),
  applications: () => call<Application[]>("applications", "GET", "/applications"),
  submitApplication: (company: string, proposal: Proposal, siteId?: string) =>
    call<Application>("application", "POST", "/applications", { company, proposal, site_id: siteId }),
  decideApplication: (id: string, status: Application["status"], conditions: string[] = []) =>
    call<Application>("application", "PATCH", `/applications/${id}`, { status, conditions }),
  publicView: (regionId: string) => call<PublicView>("public", "GET", `/public/${regionId}`),
  analystSummary: () => call<Record<string, unknown>>("analyst", "GET", "/analyst/summary"),
  feedback: (message: string, district?: string) =>
    call<{ ok: boolean }>("feedback", "POST", "/feedback", { message, district }),
};

// The demo proposal used across pages (50 MW AI data centre, work split page 3).
export const DEMO_PROPOSAL: Proposal = {
  region_id: "hyd-south", site_id: "demo-site-a", dc_type: "ai", it_mw: 50, utilization: 0.8,
  cooling: "custom", pue_annual: 1.4, pue_peak: 1.4, wue: 0.8, reclaimed_share: 0,
  campus_acres: 25, start_year: 2027, phases: 1,
};
