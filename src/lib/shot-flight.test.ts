import { describe, expect, it } from "vitest";
import { flightGeometry, flightProfile, longestCarry } from "./shot-flight";

describe("shot flight", () => {
  it("requires a positive finite value on both axes", () => {
    for (const missing of [null, NaN, Infinity, -1, 0]) {
      expect(flightProfile({ carryYd: missing, apexFt: 90 }, "Driver")).toBeNull();
      expect(flightProfile({ carryYd: 230, apexFt: missing }, "Driver")).toBeNull();
    }
  });

  it("retains reported values and fits the path to the chart", () => {
    const shot = flightProfile({ carryYd: 225, apexFt: 87.5 }, "Driver")!;
    expect(shot).toEqual({ club: "Driver", carryYd: 225, apexFt: 87.5 });
    const { landing, centre, apex, path } = flightGeometry(shot);
    expect(landing).toBe(280);
    expect(centre).toBe(145);
    expect(apex).toBeCloseTo(23.375);
    expect(path).toBe("M10 96 Q145 -49.25 280 96");
  });

  it("uses the first longest carry, even if a different shot has an apex", () => {
    const shots = Object.freeze([
      { carryYd: 0 },
      { carryYd: Infinity },
      { carryYd: null },
      { carryYd: 217, apexFt: null },
      { carryYd: 217, apexFt: 94 },
      { carryYd: 216, apexFt: 96 },
    ]);
    expect(longestCarry(shots)).toBe(shots[3]);
    expect(longestCarry(shots.slice(0, 3))).toBeUndefined();
    expect(longestCarry([])).toBeUndefined();
  });
});
