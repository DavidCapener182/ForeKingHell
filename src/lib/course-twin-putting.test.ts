import { describe, expect, it } from "vitest";

import {
  buildCourseTwinPuttEventPayload,
  buildCourseTwinPuttReplay,
  readCourseTwinGreen,
  simulateCourseTwinPutt,
  type CourseTwinPuttingEnvironment,
} from "@/lib/course-twin-putting";

const flatGreen: CourseTwinPuttingEnvironment = {
  groundHeight: () => 0,
  surfaceAt: () => "green",
};

describe("Course Twin deterministic putting", () => {
  it("reads cross-slope from the player's side of the cup and flags changing breaks", () => {
    const ground = (x: number, z: number) => 0.02 * x - 0.01 * z;
    expect(readCourseTwinGreen([0, 0, 0], [0, 0, -5], ground)).toEqual({
      riseCm: 5,
      breakDirection: "left",
    });
    expect(readCourseTwinGreen([0, 0, -5], [0, 0, 0], ground)).toEqual({
      riseCm: -5,
      breakDirection: "right",
    });
    expect(readCourseTwinGreen([0, 0, 3], [0, 0, -3], (x, z) => x * z * 0.01).breakDirection).toBe(
      "mixed",
    );
  });
  it("holes a correctly paced straight putt on a flat reviewed green", () => {
    const result = simulateCourseTwinPutt(
      {
        start: { x: 0, y: 0, z: 0 },
        hole: { x: 0, y: 0, z: 3 },
        aimOffsetDeg: 0,
        pacePercent: 100,
      },
      flatGreen,
    );

    expect(result.holed).toBe(true);
    expect(result.remainingDistanceM).toBe(0);
    expect(result.frames.length).toBeGreaterThan(10);
    expect(result.frames.at(-1)?.phase).toBe("stopped");
    expect(result.totalDistanceM).toBeGreaterThan(2.8);
    expect(result.totalDistanceM).toBeLessThan(3.3);
  });

  it.each([0, 0.025, 0.049])("can finish a resumed lie %s m from the cup", (distance) => {
    const result = simulateCourseTwinPutt(
      {
        start: { x: 0, y: 0, z: 0 },
        hole: { x: distance, y: 0, z: 0 },
        aimOffsetDeg: 0,
        pacePercent: 100,
      },
      flatGreen,
    );
    expect(result.holed).toBe(true);
    expect(result.remainingDistanceM).toBe(0);
    expect(result.totalTimeS).toBeGreaterThan(0);
    expect(result.frames.every((f) => Number.isFinite(f.position.x))).toBe(true);
  });

  it("misses when aimed outside the cup and reports the leave", () => {
    const result = simulateCourseTwinPutt(
      {
        start: { x: 0, y: 0, z: 0 },
        hole: { x: 0, y: 0, z: 4 },
        aimOffsetDeg: 6,
        pacePercent: 100,
      },
      flatGreen,
    );

    expect(result.holed).toBe(false);
    expect(result.remainingDistanceM).toBeGreaterThan(0.25);
    expect(result.finalPosition.x).not.toBeCloseTo(0, 1);
  });

  it("breaks downhill on a sloping surveyed grid", () => {
    const result = simulateCourseTwinPutt(
      {
        start: { x: 0, y: 0, z: 0 },
        hole: { x: 0, y: 0, z: 5 },
        aimOffsetDeg: 0,
        pacePercent: 95,
      },
      {
        groundHeight: (x) => x * 0.025,
        surfaceAt: () => "green",
      },
    );

    expect(result.finalPosition.x).toBeLessThan(-0.15);
    expect(result.holed).toBe(false);
  });

  it("distinguishes pace through the cup from a gentle capture", () => {
    const standard = {
      start: { x: 0, y: 0, z: 0 },
      hole: { x: 0, y: 0, z: 7 },
      aimOffsetDeg: 0,
      pacePercent: 100,
    };
    expect(simulateCourseTwinPutt(standard, flatGreen).holed).toBe(true);
    const fast = simulateCourseTwinPutt({ ...standard, pacePercent: 160 }, flatGreen);
    expect(fast.holed).toBe(false);
    expect(fast.finalPosition.z).toBeGreaterThan(7);
    const slow = simulateCourseTwinPutt({ ...standard, pacePercent: 70 }, flatGreen);
    expect(slow.holed).toBe(false);
    expect(slow.finalPosition.z).toBeLessThan(7);
  });

  it("allows time to fall below the lip only on a captured putt, without moving the saved finish", () => {
    for (const pacePercent of [100, 140]) {
      const result = simulateCourseTwinPutt(
        {
          start: { x: 0, y: 0, z: 0 },
          hole: { x: 0, y: 0, z: 4 },
          aimOffsetDeg: 0,
          pacePercent,
        },
        flatGreen,
      );
      const original = structuredClone(result);
      const { simulation } = buildCourseTwinPuttReplay({
        id: "putt",
        holeNumber: 1,
        puttNumber: 1,
        result,
      });
      expect(result).toEqual(original);
      expect(simulation.finalPosition).toEqual(original.finalPosition);
      expect(simulation.frames.at(-1)?.timeS).toBe(simulation.totalTimeS);
      expect(simulation.cupEntryTimeS).toBe(pacePercent === 100 ? result.totalTimeS : undefined);
      expect(simulation.totalTimeS - result.totalTimeS).toBeCloseTo(result.holed ? 0.13 : 0, 4);
    }
  });
  it("stops at the water and carries the same penalty into replay and scoring", () => {
    const result = simulateCourseTwinPutt(
      {
        start: { x: 0, y: 0, z: 0 },
        hole: { x: 0, y: 0, z: 3 },
        aimOffsetDeg: 0,
        pacePercent: 100,
      },
      { ...flatGreen, surfaceAt: (_, z) => (z >= 1 ? "water" : "green") },
    );
    const input = { holeNumber: 1, puttNumber: 1, result };
    expect(result.finalSurface).toBe("water");
    expect(result.holed).toBe(false);
    expect(result.finalPosition.z).toBeLessThan(1.1);
    expect(buildCourseTwinPuttEventPayload(input).penalty).toBe("water");
    expect(buildCourseTwinPuttReplay({ ...input, id: "wet" }).simulation.penalty).toBe("water");
  });

  it("builds a bounded ledger payload without claiming measured provenance", () => {
    const result = simulateCourseTwinPutt(
      {
        start: { x: 0, y: 0, z: 0 },
        hole: { x: 0, y: 0, z: 3 },
        aimOffsetDeg: 0,
        pacePercent: 100,
      },
      flatGreen,
    );

    expect(
      buildCourseTwinPuttEventPayload({
        holeNumber: 1,
        puttNumber: 1,
        result,
      }),
    ).toMatchObject({
      holeNumber: 1,
      puttNumber: 1,
      source: "modelled",
      holed: true,
      aimOffsetDeg: 0,
      pacePercent: 100,
    });
    expect(
      buildCourseTwinPuttReplay({
        id: "putt-1",
        holeNumber: 1,
        puttNumber: 1,
        result,
      }),
    ).toMatchObject({
      shot: { clubType: "putter", rollProvenance: "reconstructed" },
      simulation: {
        provenance: "putting-contour-model",
        bounceCount: 0,
        penalty: null,
      },
    });
  });
});
