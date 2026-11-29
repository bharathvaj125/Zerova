// The ONLY place the frontend talks to the backend.
// Mock mode (default) serves src/mocks/*.json so every page works before the backend is running.
// Real API: create frontend/.env.local with  VITE_USE_MOCK=false  and run the backend on :8000.
import { getSession, setSession } from "../lib/session";
import { wording } from "../lib/wording";
import type {
  Choice, DemoAccount, Session, SignUpRequest, User,
  Application, FeatureCollection, FixOption, Footprint, LayerName, Nearby, PointCheck, Projection, Proposal, PublicView,
  Requirements, SimulateResult, SiteVerification, Suggestion,
} from "../types";

export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";
const BASE = import.meta.env.VITE_API_BASE ?? "/api";

// Loaded on demand, so big map layers are only downloaded by the pages that use them
const mocks = import.meta.glob("../mocks/*.json", { import: "default" }) as Record<string, () => Promise<unknown>>;

async function mock<T>(name: string): Promise<T> {
  const load = mocks[`../mocks/${name}.json`];
  if (!load) throw new Error(`No mock named ${name}.json`);
  const data = await load();
  // small delay so loading states are visible during development
  await new Promise((resolve) => setTimeout(resolve, 250));
  return structuredClone(data) as T;
}

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function http<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = getSession()?.token;
  const headers: Record<string, string> = {};
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) {
    const detail = await res.text().then((body) => (JSON.parse(wording(body)) as { detail?: unknown }).detail).catch(() => null);
    // an expired or unknown session signs the visitor out; a wrong password on the sign-in form does not
    if (res.status === 401 && token && path !== "/auth/signin") setSession(null, "expired");
    throw new ApiError(typeof detail === "string" ? detail : `${method} ${path} failed: ${res.status}`, res.status);
  }
  return JSON.parse(wording(await res.text())) as T;
}

const call = <T,>(mockName: string, method: string, path: string, body?: unknown) =>
  USE_MOCK ? mock<T>(mockName) : http<T>(method, path, body);

export const api = {
  signIn: (username: string, password: string) => http<Session>("POST", "/auth/signin", { username, password }),
  signUp: (body: SignUpRequest) => http<Session>("POST", "/auth/signup", body),
  me: () => http<User>("GET", "/auth/me"),
  demoAccounts: () => http<DemoAccount[]>("GET", "/auth/demo-accounts"),
  presets: () => call<Record<string, unknown>>("presets", "GET", "/presets"),
  regions: () => call<Record<string, unknown>[]>("regions", "GET", "/regions"),
  facilities: () => call<Record<string, unknown>[]>("facilities", "GET", "/facilities"),
  layer: (name: LayerName) => call<FeatureCollection>(`layer_${name}`, "GET", `/layers/${name}`),
  footprint: (p: Proposal) => call<Footprint>("footprint", "POST", "/footprint", p),
  recommend: (req: Requirements) => call<SiteVerification[]>("recommend", "POST", "/recommend", req),
  verify: (siteId: string) => call<Record<string, unknown>>("verify", "GET", `/sites/${siteId}/verify`),
  /** Needs the real backend. */
  nearby: (siteId: string) => http<Nearby>("GET", `/sites/${siteId}/nearby`),
  /** Needs the real backend: there is no mock for an arbitrary point. */
  verifyPoint: (lat: number, lon: number) => http<PointCheck>("GET", `/verify-point?lat=${lat}&lon=${lon}`),
  simulate: (p: Proposal) => call<SimulateResult>("simulate", "POST", "/simulate", p),
  optimise: (p: Proposal) => call<FixOption[]>("optimise", "POST", "/optimise", p),
  /** Fix options + AI-written advice for the authority (advice.source tells you "ai" or "template"). */
  suggest: (p: Proposal) => call<Suggestion>("suggest", "POST", "/suggest", p),
  projection: (p: Proposal, growth: "low" | "base" | "high" = "base") =>
    call<Projection>("projection", "POST", "/projection", { proposal: p, growth }),
  applications: () => call<Application[]>("applications", "GET", "/applications"),
  application: (id: string) => call<Application>("application", "GET", `/applications/${id}`),
  /** Authority only: enter a request that arrived offline. */
  recordApplication: (company: string, proposal: Proposal, siteId: string, landVerified: boolean, reference: string) =>
    call<Application>("application", "POST", "/applications", { company, proposal, site_id: siteId, land_verified: landVerified, reference }),
  /** Water and cooling options for this design at this place. */
  choices: (p: Proposal) => http<Choice[]>("POST", "/choices", p),
  sites: () => call<Record<string, unknown>[]>("sites", "GET", "/sites"),
  /** Pass `proposal` when approving a modified design (an applied fix); it replaces the submitted one. */
  decideApplication: (id: string, status: Application["status"], conditions: string[] = [], proposal?: Proposal, landVerified?: boolean) =>
    call<Application>("application", "PATCH", `/applications/${id}`, { status, conditions, proposal, land_verified: landVerified }),
  publicView: (regionId: string) => call<PublicView>("public", "GET", `/public/${regionId}`),
  analystSummary: () => call<Record<string, unknown>>("analyst", "GET", "/analyst/summary"),
  feedback: (message: string, district?: string) =>
    call<{ ok: boolean }>("feedback", "POST", "/feedback", { message, district }),
};

// The demo proposal used across pages (50 MW AI data centre, work split page 3).
export const DEMO_PROPOSAL: Proposal = {
  region_id: "tg-rangareddy", site_id: "demo-site-a", dc_type: "ai", it_mw: 50, utilization: 0.8,
  cooling: "custom", pue_annual: 1.4, pue_peak: 1.4, wue: 0.8, reclaimed_share: 0,
  campus_acres: 25, start_year: 2027, phases: 1,
};
