import { describe, expect, it } from "vitest";
import { describeImportChange, importChanges } from "./import-changes";
import { isStockImportShot } from "./import-result-triage";
import type { ClubDayComparison, TodayPracticeShot } from "./today-session-data";

const comparison = {
  clubType: "7i",
  verdict: "mixed",
  score: 1,
  today: { offlineAverageYd: 8, carryAverageYd: 152 },
  previous: { offlineAverageYd: 10, carryAverageYd: 150 },
  carryDeltaYd: 2,
  offlineDeltaYd: -2,
} as ClubDayComparison;
function readings(sessionId: string, sides: Array<number | null>): TodayPracticeShot[] {
  return sides.map(
    (sideCarryYd, i) =>
      ({
        id: sessionId + i,
        sessionId,
        shotNumber: i + 1,
        clubType: "7i",
        shotAt: new Date("2026-06-01T23:30:00Z"),
        carryYd: sessionId === "now" ? 152 : 150,
        sideCarryYd,
      }) as TodayPracticeShot,
  );
}
const comparisonShots = readings("now", [-14, 0, 10]);
const previousComparisonShots = readings("before", [-10, 10, -12, 9, 9]);
const input = { clubComparisons: [comparison], comparisonShots, previousComparisonShots };

describe("What changed after an import", () => {
  it("uses the inclusive target corridor and links the largest absolute miss in this upload", () => {
    const other = { ...comparisonShots[0]!, clubType: "driver", sideCarryYd: 42 };
    const [club] = importChanges({ ...input, comparisonShots: [...comparisonShots, other] });
    expect(club?.current).toMatchObject({
      inside: 2,
      lateralCount: 3,
      widest: { id: "now0", sessionId: "now", side: -14, date: "2 Jun 2026" },
    });
    expect(club?.earlier.inside).toBe(4);
    expect(club?.miss).toEqual({ before: 10, now: 8, delta: -2 });
  });

  it("counts each available measure separately, including a measured zero", () => {
    const [carryOnly] = importChanges({
      ...input,
      comparisonShots: readings("now", [0, null, NaN]),
    });
    expect(carryOnly?.miss).toBeNull();
    expect(describeImportChange(carryOnly!)).toBe("Average carry 150 to 152 yd");
    expect(carryOnly?.current.lateralCount).toBe(1);
    expect(carryOnly?.carry).toEqual({ before: 150, now: 152, delta: 2 });
    const [lateralOnly] = importChanges({
      ...input,
      previousComparisonShots: previousComparisonShots.map((s, i) =>
        i ? s : { ...s, carryYd: null },
      ),
    });
    expect(lateralOnly?.miss).not.toBeNull();
    expect(lateralOnly?.carry).toBeNull();
  });

  it("holds back comparisons without three current and five earlier readings", () => {
    for (const overrides of [
      { comparisonShots: comparisonShots.slice(0, 2) },
      { previousComparisonShots: previousComparisonShots.slice(0, 4) },
      { previousComparisonShots: undefined },
      { clubComparisons: [{ ...comparison, verdict: "new" as const }] },
    ]) {
      expect(importChanges({ ...input, ...overrides })[0]).toMatchObject({
        miss: null,
        carry: null,
      });
    }
  });

  it("uses the saved import classifications for stock shots", () => {
    const full = { reviewStatus: "included", qualityTag: null, shotCategory: "full" };
    expect(isStockImportShot(full)).toBe(true);
    for (const override of [
      { reviewStatus: "user_excluded" },
      { reviewStatus: "suggested_exclusion" },
      { qualityTag: "needs_review" },
      { shotCategory: "pitch" },
      { shotCategory: "chip" },
    ]) {
      expect(isStockImportShot({ ...full, ...override })).toBe(false);
    }
  });
});
