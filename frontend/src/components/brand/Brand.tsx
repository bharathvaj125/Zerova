// The team's Zerova logo as live pieces: the emblem (floating, glowing, orbiting), the name and the sky.
import "./brand.css";

export const TAGLINE = "Zero Environmental Harm · Vision & Analytics";
export const SUBLINE = "For sustainable data centres";

export function Emblem({ className = "", alive = true, orbit = false }: { className?: string; alive?: boolean; orbit?: boolean }) {
  return (
    <span className={`zv-emblem ${alive ? "zv-alive" : ""} ${className}`}>
      <img src="/brand/emblem.webp" alt="" width={591} height={464} />
      {orbit && (
        <svg className="zv-orbit" viewBox="0 0 160 120" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="zv-orbit-light" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#bef264" />
              <stop offset="1" stopColor="#22d3ee" />
            </linearGradient>
          </defs>
          <ellipse className="zv-track" cx="80" cy="62" rx="76" ry="44" transform="rotate(-14 80 62)" />
          <ellipse className="zv-trail" cx="80" cy="62" rx="76" ry="44" transform="rotate(-14 80 62)" pathLength={420} />
        </svg>
      )}
    </span>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return <img src="/brand/wordmark.webp" alt="Zerova" width={992} height={274} className={`h-auto ${className}`} />;
}

const SPARKS = Array.from({ length: 22 }, (_, i) => ({
  left: `${(i * 47) % 100}%`,
  size: `${4 + ((i * 7) % 9)}px`,
  time: `${9 + ((i * 5) % 11)}s`,
  delay: `${-((i * 13) % 17)}s`,
  drift: `${((i % 5) - 2) * 34}px`,
  leaf: i % 4 === 0,
}));

/** Drifting leaves and points of light. Decoration only. */
export function Sky() {
  return (
    <div className="zv-sky" aria-hidden="true">
      {SPARKS.map((s, i) => (
        <span
          key={i}
          className={`zv-spark ${s.leaf ? "zv-leaf" : ""}`}
          style={{ left: s.left, "--size": s.leaf ? "11px" : s.size, "--time": s.time, "--delay": s.delay, "--drift": s.drift } as React.CSSProperties}
        />
      ))}
    </div>
  );
}

const ICONS = [
  // smart site selection: a pin over layered land
  "M24 6a9 9 0 0 0-9 9c0 7 9 15 9 15s9-8 9-15a9 9 0 0 0-9-9Zm0 12.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7ZM8 32l16 8 16-8M13 29.5 8 32m27-2.500 5 2.500",
  // impact analytics: rising bars with a leaf
  "M9 40V28h6v12M21 40V20h6v20M33 40V26h6v14M6 40h36M30 17c0-7 5-10 11-10 0 7-4 11-11 10Z",
  // sustainable planning: a shield with a leaf
  "M24 5 9 11v12c0 10 7 17 15 20 8-3 15-10 15-20V11L24 5Zm-6 25c0-9 6-13 13-13 0 9-5 14-13 13Zm0 0 8-8",
  // greener tomorrow: city and trees
  "M16 40V20h8v20M24 40V10h9v30M33 40V24h7v16M6 40h36M10 40v-6m0 0a4 4 0 1 0 0-9 4 4 0 0 0 0 9Z",
];
export const JOURNEY = ["Smart site selection", "Impact analytics", "Sustainable planning", "Greener tomorrow"];

export function JourneyIcon({ index, className = "h-9 w-9" }: { index: number; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[index]} />
    </svg>
  );
}
