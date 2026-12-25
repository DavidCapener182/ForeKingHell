import { describe, expect, it } from "vitest";
import { recordedBest, validRecordPair } from "./personal-best-comparison";

const previous = {
  id: "first",
  shotNumber: 21,
  clubLabel: "7 Iron",
  carryYd: 158,
  totalYd: 162,
  sideCarryYd: 4,
  apexFt: 83,
};
const current = { ...previous, id: "second", shotNumber: 23, carryYd: 160, totalYd: 161 };

describe("personal best evidence", () => {
  it("can report saved values alone for a valid award whose previous shot has gone", () => {
    const data = { clubType: "7i", previousBest: 149, value: 155 };
    expect(recordedBest(data, "7i")).toEqual({ previousBest: 149, value: 155 });
    expect(recordedBest(data, "6i")).toBeNull();
    expect(recordedBest({ ...data, previousBest: 155 }, "7i")).toBeNull();
    expect(recordedBest({ ...data, previousBest: null }, "7i")).toBeNull();
  });

  it("requires a separate improvement for each distance metric", () => {
    expect(validRecordPair(current, previous, "carry")).toBe(true);
    expect(validRecordPair(current, previous, "total")).toBe(false);
    expect(validRecordPair({ ...current, totalYd: null }, previous, "total")).toBe(false);
  });

  it("never turns a tie, missing baseline or the same shot into a record", () => {
    for (const carryYd of [null, NaN, 0, 160, 161]) {
      expect(validRecordPair(current, { ...previous, carryYd }, "carry")).toBe(false);
    }
    expect(validRecordPair(current, { ...previous, id: current.id }, "carry")).toBe(false);
  });

  it("replays an award only if both values still match the source evidence", () => {
    const unlock = { value: 160, previousBest: 158 };
    expect(validRecordPair(current, previous, "carry", unlock)).toBe(true);
    for (const stale of [null, {}, { ...unlock, previousBest: 157 }, { ...unlock, value: 165 }]) {
      expect(validRecordPair(current, previous, "carry", stale)).toBe(false);
    }
  });
});
