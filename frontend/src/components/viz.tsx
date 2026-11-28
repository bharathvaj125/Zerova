// Small animated pieces shared by the district, comparison and methodology pages.
import { animate, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

/** A number that runs up (or down) to its new value. */
export function CountUp({ value, digits = 0 }: { value: number; digits?: number }) {
  const reduced = useReducedMotion();
  const from = useRef(0);
  const [shown, setShown] = useState(reduced ? value : 0);
  useEffect(() => {
    if (reduced) {
      setShown(value);
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.9, ease: "easeOut",
      onUpdate: (v) => { from.current = v; setShown(v); },
    });
    return () => controls.stop();
  }, [value, reduced]);
  return <>{shown.toLocaleString(undefined, { maximumFractionDigits: digits })}</>;
}

/** Green below 80% of a limit, amber up to the limit, red at or over it. */
export const pressureColour = (ratio: number) => (ratio >= 1 ? "#e5484d" : ratio >= 0.8 ? "#e8930c" : "#1fa866");

/** A ring filled to the share of a limit that is used. */
export function Ring({ ratio, size = 112, label }: { ratio: number; size?: number; label: string }) {
  const radius = 44;
  const length = 2 * Math.PI * radius;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${label}: ${Math.round(ratio * 100)}% of the limit`} className="shrink-0">
      <circle cx="50" cy="50" r={radius} fill="none" stroke="currentColor" strokeWidth="9" className="text-slate-200" />
      <motion.circle
        cx="50" cy="50" r={radius} fill="none" strokeWidth="9" strokeLinecap="round" transform="rotate(-90 50 50)"
        strokeDasharray={length}
        initial={{ strokeDashoffset: length, stroke: pressureColour(ratio) }}
        animate={{ strokeDashoffset: length * (1 - Math.min(ratio, 1)), stroke: pressureColour(ratio) }}
        transition={{ duration: 0.9, ease: "easeOut" }}
      />
      <text x="50" y="56" textAnchor="middle" fontSize="20" fontWeight="700" fill="currentColor" className="text-ink">{Math.round(ratio * 100)}%</text>
    </svg>
  );
}

/** A horizontal bar with marker lines, for example groundwater categories. */
export function Meter({ value, max, colour, marks = [] }: { value: number; max: number; colour: string; marks?: number[] }) {
  return (
    <div className="relative h-3 overflow-hidden rounded-full bg-slate-100">
      <motion.div className="absolute inset-y-0 left-0 rounded-full" style={{ background: colour }} initial={{ width: 0 }} animate={{ width: `${Math.min(value / max, 1) * 100}%` }} transition={{ duration: 0.8 }} />
      {marks.map((mark) => <div key={mark} className="absolute inset-y-0 w-px bg-ink/50" style={{ left: `${(mark / max) * 100}%` }} />)}
    </div>
  );
}

/** CGWB's categories for the stage of groundwater extraction. */
export function groundwaterClass(stage: number): { label: string; colour: string } {
  if (stage > 100) return { label: "Over-exploited", colour: "#e5484d" };
  if (stage > 90) return { label: "Critical", colour: "#f2703d" };
  if (stage > 70) return { label: "Semi-critical", colour: "#e8930c" };
  return { label: "Safe", colour: "#1fa866" };
}
