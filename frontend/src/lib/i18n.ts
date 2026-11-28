// English / Telugu for the public page and its navigation (work split: language toggle).
import { useCallback, useEffect, useState } from "react";
import en from "../i18n/en.json";
import te from "../i18n/te.json";

export type Language = "en" | "te";

const KEY = "zerova.language";
const EVENT = "zerova:language";
const TABLES: Record<Language, Record<string, string>> = { en, te };
let current: Language | null = null;

function read(): Language {
  if (current) return current;
  try {
    current = localStorage.getItem(KEY) === "te" ? "te" : "en";
  } catch {
    current = "en";
  }
  return current;
}

export function useLanguage() {
  const [language, setState] = useState<Language>(read);

  useEffect(() => {
    const sync = () => setState(read());
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);

  const setLanguage = useCallback((next: Language) => {
    current = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* the choice still applies until the page is reloaded */
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  /** Text for a key, with {placeholders} filled in. Falls back to English. */
  const t = useCallback(
    (key: string, values: Record<string, string | number> = {}) =>
      Object.entries(values).reduce(
        (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
        TABLES[language][key] ?? TABLES.en[key] ?? key,
      ),
    [language],
  );

  return { language, setLanguage, t };
}
