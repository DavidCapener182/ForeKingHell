import { median, percentile } from "@/lib/analysis-statistics";
import {
  performanceMetricValue,
  performanceObservationExclusionReason,
  type PerformanceMetric,
  type PerformanceShot,
} from "@/lib/performance-intelligence";

export type ProgressMetricId =
  "carry" | "ballSpeed" | "clubSpeed" | "straight" | "offline" | "spread" | "mishits";
export type ProgressMetric = {
  id: ProgressMetricId;
  label: string;
  unit: "yd" | "mph" | "pp";
  current: number | null;
  baseline: number | null;
  currentCount: number;
  baselineCount: number;
  delta: number | null;
  signal: "improving" | "declining" | "stable" | "observed" | "unavailable";
  explanation: string;
};
type CarryBand = { p20: number; median: number; p80: number };
export type ProgressSample = {
  inspected: number;
  included: number;
  sessionCount: number;
  dayCount: number;
  from: string | null;
  to: string | null;
  exclusions: Record<string, number>;
  carryBand: CarryBand | null;
  contextLabel: string;
};
export type ProgressHistoryPoint = {
  id: string;
  date: string;
  contextLabel: string;
  equipmentLabel: string | null;
  shots: number;
  values: Partial<Record<ProgressMetricId, number>>;
};
export type ClubProgressComparison = {
  direction: "improving" | "stable" | "declining" | "mixed" | null;
  evidence: "early" | "provisional" | "supported" | "insufficient";
  headline: string;
  description: string;
  recommendation: string;
  mode: "form" | "configuration";
  current: ProgressSample;
  baseline: ProgressSample;
  metrics: ProgressMetric[];
  history: ProgressHistoryPoint[];
};
export type ClubProgressShot = PerformanceShot & {
  day: string;
  equipmentLabel?: string | null;
  conditionsKey?: string | null;
  invalidObservation?: boolean;
  alignmentKnown?: boolean;
  launchDirectionDeg?: number | null;
  strike?: "mishit" | "valid" | null;
};

const MIN_OBSERVATIONS = 5;
const MIN_PROVISIONAL = 12;
const MIN_SUPPORTED = 25;
const RECENT_DAYS = 21;
const CURRENT_PRACTICE_DAYS = 3;
const BASELINE_PRACTICE_DAYS = 4;
const badStrike = new Set(["mishit", "top", "thin", "fat", "severe-mishit", "severe_mishit"]);
const excludedIntent = new Set(["chip", "recovery", "maximum-effort", "no-ball", "putt"]);
const specs = [
  {
    id: "carry",
    label: "Median carry",
    unit: "yd",
    floor: 3,
    low: false,
    family: "Distance",
    definition: "Median carry of eligible attempts, not the best shot.",
  },
  {
    id: "straight",
    label: "Straight rate",
    unit: "pp",
    floor: 8,
    low: false,
    family: "Accuracy",
    definition:
      "Share of usable directions finishing within 10 yd and starting within 3.5° when launch direction is recorded.",
  },
  {
    id: "offline",
    label: "Median absolute miss",
    unit: "yd",
    floor: 2,
    low: true,
    family: "Accuracy",
    definition: "Median sideways distance from centre, ignoring left/right sign.",
  },
  {
    id: "spread",
    label: "Carry spread",
    unit: "yd",
    floor: 3,
    low: true,
    family: "Consistency",
    definition: "P80 minus P20 carry across eligible attempts, including genuine mishits.",
  },
  {
    id: "ballSpeed",
    label: "Median ball speed",
    unit: "mph",
    floor: 2,
    low: false,
    family: null,
    definition: "Typical usable ball speed. A speed gain alone is not proof of better performance.",
  },
  {
    id: "clubSpeed",
    label: "Median club speed",
    unit: "mph",
    floor: 2,
    low: false,
    family: null,
    definition: "Typical usable club speed. A speed gain alone is not proof of better performance.",
  },
  {
    id: "mishits",
    label: "Recorded mishit rate",
    unit: "pp",
    floor: 8,
    low: true,
    family: "Strike",
    definition:
      "Confirmed mishits as a share of attempts with an explicit strike classification; unclassified swings do not count as good.",
  },
] as const;
type Spec = (typeof specs)[number];

const fields = [
  "clubId",
  "equipmentId",
  "source",
  "settingsKey",
  "environment",
  "intentKey",
  "ballType",
  "normalization",
  "conditionsKey",
  "sessionType",
] as const;
type Context = Record<(typeof fields)[number], string>;

function known(value: string | null | undefined) {
  const trimmed = value?.trim().toLowerCase() ?? "";
  return ["unknown", "unspecified", "n/a", "none", "unresolved"].includes(trimmed) ? "" : trimmed;
}

function context(shot: ClubProgressShot): Context {
  return Object.fromEntries(
    fields.map((field) => [
      field,
      known(field === "intentKey" ? shot.intentKey || shot.shotCategory : shot[field]),
    ]),
  ) as Context;
}

function differs(left: Context, right: Context, ignoreEquipment = false) {
  return fields.some(
    (field) =>
      !(ignoreEquipment && field === "equipmentId") &&
      left[field] &&
      right[field] &&
      left[field] !== right[field],
  );
}

function addContext(left: Context, right: Context): Context {
  return Object.fromEntries(fields.map((field) => [field, left[field] || right[field]])) as Context;
}

function reason(shot: ClubProgressShot) {
  // An explicit restoration overrides legacy tags via the shared review rules.
  // A separate detected integrity error or invalid metric is still not evidence.
  if (shot.invalidObservation) return "Invalid reading";
  return (
    performanceObservationExclusionReason(shot) ??
    (excludedIntent.has(context(shot).intentKey) || /round|course/.test(known(shot.sessionType))
      ? "Different practice intent"
      : null)
  );
}

function ordered(rows: ClubProgressShot[]) {
  return [...rows].sort(
    (a, b) =>
      b.day.localeCompare(a.day) ||
      new Date(b.shotAt).getTime() - new Date(a.shotAt).getTime() ||
      a.id.localeCompare(b.id),
  );
}

function swingKey(shot: ClubProgressShot) {
  return shot.canonicalDuplicateConfirmed && shot.canonicalSwingId
    ? `swing:${shot.canonicalSwingId}`
    : `shot:${shot.id}`;
}

function dayGap(later: string, earlier: string) {
  return (Date.parse(later) - Date.parse(earlier)) / 86_400_000;
}

function reading(shot: ClubProgressShot, spec: Spec) {
  if (spec.id === "mishits")
    return badStrike.has(known(shot.qualityTag)) || shot.strike === "mishit"
      ? 100
      : shot.strike === "valid"
        ? 0
        : null;
  if (spec.id === "offline" || spec.id === "straight") {
    const status = shot.metricStatus?.sideCarryYd;
    if (status && status !== "measured") return null;
    const side = performanceMetricValue(shot, "sideCarryYd");
    if (side === null) return null;
    if (spec.id === "offline") return Math.abs(side);
    return Math.abs(side) <= 10 &&
      (!Number.isFinite(shot.launchDirectionDeg) || Math.abs(shot.launchDirectionDeg!) <= 3.5)
      ? 100
      : 0;
  }
  const key: PerformanceMetric =
    spec.id === "ballSpeed" ? "ballSpeedMph" : spec.id === "clubSpeed" ? "clubSpeedMph" : "carryYd";
  // Estimated or reconstructed readings don't serve as stock-performance evidence here.
  if (shot.metricStatus?.[key] && shot.metricStatus[key] !== "measured") return null;
  return performanceMetricValue(shot, key);
}

function values(rows: ClubProgressShot[], spec: Spec) {
  return rows.map((shot) => reading(shot, spec)).filter((value): value is number => value !== null);
}

function aggregate(nums: number[], spec: Spec) {
  if (!nums.length) return null;
  if (spec.id === "straight" || spec.id === "mishits")
    return nums.reduce((sum, value) => sum + value, 0) / nums.length;
  if (spec.id === "spread")
    return nums.length < MIN_OBSERVATIONS ? null : percentile(nums, 0.8)! - percentile(nums, 0.2)!;
  return median(nums);
}

function usable(shot: ClubProgressShot) {
  return specs.some((spec) => reading(shot, spec) !== null);
}

function groups<T>(rows: T[], key: (item: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id)!.push(row);
  }
  return grouped;
}

function dayValues(rows: ClubProgressShot[], spec: Spec) {
  return [...groups(rows, (row) => row.day).values()].flatMap((day) => {
    const readings = values(day, spec);
    if (readings.length < MIN_OBSERVATIONS) return [];
    const result = aggregate(readings, spec);
    return result === null ? [] : [result];
  });
}

function describeContext(shot: ClubProgressShot | undefined) {
  if (!shot) return "No comparable context";
  return (
    [shot.equipmentLabel, known(shot.source) || null, known(shot.environment) || null]
      .filter(Boolean)
      .join(" · ") || "Context not recorded"
  );
}

function sample(rows: ClubProgressShot[], excluded: Record<string, number>): ProgressSample {
  const days = [...new Set(rows.map((row) => row.day))].sort();
  const carries = values(rows, specs[0]);
  // Distribution reports pooled shot quantiles; metric tiles report day-weighted values.
  return {
    inspected: rows.length + Object.values(excluded).reduce((sum, count) => sum + count, 0),
    included: rows.length,
    dayCount: days.length,
    sessionCount: new Set(rows.map((row) => row.sessionId).filter(Boolean)).size,
    from: days[0] ?? null,
    to: days.at(-1) ?? null,
    exclusions: excluded,
    carryBand:
      carries.length >= MIN_OBSERVATIONS
        ? {
            p20: percentile(carries, 0.2)!,
            median: median(carries)!,
            p80: percentile(carries, 0.8)!,
          }
        : null,
    contextLabel: describeContext(rows[0]),
  };
}

function historyOf(rows: ClubProgressShot[]) {
  const seen = new Set<string>();
  const relevant = ordered(rows).filter((row) => {
    const key = swingKey(row);
    if (reason(row) || !usable(row) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [
    ...groups(relevant, (row) => JSON.stringify([row.day, row.sessionId, context(row)])).entries(),
  ]
    .slice(0, 12)
    .map(([id, cohort]): ProgressHistoryPoint => ({
      id,
      date: cohort[0]!.day,
      contextLabel: describeContext(cohort[0]),
      equipmentLabel: cohort[0]!.equipmentLabel ?? null,
      shots: cohort.length,
      values: Object.fromEntries(
        specs.flatMap((spec) => {
          const readings = values(cohort, spec);
          const value = aggregate(readings, spec);
          return value === null ? [] : [[spec.id, value]];
        }),
      ),
    }))
    .reverse();
}

function scoreMetric(spec: Spec, current: ClubProgressShot[], baseline: ClubProgressShot[]) {
  const c = values(current, spec);
  const b = values(baseline, spec);
  const recentDays = dayValues(current, spec);
  const olderDays = dayValues(baseline, spec);
  const currentValue = median(recentDays) ?? aggregate(c, spec);
  const baselineValue = median(olderDays) ?? aggregate(b, spec);
  const delta =
    currentValue !== null && baselineValue !== null ? currentValue - baselineValue : null;
  const sufficient = recentDays.length > 0 && olderDays.length > 0;
  const referenceSpread = [c, b].map((v) =>
    v.length ? percentile(v, 0.8)! - percentile(v, 0.2)! : 0,
  );
  const dayVariation = [recentDays, olderDays].map((v) =>
    v.length >= 2 ? percentile(v, 0.8)! - percentile(v, 0.2)! : 0,
  );
  const threshold = Math.max(
    spec.floor,
    Math.max(...dayVariation) * 0.65,
    spec.unit === "pp" ? 0 : Math.max(...referenceSpread) * 0.15,
  );
  const signal =
    delta === null
      ? "unavailable"
      : !sufficient
        ? "observed"
        : Math.abs(delta) < threshold
          ? "stable"
          : (spec.low ? delta < 0 : delta > 0)
            ? "improving"
            : "declining";
  return {
    metric: {
      id: spec.id,
      label: spec.label,
      unit: spec.unit,
      current: currentValue,
      baseline: baselineValue,
      delta,
      currentCount: c.length,
      baselineCount: b.length,
      signal,
      explanation: `${spec.definition} ${
        sufficient
          ? `Change band: ${threshold.toFixed(1)} ${spec.unit}, allowing for observed variation.`
          : "At least five usable readings on a practice day in each window are needed to rate the change."
      }`,
    } satisfies ProgressMetric,
    family: spec.family,
    repeatable:
      recentDays.length >= 3 &&
      olderDays.length >= 2 &&
      c.length >= MIN_SUPPORTED &&
      b.length >= MIN_SUPPORTED &&
      delta !== null &&
      (signal === "stable"
        ? Math.max(...dayVariation) <= threshold
        : recentDays.filter(
            (value) =>
              Math.sign(value - baselineValue!) === Math.sign(delta) &&
              Math.abs(value - baselineValue!) >= threshold / 2,
          ).length >= 3),
  };
}

/** Selected practice drives the cohort. Older uploads may corroborate it but never appear on both sides. */
export function compareClubProgress(selected: ClubProgressShot[], prior: ClubProgressShot[]) {
  const history = historyOf([...selected, ...prior]);
  // Anchor on the most represented recorded context in the selected import(s).
  const anchors = [
    ...groups(
      ordered(selected).filter((row) => !reason(row) && usable(row)),
      (row) => JSON.stringify(context(row)),
    ).values(),
  ].sort((a, b) => b.length - a.length);
  const anchor = anchors[0]?.[0];
  const candidates = ordered(prior);
  const start = anchor?.day ?? ordered(selected)[0]?.day ?? "";
  return {
    form: compare("form"),
    configuration:
      anchor &&
      context(anchor).equipmentId &&
      [...ordered(selected), ...candidates].some(
        (row) =>
          !reason(row) &&
          usable(row) &&
          context(row).equipmentId &&
          context(row).equipmentId !== context(anchor).equipmentId &&
          !differs(context(anchor), context(row), true),
      )
        ? compare("configuration")
        : undefined,
  };

  function compare(mode: ClubProgressComparison["mode"]): ClubProgressComparison {
    const current: ClubProgressShot[] = [];
    const baseline: ClubProgressShot[] = [];
    const currentExcluded: Record<string, number> = {};
    const baselineExcluded: Record<string, number> = {};
    const currentDays = new Set<string>();
    const baselineDays = new Set<string>();
    const currentSessions = new Set<string>();
    const seen = new Set<string>();
    let joint = anchor ? context(anchor) : null;
    let other = "";
    const configuration = mode === "configuration";

    function add(row: ClubProgressShot, side: "current" | "baseline", selectedImport = false) {
      const target = side === "current" ? current : baseline;
      const days = side === "current" ? currentDays : baselineDays;
      const excluded = side === "current" ? currentExcluded : baselineExcluded;
      const key = swingKey(row);
      const ctx = context(row);
      const maxDays = side === "current" ? CURRENT_PRACTICE_DAYS : BASELINE_PRACTICE_DAYS;
      const configurationSide = configuration && side === "baseline";
      const mismatch =
        !joint ||
        differs(joint, ctx, configurationSide) ||
        (configuration &&
          (!ctx.equipmentId ||
            (configurationSide
              ? ctx.equipmentId === joint.equipmentId || Boolean(other && other !== ctx.equipmentId)
              : ctx.equipmentId !== joint.equipmentId)));
      const exclusion =
        reason(row) ??
        (!usable(row) ? "No usable measurement" : null) ??
        (seen.has(key) ? "Duplicate swing" : null) ??
        (!configuration &&
        side === "baseline" &&
        (currentDays.has(row.day) || Boolean(row.sessionId && currentSessions.has(row.sessionId)))
          ? "Overlapping practice window"
          : null) ??
        (mismatch ? "Different or unconfirmed comparison context" : null) ??
        (!selectedImport && !days.has(row.day) && days.size >= maxDays
          ? "Outside comparison window"
          : null);
      if (exclusion) {
        excluded[exclusion] = (excluded[exclusion] ?? 0) + 1;
        return;
      }
      if (configurationSide) other = ctx.equipmentId;
      joint = addContext(joint!, configurationSide ? { ...ctx, equipmentId: "" } : ctx);
      days.add(row.day);
      if (side === "current" && row.sessionId) currentSessions.add(row.sessionId);
      seen.add(key);
      target.push(row);
    }

    const selectedRows = ordered(selected);
    for (const row of selectedRows) add(row, "current", true);
    if (configuration) {
      for (const row of selectedRows)
        if (context(row).equipmentId && context(row).equipmentId !== context(anchor!).equipmentId)
          add(row, "baseline", true);
    }
    const comparableEarlierDays = new Set(
      candidates
        .filter(
          (row) =>
            row.day < start &&
            joint &&
            !differs(joint, context(row)) &&
            !reason(row) &&
            usable(row),
        )
        .map((row) => row.day),
    );
    // With fewer than four earlier days, retain a clear selected-day vs earlier comparison.
    // Otherwise the rolling cohort can use two earlier days and still reserve two for baseline.
    const extendCurrent = comparableEarlierDays.size >= 4;
    const held: ClubProgressShot[] = [];
    for (const row of candidates) {
      if (
        !configuration &&
        extendCurrent &&
        dayGap(start, row.day) > 0 &&
        dayGap(start, row.day) <= RECENT_DAYS &&
        (currentDays.has(row.day) || currentDays.size < CURRENT_PRACTICE_DAYS) &&
        joint &&
        !differs(joint, context(row))
      )
        add(row, "current");
      else held.push(row);
    }
    for (const row of held) {
      if (!configuration && row.day >= (Array.from(currentDays).sort()[0] ?? start)) {
        baselineExcluded["Overlapping practice window"] =
          (baselineExcluded["Overlapping practice window"] ?? 0) + 1;
      } else add(row, "baseline");
    }

    const scored = specs.map((spec) => scoreMetric(spec, current, baseline));
    const metrics = scored.map((result) => result.metric);
    const core = scored.filter((result) => result.family);
    const qualified = core.filter(({ metric }) =>
      ["improving", "declining", "stable"].includes(metric.signal),
    );
    const positive = qualified.filter(({ metric }) => metric.signal === "improving");
    const negative = qualified.filter(({ metric }) => metric.signal === "declining");
    const c = sample(current, currentExcluded);
    const b = sample(baseline, baselineExcluded);
    // Legacy unverified metadata may give an early/provisional signal, never a confirmed trend.
    const knownContext = [...current, ...baseline].every((row) => {
      const ctx = context(row);
      return fields.every((field) => ctx[field]) && !!row.sessionId && row.alignmentKnown === true;
    });
    const decisive = [...positive, ...negative];
    const comparableFamilies = new Set(qualified.map(({ family }) => family));
    const evidence = !qualified.length
      ? "insufficient"
      : !configuration &&
          knownContext &&
          c.sessionCount >= 3 &&
          b.sessionCount >= 2 &&
          (decisive.length
            ? decisive.every((result) => result.repeatable)
            : qualified.every((result) => result.repeatable)) &&
          comparableFamilies.size >= 2
        ? "supported"
        : c.included >= MIN_PROVISIONAL && b.included >= MIN_PROVISIONAL
          ? "provisional"
          : "early";
    const direction =
      positive.length && negative.length
        ? "mixed"
        : positive.length
          ? "improving"
          : negative.length
            ? "declining"
            : comparableFamilies.size >= 2 && evidence !== "early"
              ? "stable"
              : null;
    const headline = configuration
      ? "Recorded setup comparison"
      : direction === "improving"
        ? evidence === "supported"
          ? "Improving across practice days"
          : "Encouraging improvement"
        : direction === "declining"
          ? "Performance needs attention"
          : direction === "mixed"
            ? "Mixed results"
            : direction === "stable"
              ? "Broadly consistent"
              : "Not enough comparable evidence";
    const signals = [
      ...positive.map(({ metric }) => `${metric.label} improved`),
      ...negative.map(({ metric }) => `${metric.label} worsened`),
    ];
    const description = [
      signals.length
        ? `${signals.join("; ")}.`
        : direction === "stable"
          ? "Measured changes were within the comparison bands."
          : "Observed values are shown where available without claiming a trend.",
      direction === "improving" && !configuration && evidence !== "supported"
        ? "Another comparable practice day is needed to confirm the gain."
        : "",
      configuration
        ? "Different recorded setups; the difference cannot be attributed to loft or swing skill alone."
        : !knownContext && c.included && b.included
          ? "Some setup or measurement conditions were not recorded."
          : evidence === "supported"
            ? "The direction repeated across separate practice days."
            : "",
    ]
      .filter(Boolean)
      .join(" ");
    return {
      direction,
      evidence,
      headline,
      description,
      mode,
      current: c,
      baseline: b,
      metrics,
      history,
      recommendation: recommend(metrics, evidence, configuration),
    };
  }
}

function recommend(
  metrics: ProgressMetric[],
  evidence: ClubProgressComparison["evidence"],
  configuration: boolean,
) {
  if (configuration)
    return "Alternate the two setups in a controlled session with the same device, ball, target and swing intent.";
  if (evidence === "insufficient")
    return "Import another practice session with at least 12 stock shots. Record the club setup, ball, device and target conditions.";
  const metric = (id: ProgressMetricId) => metrics.find((m) => m.id === id)!;
  if (metric("mishits").signal === "declining" || (metric("mishits").current ?? 0) >= 20)
    return "Work on centred contact: hit three sets of five stock shots and classify each strike. Retest the recorded mishit rate on the next comparable import.";
  if (
    metric("offline").signal === "declining" ||
    metric("straight").signal === "declining" ||
    (metric("offline").current ?? 0) > 10
  )
    return "Practise start line with three sets of five stock shots to the same target. After import, compare straight rate and median absolute miss.";
  if (metric("spread").signal === "declining" || metric("carry").signal === "declining")
    return "Hit three sets of five to one carry target at a repeatable tempo. After import, compare median carry and middle-60% spread.";
  return "Repeat 15 stock shots with the same setup, device, ball and target. Import to see whether the carry and accuracy changes hold.";
}
