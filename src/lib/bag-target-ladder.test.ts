import { describe, expect, it } from "vitest";
import type { QuickBagClub } from "@/app/quick-bag/quick-bag-client";
import {
  buildTargetLadder,
  carryWindow,
  matchStockCarries,
  plannerTarget,
} from "./bag-target-ladder";

const iron: QuickBagClub = {
  id: "a",
  clubType: "7i",
  label: "7 Iron",
  model: "A",
  trustedCarryYd: 155,
  lowYd: 150,
  highYd: 160,
  playNumberYd: 165,
  sampleSize: 12,
  confidence: 80,
  evidenceKind: "full",
  typicalMiss: null,
  widerSide: null,
  medianLateralYd: null,
  lateralLowYd: null,
  lateralHighYd: null,
  patternSampleSize: 0,
  latestEvidenceDate: null,
};

describe("My Bag target ladder", () => {
  it("sends a bounded target to the full planner, including converted metres", () => {
    expect(plannerTarget("155.29")).toBe(155.29);
    for (const value of ["", "39", "651", "1e2", "-75", ["150"], null])
      expect(plannerTarget(value)).toBeNull();
    expect(buildTargetLadder([iron], "yards")?.rows[0]).toMatchObject({ carry: 155, play: 165 });
  });

  it("never recommends a partial swing or uses a play number in place of missing carry", () => {
    expect(
      buildTargetLadder(
        [
          { ...iron, evidenceKind: "touch" },
          { ...iron, trustedCarryYd: null },
          { ...iron, sampleSize: 0 },
          { ...iron, trustedCarryYd: Infinity },
        ],
        "yards",
      ),
    ).toBeNull();
  });

  it("keeps duplicate clubs separate and treats touching boundaries as overlap", () => {
    const other = {
      ...iron,
      id: "b",
      model: "B",
      trustedCarryYd: 145,
      lowYd: 140,
      highYd: 150,
      confidence: 85,
    };
    const ladder = buildTargetLadder([iron, other], "yards")!;
    const match = matchStockCarries(ladder.rows, 150);
    expect(match.inRange.map((row) => row.equipment)).toEqual(["A", "B"]);
    expect(match.closest).toMatchObject({ equipment: "B", gap: -5 });
    expect(matchStockCarries(ladder.rows, 151).closest.gap).toBe(4);
    expect(matchStockCarries(ladder.rows, ladder.max).inRange).toHaveLength(0);
  });

  it("matches in the same rounded units the golfer sees", () => {
    const ladder = buildTargetLadder([iron], "metres")!;
    expect(ladder.initial).toBe(137);
    expect(ladder.rows[0]).toMatchObject({ carry: 142, range: { low: 137, high: 146 } });
    expect(matchStockCarries(ladder.rows, 146).inRange).toHaveLength(1);
    expect(matchStockCarries(ladder.rows, 147).inRange).toHaveLength(0);
  });

  it("zooms around the target and the two closest measured bands only", () => {
    const ladder = buildTargetLadder(
      [
        iron,
        { ...iron, id: "second", label: "8 Iron", trustedCarryYd: 144, lowYd: 138, highYd: 151 },
        { ...iron, id: "long", trustedCarryYd: 235, lowYd: 230, highYd: 240 },
      ],
      "yards",
    )!;
    const { nearest } = matchStockCarries(ladder.rows, 150);
    const view = carryWindow(nearest, 150);
    expect(view.rows.map((c) => c.id)).toEqual(["second", "a"]);
    expect(view.rows.every((c) => c.inside)).toBe(true);
    expect(view.min).toBeLessThan(138);
    expect(view.max).toBeGreaterThan(160);
    expect(view.max).toBeLessThan(230);
    expect(carryWindow(nearest, 25).min).toBeLessThan(25);
    expect(carryWindow(nearest, 420).max).toBeGreaterThan(420);
  });
  it("does not infer a typical range from one measured carry", () => {
    const ladder = buildTargetLadder([{ ...iron, sampleSize: 1 }], "yards")!;
    expect(ladder.rows[0]?.range).toBeNull();
    expect(matchStockCarries(ladder.rows, 155).closest.gap).toBe(0);
  });
});
