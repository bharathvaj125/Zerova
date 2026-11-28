import { motion } from "framer-motion";
import { useTheme, type ThemeChoice } from "../lib/theme";

const OPTIONS: { id: ThemeChoice; label: string; path: string }[] = [
  { id: "system", label: "Match device", path: "M4 5h16v11H4zM9 20h6M12 16v4" },
  { id: "light", label: "Light", path: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19" },
  { id: "dark", label: "Dark", path: "M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500Z" },
];

const Icon = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
);

/** On a dark bar. Narrow screens get one button that steps through the three choices. */
export default function ThemeSwitch({ id = "theme" }: { id?: string }) {
  const { theme, setTheme } = useTheme();
  const current = OPTIONS.find((o) => o.id === theme)!;
  const next = OPTIONS[(OPTIONS.indexOf(current) + 1) % OPTIONS.length];
  return (
    <>
      <div role="group" aria-label="Colour theme" className="hidden items-center gap-0.5 rounded-full border border-white/15 bg-white/5 p-0.5 sm:flex">
        {OPTIONS.map((o) => (
          <button key={o.id} type="button" title={o.label} aria-label={`${o.label} theme`} aria-pressed={theme === o.id} onClick={() => setTheme(o.id)} className={`relative flex h-7 w-7 items-center justify-center rounded-full ${theme === o.id ? "text-[#04210f]" : "text-[#ecfdf5]/75 hover:text-white"}`}>
            {theme === o.id && <motion.span layoutId={`${id}-thumb`} className="absolute inset-0 rounded-full bg-lime-300" />}
            <span className="relative"><Icon path={o.path} /></span>
          </button>
        ))}
      </div>
      <button type="button" aria-label={`Theme: ${current.label}. Change to ${next.label}`} onClick={() => setTheme(next.id)} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-[#ecfdf5] sm:hidden">
        <Icon path={current.path} />
      </button>
    </>
  );
}
