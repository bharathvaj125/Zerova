import type { CSSProperties } from "react";

export interface ScoreDialProps {
  /** A caller-provided value; no score is computed by this component. */
  value: number | null;
  label: string;
  max?: number;
  size?: number;
  formatValue?: (value: number | null) => string;
  className?: string;
}

export function ScoreDial({
  value,
  label,
  max = 100,
  size = 112,
  formatValue = (current) => current === null ? "—" : String(current),
  className = "",
}: ScoreDialProps) {
  const strokeWidth = Math.max(5, size * 0.075);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = value === null || max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));
  const dialStyle = { "--dial-size": `${size}px` } as CSSProperties;

  return (
    <div className={`inline-flex flex-col items-center gap-2 text-center ${className}`} style={dialStyle}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg className="h-full w-full -rotate-90" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" className="text-slate-100" strokeWidth={strokeWidth} />
          {value !== null && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="currentColor"
              className="text-brand"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - progress)}
            />
          )}
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-lg font-bold tabular-nums text-ink" aria-hidden="true">
          {formatValue(value)}
        </span>
      </div>
      <span className="text-sm font-medium text-muted" role="img" aria-label={`${label}: ${formatValue(value)}`}>
        {label}
      </span>
    </div>
  );
}
