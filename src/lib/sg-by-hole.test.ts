import { describe, expect, it } from "vitest";
import { strokesByHole } from "./sg-by-hole";

type Event = Parameters<typeof strokesByHole>[0][number];
const day = new Date("2026-05-12T09:00:00Z");
const shot: Event = {
  id: "stroke",
  sessionId: "a",
  sessionDate: day,
  createdAt: day,
  courseName: "Links",
  holeNumber: 3,
  strokeNumber: 1,
  category: "approach",
  startLie: "fairway",
  endLie: "green",
  startDistanceYd: 100,
  endDistanceYd: 4,
  clubType: "7i",
  penaltyStrokes: 0,
  strokesGained: 0,
};

describe("strokes gained by hole", () => {
  it("keeps rounds apart, counts pending strokes separately and orders by stroke", () => {
    const { rounds, unmapped } = strokesByHole(
      [
        { ...shot, strokeNumber: 2, strokesGained: null },
        { ...shot, sessionId: "b", strokesGained: 0.52 },
        { ...shot, holeNumber: null },
        shot,
        { ...shot, holeNumber: 6, strokesGained: -1.23, penaltyStrokes: 1 },
        { ...shot, holeNumber: 7, strokesGained: null },
      ],
      "yards",
    );
    expect(unmapped).toBe(1);
    expect(rounds).toHaveLength(2);
    expect(rounds[0]).toMatchObject({
      id: "a",
      focus: 6,
      pending: 2,
      measured: 2,
      holes: [
        {
          number: 3,
          total: 0,
          pending: 1,
          shots: [
            { stroke: 1, gain: 0 },
            { stroke: 2, gain: null },
          ],
        },
        { number: 6, total: -1.23, shots: [{ penalties: 1 }] },
        { number: 7, total: null },
      ],
    });
    expect(rounds[1].holes[0].total).toBe(0.52);
  });
  it("sums signed values before rounding and formats the recorded position in metres", () => {
    const result = strokesByHole(
      [
        { ...shot, strokesGained: 0.136 },
        { ...shot, strokeNumber: 2, strokesGained: 0.136, endLie: "holed", clubType: null },
      ],
      "metres",
    );
    expect(result.rounds[0].holes[0]).toMatchObject({
      total: 0.27,
      shots: [
        { from: "91.4 m · Fairway", club: "7 Iron" },
        { to: "Holed", club: null },
      ],
    });
  });
});
