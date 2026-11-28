export interface GaugeProps {
  /** The value supplied by the caller; this component only renders it. */
  value: number | null;
  label: string;
  min?: number;
  max?: number;
  /** Formats the displayed value without changing the underlying value. */
  formatValue?: (value: number | null) => string;
  markers?: number[];
  className?: string;
}

export function Gauge({
  value,
  label,
  min = 0,
  max = 1.2,
  formatValue = (current) => current === null ? "Unknown" : `${(current * 100).toFixed(1)}%`,
  markers = [0.8, 1],
  className = "",
}: GaugeProps) {
  const range = max - min;
  const visualValue = value === null || range <= 0
    ? 0
    : Math.max(0, Math.min(100, ((value - min) / range) * 100));

  // pressure thresholds: below 80% ok, 80 to under 100% warning, 100% and above breach
  const fill = value === null ? "bg-unknown" : value >= 1 ? "bg-breach" : value >= 0.8 ? "bg-warning" : "bg-ok";

  return (
    <div className={`min-w-0 ${className}`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
        <span className="font-medium text-ink">{label}</span>
        <span className="text-muted">{formatValue(value)}</span>
      </div>
      <div
        className="relative h-2.5 rounded-full bg-slate-100"
        role="meter"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value === null ? undefined : value}
        aria-valuetext={formatValue(value)}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${fill}`}
          style={{ width: `${visualValue}%` }}
        />
        {markers.map((marker) => {
          const position = range <= 0 ? 0 : Math.max(0, Math.min(100, ((marker - min) / range) * 100));
          return <span key={marker} aria-hidden="true" className="absolute inset-y-0 w-px bg-ink/40" style={{ left: `${position}%` }} />;
        })}
      </div>
    </div>
  );
}
