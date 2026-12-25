import type { ComparisonSwing } from "@/lib/swing-comparison";

export type RecordMetric = "carry" | "total";
export type RecordSwing = ComparisonSwing & { sessionId: string; shotAt: string };
export type PersonalBestComparison = {
  metric: RecordMetric;
  clubId: string;
  current: RecordSwing;
  previous: RecordSwing;
  stock: { carryYd: number; count: number } | null;
};

export function recordValue(shot: ComparisonSwing, metric: RecordMetric) {
  return metric === "carry" ? shot.carryYd : (shot.totalYd ?? null);
}

export function recordedBest(metadata: Record<string, unknown> | null, clubType: string) {
  if (metadata?.clubType !== clubType) return null;
  const { value, previousBest } = metadata;
  if (
    typeof value !== "number" ||
    typeof previousBest !== "number" ||
    !Number.isFinite(value) ||
    !Number.isFinite(previousBest) ||
    previousBest <= 0 ||
    value <= previousBest
  )
    return null;
  return { value, previousBest };
}

// A tied maximum or a stale unlock must never be presented as a new record.
export function validRecordPair(
  current: ComparisonSwing,
  previous: ComparisonSwing,
  metric: RecordMetric,
  unlock?: Record<string, unknown> | null,
) {
  const value = recordValue(current, metric);
  const before = recordValue(previous, metric);
  return (
    current.id !== previous.id &&
    value !== null &&
    before !== null &&
    Number.isFinite(value) &&
    Number.isFinite(before) &&
    before > 0 &&
    value > before &&
    (unlock === undefined || (unlock?.value === value && unlock.previousBest === before))
  );
}
