import { describe, expect, it } from "vitest";
import {
  swingAxes,
  swingDifference,
  swingMeasures,
  type ComparisonSwing,
} from "./swing-comparison";

const pin: ComparisonSwing = {
  id: "pin",
  shotNumber: 7,
  clubLabel: "7 Iron",
  carryYd: 145,
  sideCarryYd: -12,
  apexFt: 85,
};
const current = { ...pin, id: "now", shotNumber: 8, carryYd: 150, sideCarryYd: 4 };

describe("comparing swings", () => {
  it("compares distance from the line even when shots land on opposite sides", () => {
    expect(swingDifference(current, pin)).toBe("5 yd more carry · 8 yd closer to the line");
    expect(swingDifference(pin, current, "metres")).toBe(
      "4.6 m less carry · 7.3 m farther from the line",
    );
    expect(swingDifference({ ...current, sideCarryYd: 12 }, pin)).toContain(
      "Same distance from the line",
    );
  });

  it("compares height on flight view and never treats missing apex as zero", () => {
    expect(swingDifference({ ...current, apexFt: 109 }, pin, "yards", "flight")).toBe(
      "5 yd more carry · 24 ft higher",
    );
    expect(swingDifference({ ...current, apexFt: 61 }, pin, "metres", "flight")).toBe(
      "4.6 m more carry · 7.3 m lower",
    );
    expect(swingDifference({ ...current, apexFt: 85.1 }, pin, "metres", "flight")).toBe(
      "4.6 m more carry · Same apex",
    );
    expect(swingDifference({ ...current, apexFt: null }, pin, "yards", "flight")).toBe(
      "5 yd more carry",
    );
  });
  it("keeps the carry and flight when a monitor's alignment is in doubt", () => {
    const flagged = { ...current, alignmentFlagged: true, sideCarryYd: 500 };
    expect(swingMeasures(flagged)).toMatchObject({
      landing: null,
      side: null,
      flight: { carry: 150, apex: 85 },
    });
    expect(swingDifference(flagged, pin)).toBe("5 yd more carry");
    expect(swingAxes([flagged, pin]).side).toBe(20);
  });

  it("does not substitute zero for unavailable or invalid readings", () => {
    const unknown = { ...pin, carryYd: -20, sideCarryYd: NaN, apexFt: null };
    expect(swingMeasures(unknown)).toEqual({
      carry: null,
      side: null,
      apex: null,
      landing: null,
      flight: null,
    });
    expect(swingDifference(current, unknown)).toBe("");
    expect(swingMeasures({ ...pin, sideCarryYd: 0 }).landing?.side).toBe(0);
  });

  it("uses the whole filtered set for stable, non-degenerate axes", () => {
    const wide = { ...pin, id: "third", carryYd: 205, sideCarryYd: -32, apexFt: 127 };
    expect(swingAxes([current, wide, pin])).toEqual({ high: 210, low: 140, side: 35, apex: 127 });
    const axes = swingAxes([current, current]);
    expect(axes.high - axes.low).toBeGreaterThanOrEqual(15);
  });
});
