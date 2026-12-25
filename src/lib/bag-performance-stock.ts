import {
  calculateStockYardage,
  explainStockExclusions,
  selectStockYardageShots,
  type StockShot,
  type StockYardage,
} from "@/lib/stock-yardage";
import {
  performanceMetricValue,
  type PerformanceIntelligence,
  type PerformanceShot,
} from "@/lib/performance-intelligence";

function currentStock(clubId: string, intelligence: PerformanceIntelligence) {
  return intelligence.groups
    .filter((g) => g.clubId === clubId && g.context.intent === "full")
    .sort(
      (a, b) =>
        (b.current.endAt ?? "").localeCompare(a.current.endAt ?? "") || a.id.localeCompare(b.id),
    )[0]?.current;
}

/** Compare the loaded review rows with the exact IDs behind the displayed stock number.
 * The stock calculation itself only sees accepted rows, so it cannot explain omitted shots.
 */
export function bagStockReview(
  clubId: string,
  shots: (StockShot & { id: string })[],
  intelligence?: PerformanceIntelligence,
) {
  if (!intelligence) {
    const selected = selectStockYardageShots(shots, shots.length).filteredShots;
    return {
      usedIds: new Set(selected.map((s) => s.id)),
      omitted: shots.length - selected.length,
      reasons: explainStockExclusions(shots, shots.length),
    };
  }
  const sample = currentStock(clubId, intelligence);
  const accepted = new Set(sample?.stockShotIds);
  const excluded = new Map(
    sample?.exclusions.flatMap((reason) =>
      reason.shotIds.map((id) => [id, reason.reason] as const),
    ),
  );
  const usedIds = new Set<string>();
  const counts = new Map<string, number>();
  for (const shot of shots) {
    if (accepted.has(shot.id)) {
      usedIds.add(shot.id);
      continue;
    }
    const reason =
      excluded.get(shot.id) ??
      (shot.shotCategory === "full" ? "Outside the current stock sample" : "Not a full swing");
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  const reasons = Array.from(counts, ([label, count]) => ({ label, count })).sort(
    (a, b) => b.count - a.count,
  );
  return { usedIds, omitted: shots.length - usedIds.size, reasons };
}

/** Gapping uses the same current stock cohort as the evidence panel, not pooled devices/configurations. */
export function comparableBagStock(
  clubId: string,
  intelligence: PerformanceIntelligence,
  observations: PerformanceShot[],
  personalBestCarryYd: number | null,
): StockYardage {
  const ids = new Set(currentStock(clubId, intelligence)?.stockShotIds);
  const rows = observations
    .filter((s) => ids.has(s.id))
    .map((s) => ({
      ...s,
      carryYd: performanceMetricValue(s, "carryYd"),
      sideCarryYd: performanceMetricValue(s, "sideCarryYd"),
      ballSpeedMph: performanceMetricValue(s, "ballSpeedMph"),
      totalYd: null,
      reviewStatus: "included" as const,
    }));
  return { ...calculateStockYardage(rows, rows.length), personalBestCarryYd };
}
