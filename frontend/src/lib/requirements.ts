// The company's wizard answers, kept so the recommendations, comparison and map all use the same inputs.
// Stored in this browser only. Every access is guarded because storage can be blocked.
import type { Requirements } from "../types";

const KEY = "zerova.requirements";

export const DEFAULT_REQUIREMENTS: Requirements = { min_acres: 25, it_mw: 50 };

export function saveRequirements(requirements: Requirements): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(requirements));
  } catch {
    /* storage unavailable: the current page still receives the answers through navigation */
  }
}

export function loadRequirements(): Requirements | null {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    // answers saved before the budget question was removed must not keep filtering by it
    return parsed && typeof parsed === "object" ? { ...(parsed as Requirements), max_price_cr: null } : null;
  } catch {
    return null;
  }
}

const titleCase = (text: string) => text.replace(/\b\w/g, (letter) => letter.toUpperCase());

/** Short plain-language summary, shown wherever results depend on these answers. */
export function describeRequirements(r: Requirements, regionName?: string): string {
  return [
    regionName ?? (r.region ? titleCase(r.region.replace(/^tg-/, "").replaceAll("-", " ")) : "All districts"),
    r.min_acres ? `${r.min_acres} acres` : null,
    r.it_mw ? `${r.it_mw} MW IT` : null,
    r.water_mld ? `${r.water_mld} MLD water` : null,
    r.start_year ? `needed by ${r.start_year}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
