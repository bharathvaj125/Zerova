// Light, dark, or follow the device. The choice is remembered in this browser.
import { useCallback, useEffect, useState } from "react";

export type ThemeChoice = "system" | "light" | "dark";
const KEY = "zerova.theme"; // index.html reads the same key before the app loads, so there is no flash
const EVENT = "zerova:theme";
let choice: ThemeChoice | null = null;

function read(): ThemeChoice {
  if (choice) return choice;
  try {
    const saved = localStorage.getItem(KEY);
    choice = saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    choice = "system";
  }
  return choice;
}

const deviceIsDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

function apply(): boolean {
  const dark = read() === "dark" || (read() === "system" && deviceIsDark());
  document.documentElement.classList.toggle("dark", dark);
  return dark;
}

export function useTheme() {
  const [state, setState] = useState(() => ({ theme: read(), dark: apply() }));

  useEffect(() => {
    const sync = () => setState({ theme: read(), dark: apply() });
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", sync);
    window.addEventListener(EVENT, sync);
    sync();
    return () => {
      media.removeEventListener("change", sync);
      window.removeEventListener(EVENT, sync);
    };
  }, []);

  const setTheme = useCallback((next: ThemeChoice) => {
    choice = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* the choice still applies until the page is reloaded */
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { theme: state.theme, dark: state.dark, setTheme };
}
