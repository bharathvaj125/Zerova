// One drawing per topic, shown in a small tile beside the figure or bar it belongs to. Always laid out next to
// the text, never over it.
export type Topic =
  | "water" | "groundwater" | "stress" | "treated" | "reservoir" | "power" | "plant" | "land" | "people" | "density"
  | "datacentre" | "district" | "warning" | "check" | "evidence" | "impact" | "carbon";

const PATHS: Record<Topic, string[]> = {
  water: ["M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11Z", "M9 14a3 3 0 0 0 3 3"],
  groundwater: ["M3 9h18", "M12 3v6", "M9.5 6.5 12 9l2.5-2.5", "M3 14c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.500 6 0", "M3 19c2-1.5 4-1.500 6 0s4 1.500 6 0 4-1.500 6 0"],
  stress: ["M4 18a8 8 0 1 1 16 0", "m12 18 4-6", "M3 21h18"],
  treated: ["M7 7l3-4 3 5", "M17 9l3 5-3 4h-5", "M9 18H5l-2-4 3-5", "m14 15-2 3 2 3"],
  reservoir: ["M3 8l3 12h12l3-12", "M5 12c2-1.500 3.500-1.500 5.500 0s4 1.500 5.500 0l2.800-.800", "M8 4h8"],
  power: ["M13 2 4 14h7l-1 8 9-12h-7z"],
  plant: ["M3 21V10l6 4v-4l6 4V5h4l2 16z", "M7 18h.010", "M12 18h.010", "M17 18h.010"],
  land: ["m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z", "M9 3v15", "M15 6v15"],
  people: ["M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7Z", "M2.500 20c.700-3.700 3.200-5.500 6.500-5.500s5.800 1.800 6.500 5.500", "M16 4.500a3.500 3.500 0 0 1 0 6.500", "M18 14.800c2 .800 3.200 2.500 3.600 5.200"],
  density: ["M4 4h6v6H4z", "M14 4h6v6h-6z", "M4 14h6v6H4z", "M14 14h6v6h-6z"],
  datacentre: ["M4 4h16v6H4z", "M4 14h16v6H4z", "M8 7h.010", "M8 17h.010", "M12 7h5", "M12 17h5"],
  district: ["M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z", "M12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z"],
  warning: ["M12 3 2 20h20z", "M12 10v4", "M12 17h.010"],
  check: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z", "m8 12.500 2.700 2.700L16.500 9"],
  evidence: ["M6 3h8l5 5v13H6z", "M14 3v6h5", "m9 15 2 2 4-4"],
  impact: ["M4 19V5", "M4 19h17", "m7 15 4-4 3 2 6-7", "M17 6h3v3"],
  carbon: ["M7 18a4.500 4.500 0 0 1-.500-9 6 6 0 0 1 11.500 1.500A3.800 3.800 0 0 1 17 18z"],
};

const TONES: Record<Topic, string> = {
  water: "bg-sky-50 text-sky-800", groundwater: "bg-sky-50 text-sky-800", stress: "bg-amber-50 text-amber-800", treated: "bg-teal-50 text-teal-800",
  reservoir: "bg-sky-50 text-sky-800", power: "bg-amber-50 text-amber-800", plant: "bg-amber-50 text-amber-800", land: "bg-emerald-50 text-emerald-800",
  people: "bg-violet-50 text-violet-800", density: "bg-violet-50 text-violet-800", datacentre: "bg-brand-light text-brand", district: "bg-brand-light text-brand",
  warning: "bg-rose-50 text-rose-800", check: "bg-emerald-50 text-emerald-800", evidence: "bg-slate-100 text-slate-700", impact: "bg-brand-light text-brand",
  carbon: "bg-slate-100 text-slate-700",
};

/** Picks the drawing from the words of a label, for lists built from data. */
export function topicFor(label: string): Topic {
  const text = label.toLowerCase();
  const rules: [RegExp, Topic][] = [
    [/treated|sewage|reclaimed/, "treated"], [/groundwater/, "groundwater"], [/stress/, "stress"], [/reservoir|lake/, "reservoir"],
    [/water/, "water"], [/plant/, "plant"], [/power|grid|substation|capacity \(mw|mw/, "power"], [/per km|densit/, "density"],
    [/people|population/, "people"], [/land|plot|area/, "land"], [/data cent|facilit|project/, "datacentre"],
    [/not suitable|rejected|80%/, "warning"], [/confirm|evidence/, "evidence"], [/ready|approved/, "check"],
    [/district|site|sold/, "district"],
  ];
  return rules.find(([pattern]) => pattern.test(text))?.[1] ?? "impact";
}

/** The bare drawing, for use inside buttons and on dark boards. */
export function TopicGlyph({ topic, className = "h-4 w-4" }: { topic: Topic; className?: string }) {
  return (
    <svg aria-hidden="true" className={`shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[topic].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

export default function TopicIcon({ topic, size = "md" }: { topic: Topic; size?: "sm" | "md" }) {
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-lg ${TONES[topic]} ${size === "sm" ? "h-7 w-7" : "h-10 w-10"}`}>
      <TopicGlyph topic={topic} className={size === "sm" ? "h-4 w-4" : "h-5 w-5"} />
    </span>
  );
}
