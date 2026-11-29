// Which pages each role gets. The server enforces the same rules (backend/app/auth.py);
// this only keeps people away from pages that would be refused or are of no use to them.
import type { Role } from "../types";

export const ROLE_LABEL: Record<Role, string> = {
  company: "Data centre investor / planner",
  authority: "Government authority",
  public: "Public",
  analyst: "Sustainability analyst",
};

/** In a sentence: what the account is for. Shown on sign-in and on the home page. */
export const ROLE_PROMISE: Record<Role, string> = {
  company: "Find the most sustainable places for your data centre and see its impact before you buy land.",
  authority: "Record requests received offline, test their impact in 3D and decide.",
  public: "See which data centres are coming to your district and what they will use.",
  analyst: "Compare districts: what each one gives and what it gets back.",
};

const ALLOWED: Record<Role, string[]> = {
  company: ["/", "/company", "/recommendations", "/compare", "/map", "/authority", "/land-route", "/glossary",
    "/methodology"],
  authority: ["/", "/authority", "/applications", "/report", "/map", "/public", "/analyst", "/glossary", "/methodology"],
  public: ["/", "/public", "/map", "/glossary", "/methodology"],
  analyst: ["/", "/analyst", "/public", "/map", "/glossary", "/methodology"],
};

export function canOpen(role: Role, path: string): boolean {
  const pathname = path.split("?")[0];
  const base = pathname === "/" ? "/" : `/${pathname.split("/")[1]}`;
  return ALLOWED[role].includes(base);
}

/** Data centre investors and planners (role id "company") and the authority work with candidate sites and the planning engine. */
export const canPlan = (role: Role) => role === "company" || role === "authority";
