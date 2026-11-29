// Line drawings used where the pages had emoji, which look different on every device.
const PATHS: Record<string, string[]> = {
  "⚡": ["M13 2 4 14h7l-1 8 9-12h-7z"],
  "💧": ["M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11Z"],
  "♻️": ["M7 7l3-4 3 5", "M17 9l3 5-3 4h-5", "M9 18H5l-2-4 3-5", "m14 15-2 3 2 3"],
  "🌍": ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M3 12h18", "M12 3c3 3 3 15 0 18", "M12 3c-3 3-3 15 0 18"],
  "🏢": ["M4 21V4h10v17", "M14 9h6v12", "M7 8h4", "M7 12h4", "M7 16h4", "M2 21h20"],
  "🌿": ["M5 19c0-9 6-14 15-14 0 9-5 14-13 14z", "M5 20 14 11"],
  "💼": ["M3 8h18v12H3z", "M9 8V5h6v3", "M3 13h18"],
  "🏭": ["M3 21V10l6 4v-4l6 4V5h4l2 16z", "M7 18h.01", "M12 18h.01", "M17 18h.01"],
};

export default function Glyph({ icon, className = "h-4 w-4" }: { icon: string; className?: string }) {
  const paths = PATHS[icon];
  if (!paths) return <span aria-hidden="true">{icon}</span>;
  return (
    <svg aria-hidden="true" className={`shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {paths.map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
