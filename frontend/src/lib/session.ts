// The signed-in session, kept in this browser. Storage can be blocked, so every access is guarded
// and the session also lives in memory.
import type { Session } from "../types";
import { wording } from "./wording";

const KEY = "zerova.session";
export const SESSION_EVENT = "zerova:session";
let current: Session | null | undefined;

export function getSession(): Session | null {
  if (current !== undefined) return current;
  try {
    const raw = localStorage.getItem(KEY);
    current = raw ? (JSON.parse(wording(raw)) as Session) : null; // a saved sign-in takes the current wording
  } catch {
    current = null;
  }
  return current;
}

export function setSession(next: Session | null, reason?: "expired"): void {
  current = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
    // one person's wizard answers must not show up for the next account on this browser
    if (!next) localStorage.removeItem("zerova.requirements");
  } catch {
    /* the session still works until the page is closed */
  }
  window.dispatchEvent(new CustomEvent(SESSION_EVENT, { detail: reason }));
}
