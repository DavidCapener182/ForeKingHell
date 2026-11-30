"use client";

import { useId, useState } from "react";

import type {
  ClubProgressComparison,
  ProgressHistoryPoint,
  ProgressMetric,
  ProgressMetricId,
  ProgressSample,
} from "@/lib/club-progress-comparison";

const evidenceLabels = {
  early: "Early indication",
  provisional: "Provisional",
  supported: "Well supported",
  insufficient: "Insufficient evidence",
};

const directionLabels = {
  improving: "Improving",
  stable: "Stable",
  mixed: "Mixed",
  declining: "Declining",
};

const signalLabels = {
  improving: "Favourable change",
  stable: "Within typical variation",
  declining: "Unfavourable change",
  observed: "Observed only",
  unavailable: "Not measurable",
};

const signalTone = {
  improving: "text-emerald-800 dark:text-emerald-300",
  stable: "text-muted-foreground",
  declining: "text-destructive",
  observed: "text-muted-foreground",
  unavailable: "text-muted-foreground",
};

const summaryMetricIds = new Set<ProgressMetricId>(["carry", "straight", "offline"]);

const historyMetrics = [
  { id: "carry", label: "Median carry", unit: "yd" },
  { id: "ballSpeed", label: "Median ball speed", unit: "mph" },
  { id: "offline", label: "Median absolute offline", unit: "yd" },
  { id: "spread", label: "Middle-60% carry spread", unit: "yd" },
] as const;

const oneDecimal = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const signed = new Intl.NumberFormat("en-GB", {
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const shortDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

function showDate(value: string, short = false) {
  return (short ? shortDateFormat : dateFormat).format(new Date(value));
}

function dateRange({ from, to }: ProgressSample) {
  if (!from || !to) return "No eligible dates";
  return from === to ? showDate(from) : `${showDate(from)} to ${showDate(to)}`;
}

function formatLevel(value: number | null, unit: ProgressMetric["unit"]) {
  if (value === null) return "Unavailable";
  return `${oneDecimal.format(value)}${unit === "pp" ? "%" : ` ${unit}`}`;
}

export function clubProgressLabel(comparison: ClubProgressComparison) {
  if (!comparison.direction) return "More comparable shots needed";
  if (comparison.direction === "stable") return "Broadly consistent";

  const carry = comparison.metrics.find((metric) => metric.id === "carry")?.signal;
  const straight = comparison.metrics.find((metric) => metric.id === "straight")?.signal;
  const offline = comparison.metrics.find((metric) => metric.id === "offline")?.signal;
  const accuracy =
    (straight === "improving" && offline !== "declining") ||
    (offline === "improving" && straight !== "declining");
  if (comparison.direction === "improving" && carry === "improving" && accuracy) {
    return "Better carry and accuracy";
  }
  if (comparison.direction === "mixed" && carry === "declining" && accuracy) {
    return "Better accuracy, shorter carry";
  }

  return directionLabels[comparison.direction];
}

export function ClubProgressOverview({
  clubs,
  activeClub,
  onSelect,
}: {
  clubs: ReadonlyArray<{ id: string; label: string; comparison: ClubProgressComparison }>;
  activeClub: string;
  onSelect: (clubId: string) => void;
}) {
  if (clubs.length === 0) return null;

  return (
    <ul aria-label="Club progress overview" className="flex flex-wrap gap-2">
      {clubs.map(({ id, label, comparison }) => (
        <li key={id}>
          <button
            type="button"
            aria-pressed={activeClub === id}
            onClick={() => onSelect(id)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-left text-sm hover:bg-muted aria-pressed:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span className="block font-semibold">{label}</span>
            <span className="block text-xs text-muted-foreground">
              {clubProgressLabel(comparison)} · {evidenceLabels[comparison.evidence]}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function SampleAudit({ title, sample }: { title: string; sample: ProgressSample }) {
  const exclusions = Object.entries(sample.exclusions)
    .filter(([, count]) => count > 0)
    .sort((left, right) => right[1] - left[1]);

  return (
    <div className="min-w-0 rounded-lg border border-border/70 bg-muted/25 p-3">
      <h5 className="font-semibold text-foreground">{title}</h5>
      <p className="mt-1 tabular-nums">
        {sample.included} of {sample.inspected} inspected shots used · {sample.sessionCount}{" "}
        {sample.sessionCount === 1 ? "session" : "sessions"} · {sample.dayCount}{" "}
        {sample.dayCount === 1 ? "day" : "days"}
      </p>
      <p>{dateRange(sample)}</p>
      <p className="break-words">{sample.contextLabel}</p>
      {exclusions.length ? (
        <ul className="mt-2 list-inside list-disc">
          {exclusions.map(([label, count]) => (
            <li key={label}>
              {count} {label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function MetricTile({ metric }: { metric: ProgressMetric }) {
  return (
    <div className="min-w-0 rounded-lg border border-border/60 bg-muted/30 p-3">
      <dt className="text-xs font-medium text-muted-foreground">{metric.label}</dt>
      <dd className={`mt-1 text-lg font-semibold tabular-nums ${signalTone[metric.signal]}`}>
        {metric.delta === null ? (
          <span className="text-sm">No comparable change</span>
        ) : (
          <>
            {signed.format(metric.delta).replace("-", "−")}{" "}
            <span className="text-xs font-medium">{metric.unit}</span>
          </>
        )}
      </dd>
      <dd className="mt-1 text-xs tabular-nums text-muted-foreground">
        {formatLevel(metric.baseline, metric.unit)} → {formatLevel(metric.current, metric.unit)}
      </dd>
      <dd className="mt-1 text-xs text-muted-foreground">
        {metric.baselineCount} earlier · {metric.currentCount} current
      </dd>
      <dd className="mt-2 text-xs leading-relaxed">
        <span className={`font-semibold ${signalTone[metric.signal]}`}>
          {signalLabels[metric.signal]}.
        </span>{" "}
        {metric.explanation}
      </dd>
    </div>
  );
}

export function ProgressSummary({
  clubLabel,
  comparison,
  plotShotCount,
  plotContext,
}: {
  clubLabel: string;
  comparison: ClubProgressComparison;
  plotShotCount?: number;
  plotContext?: string;
}) {
  const primaryMetrics = comparison.metrics.filter((metric) => summaryMetricIds.has(metric.id));
  const extraMetrics = comparison.metrics.filter((metric) => !summaryMetricIds.has(metric.id));
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            {clubLabel} ·{" "}
            {comparison.mode === "configuration" ? "Configuration test" : "Recent form"}
          </p>
          <h4 className="mt-1 text-xl font-semibold">{comparison.headline}</h4>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="text-muted-foreground">Direction</dt>
            <dd className="font-semibold">
              {comparison.direction ? directionLabels[comparison.direction] : "Not established"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Evidence</dt>
            <dd className="font-semibold">{evidenceLabels[comparison.evidence]}</dd>
          </div>
        </dl>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{comparison.description}</p>
      <p className="mt-2 text-xs tabular-nums text-muted-foreground">
        {comparison.current.included} current vs {comparison.baseline.included} earlier shots
        {typeof plotShotCount === "number" ? (
          <>
            {" "}
            · {plotShotCount} in chart{plotContext ? ` (${plotContext})` : ""}
          </>
        ) : null}
      </p>
      {primaryMetrics.length ? (
        <dl className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3">
          {primaryMetrics.map((metric) => (
            <MetricTile key={metric.id} metric={metric} />
          ))}
        </dl>
      ) : null}
      {extraMetrics.length ? (
        <details className="mt-3">
          <summary className="w-fit cursor-pointer rounded-sm text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            More measures: speed, carry spread and strike
          </summary>
          <dl className="mt-2 grid grid-cols-2 gap-2 xl:grid-cols-4">
            {extraMetrics.map((metric) => (
              <MetricTile key={metric.id} metric={metric} />
            ))}
          </dl>
        </details>
      ) : null}
      <p className="mt-4 rounded-lg border-l-2 border-primary bg-muted/30 px-3 py-2 text-sm leading-relaxed">
        <strong>Next practice:</strong> {comparison.recommendation}{" "}
        <a href="/practice" className="whitespace-nowrap font-semibold text-primary underline">
          Open Practice Planner
        </a>
      </p>
      <details className="mt-4 text-xs text-muted-foreground">
        <summary className="w-fit cursor-pointer rounded-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          How these shots were selected
        </summary>
        <p className="mb-2 mt-2 leading-relaxed">
          Chart filters change the plot, not the comparison sample. Counts for each metric can be
          lower when a measurement is missing or unreliable. Earlier history scans up to 300 recent
          attempts per club over 180 days.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <SampleAudit title="Current" sample={comparison.current} />
          <SampleAudit title="Earlier baseline" sample={comparison.baseline} />
        </div>
      </details>
    </div>
  );
}

export function CarryDistribution({
  current,
  baseline,
}: {
  current: ProgressSample["carryBand"];
  baseline: ProgressSample["carryBand"];
}) {
  const id = useId();
  const bands = [
    ...(baseline ? [{ color: "text-muted-foreground", name: "Earlier", values: baseline }] : []),
    ...(current ? [{ color: "text-primary", name: "Current", values: current }] : []),
  ];

  if (bands.length !== 2) {
    return (
      <section aria-labelledby={id} className="min-w-0 rounded-xl border border-border p-3">
        <h5 id={id} className="text-sm font-semibold">
          Carry distribution
        </h5>
        <p className="mt-1 text-xs text-muted-foreground">
          Both samples need usable carry readings to show the comparison.
        </p>
      </section>
    );
  }

  const lo = Math.min(...bands.map(({ values }) => values.p20));
  const hi = Math.max(...bands.map(({ values }) => values.p80));
  const margin = Math.max(1, (hi - lo) * 0.07);
  const min = Math.max(0, Math.floor(lo - margin));
  const max = Math.ceil(hi + margin);
  const x = (value: number) => 75 + ((value - min) / (max - min)) * 263;

  return (
    <section aria-labelledby={id} className="min-w-0 rounded-xl border border-border p-3">
      <h5 id={id} className="text-sm font-semibold">
        Carry distribution
      </h5>
      <p className="mt-1 text-xs text-muted-foreground">
        Bars show the middle 60% of carry distances. Dots mark the medians.
      </p>
      <svg className="mt-2 block w-full max-h-48" viewBox="0 0 352 104" aria-hidden="true">
        {bands.map(({ color, name, values }, index) => {
          const y = 20 + index * 35;
          return (
            <g key={name} className={color}>
              <text x="2" y={y + 4} fill="currentColor" fontSize="12">
                {name}
              </text>
              <line x1="75" x2="338" y1={y} y2={y} stroke="currentColor" opacity=".17" />
              <line
                x1={x(values.p20)}
                x2={x(values.p80)}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeWidth="10"
                strokeLinecap="round"
                opacity=".45"
              />
              <circle cx={x(values.median)} cy={y} r="5" fill="currentColor" />
            </g>
          );
        })}
        <g className="text-muted-foreground" fill="currentColor" fontSize="11">
          <text x="75" y="94">
            {min} yd
          </text>
          <text x="338" y="94" textAnchor="end">
            {max} yd
          </text>
        </g>
      </svg>
      <dl className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
        {bands.map(({ name, values }) => (
          <div key={name}>
            <dt className="font-medium text-foreground">{name}</dt>
            <dd className="tabular-nums">
              {oneDecimal.format(values.median)} yd median
              <br />
              {oneDecimal.format(values.p20)}–{oneDecimal.format(values.p80)} yd P20–P80
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function PerformanceTimeline({ history }: { history: ProgressHistoryPoint[] }) {
  const headingId = useId();
  const points = [...history].sort((a, b) => a.date.localeCompare(b.date)).slice(-12);
  const available = historyMetrics.filter(({ id }) =>
    points.some((point) => Number.isFinite(point.values[id])),
  );
  const [requestedMetric, setRequestedMetric] = useState<ProgressMetricId>("carry");
  const metric = available.find(({ id }) => id === requestedMetric) ?? available[0];
  if (!metric) return null;
  const readings = points.flatMap((point, index) => {
    const value = point.values[metric.id];
    return typeof value === "number" && Number.isFinite(value) ? [{ ...point, index, value }] : [];
  });
  const minReading = Math.min(...readings.map(({ value }) => value));
  const maxReading = Math.max(...readings.map(({ value }) => value));
  const pad = Math.max(1, (maxReading - minReading) * 0.15);
  const min = Math.max(0, Math.floor(minReading - pad));
  const max = Math.ceil(maxReading + pad);
  const x = (index: number) => (points.length < 2 ? 200 : 56 + (index / (points.length - 1)) * 278);
  const y = (value: number) => 117 - ((value - min) / (max - min)) * 98;

  return (
    <section aria-labelledby={headingId} className="min-w-0 rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 id={headingId} className="text-sm font-semibold">
          Performance timeline
        </h5>
        {available.length > 1 ? (
          <label className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Measure</span>
            <select
              className="max-w-full rounded-md border border-border bg-background p-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              value={metric.id}
              onChange={(event) => setRequestedMetric(event.target.value as ProgressMetricId)}
            >
              {available.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Latest {points.length} recorded entries in order. Different setups or conditions are not
        directly comparable.
      </p>
      {readings.length ? (
        <svg className="mt-2 block w-full max-h-56" viewBox="0 0 352 149" aria-hidden="true">
          {[min, (min + max) / 2, max].map((value) => (
            <g key={value} className="text-muted-foreground" fill="currentColor">
              <line
                x1="54"
                x2="336"
                y1={y(value)}
                y2={y(value)}
                stroke="currentColor"
                opacity=".25"
              />
              <text x="48" y={y(value) + 4} textAnchor="end" fontSize="10">
                {oneDecimal.format(value)} {metric.unit}
              </text>
            </g>
          ))}
          {readings.map((point) => (
            <g key={point.id} className="text-primary">
              {point.equipmentLabel ? (
                <line
                  x1={x(point.index)}
                  x2={x(point.index)}
                  y1="19"
                  y2="117"
                  stroke="currentColor"
                  opacity=".35"
                  strokeDasharray="3 3"
                />
              ) : null}
              <circle cx={x(point.index)} cy={y(point.value)} r="4" fill="currentColor" />
            </g>
          ))}
          <g className="text-muted-foreground" fill="currentColor" fontSize="11">
            <text x="54" y="141">
              {showDate(points[0]!.date, true)}
            </text>
            {points.length > 1 ? (
              <text x="336" y="141" textAnchor="end">
                {showDate(points.at(-1)!.date, true)}
              </text>
            ) : null}
          </g>
        </svg>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          No usable readings for this measure in the latest entries.
        </p>
      )}
      <details className="mt-2 text-xs text-muted-foreground">
        <summary className="w-fit cursor-pointer rounded-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          Session values and equipment settings
        </summary>
        <ul className="mt-2 space-y-2">
          {points.map((point) => (
            <li key={point.id} className="border-t border-border/70 pt-2">
              <strong className="text-foreground">{showDate(point.date)}</strong> ·{" "}
              {formatLevel(point.values[metric.id] ?? null, metric.unit)} · {point.shots} shots
              <span className="block break-words">
                {point.equipmentLabel ? `${point.equipmentLabel} · ` : ""}
                {point.contextLabel}
              </span>
            </li>
          ))}
        </ul>
      </details>
      {points.some(({ equipmentLabel }) => equipmentLabel) ? (
        <ul
          aria-label="Recorded equipment settings"
          className="mt-2 flex flex-wrap gap-1 text-xs text-muted-foreground"
        >
          {[
            ...new Set(
              points
                .filter(({ equipmentLabel }) => equipmentLabel)
                .map(({ date, equipmentLabel }) => `${showDate(date, true)}: ${equipmentLabel}`),
            ),
          ].map((label) => (
            <li key={label} className="rounded-md bg-muted px-1.5 py-0.5">
              {label}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function ProgressVisuals({
  clubLabel,
  comparison,
  configuration,
  plotShotCount,
  plotContext,
}: {
  clubLabel: string;
  comparison: ClubProgressComparison;
  configuration?: ClubProgressComparison | null;
  plotShotCount?: number;
  plotContext?: string;
}) {
  const [configurationSelected, setConfigurationSelected] = useState(false);
  const display = (configurationSelected && configuration) || comparison;
  const hasConfiguration = Boolean(configuration);
  return (
    <section
      aria-label={`${clubLabel} progress intelligence`}
      className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-3 text-card-foreground sm:p-4"
    >
      {hasConfiguration ? (
        <label className="flex w-fit items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            checked={configurationSelected}
            onChange={(event) => setConfigurationSelected(event.target.checked)}
          />
          Compare recorded configurations
        </label>
      ) : null}
      <ProgressSummary
        clubLabel={clubLabel}
        comparison={display}
        plotShotCount={plotShotCount}
        plotContext={plotContext}
      />
      <div className="grid gap-3 xl:grid-cols-2">
        <CarryDistribution
          current={display.current.carryBand}
          baseline={display.baseline.carryBand}
        />
        <PerformanceTimeline history={display.history} />
      </div>
    </section>
  );
}

export function ClubProgressPanel({
  clubs,
}: {
  clubs: ReadonlyArray<{
    id: string;
    label: string;
    comparison: ClubProgressComparison;
    configuration?: ClubProgressComparison | null;
  }>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = clubs.find(({ id }) => id === selectedId) ?? clubs[0];
  if (!selected) return null;

  return (
    <div className="min-w-0 space-y-3">
      <ClubProgressOverview clubs={clubs} activeClub={selected.id} onSelect={setSelectedId} />
      <ProgressVisuals
        key={selected.id}
        clubLabel={selected.label}
        comparison={selected.comparison}
        configuration={selected.configuration}
      />
    </div>
  );
}
