import type { SessionLandingMap } from "@/lib/session-landing-map";

export function DispersionMini({ chart }: { chart?: SessionLandingMap }) {
  if (!chart)
    return <span className="block text-xs text-muted-foreground">No measured landings</span>;
  const label =
    chart.inside +
    " of " +
    chart.count +
    " landings within " +
    chart.target +
    " of the line. Carry to " +
    chart.height +
    " and " +
    chart.width +
    " either side.";
  return (
    <span
      data-session-dispersion={chart.count}
      className="inline-flex min-w-0 flex-wrap items-center gap-2.5 text-xs tabular-nums"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 132 76"
        className="w-28 max-w-full shrink-0 rounded-lg border border-border"
      >
        <title>{label}</title>
        <rect width="132" height="76" fill="var(--muted)" />
        <rect
          x={66 - chart.band}
          width={2 * chart.band}
          height="76"
          fill="var(--ios-link, var(--primary))"
          opacity=".11"
        />
        <path
          d="M0 22H132M0 38H132M0 54H132M36 0V76M96 0V76"
          fill="none"
          stroke="currentColor"
          opacity=".15"
          strokeDasharray="2 3"
        />
        <path d="M66 0V76" stroke="currentColor" strokeOpacity=".65" strokeDasharray="4 2" />
        {chart.cells.map(({ x, y, count, near }) => (
          <circle
            key={x + "-" + y + String(near)}
            cx={6 + x * 4}
            cy={6 + y * 4}
            r={Math.min(4.6, 2.4 + Math.log2(count) * 0.52)}
            fill={
              near
                ? "var(--ios-link, var(--primary))"
                : "var(--ios-warning, var(--status-warning-foreground))"
            }
            stroke="var(--card)"
            strokeWidth=".8"
            opacity=".87"
          />
        ))}
      </svg>
      <span className="min-w-0 leading-4 text-muted-foreground">
        <strong className="block font-semibold text-foreground">
          {chart.inside} of {chart.count}
          <span className="sr-only"> landings </span>
        </strong>
        within ±{chart.target}
        <span className="sr-only">
          {" "}
          of the line. Carry to {chart.height}, {chart.width} either side.
        </span>
      </span>
    </span>
  );
}
