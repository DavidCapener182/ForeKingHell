import { describe, expect, it } from "vitest";

import {
  sampleCourseTwinSimulation,
  simulateCourseTwinReplayShot,
  simulateCourseTwinShot,
  type CourseTwinPhysicsEnvironment,
  type CourseTwinShotInput,
} from "@/lib/course-twin-physics";
import type { CourseTwinReplayShot } from "@/lib/course-twin-contract";

const driver: CourseTwinShotInput = {
  position: { x: 0, y: 0.02135, z: 0 },
  direction: { x: 1, z: 0 },
  ballSpeedMps: 67,
  launchAngleDeg: 12.5,
  backSpinRpm: 2_450,
  sideSpinRpm: 0,
};

const environment = (
  surface: CourseTwinPhysicsEnvironment["surfaceAt"],
): CourseTwinPhysicsEnvironment => ({
  groundHeight: () => 0,
  surfaceAt: surface,
});

const replayShot: CourseTwinReplayShot = {
  id: "saved-shot-1",
  holeNumber: 5,
  holeShotNumber: 1,
  clubType: "driver",
  start: [0, 0, 0],
  carryEnd: [190, 0, 8],
  totalEnd: [207, 0, 9],
  trajectory: [],
  metrics: {
    carryYd: { value: 208, provenance: "measured" },
    totalYd: { value: 226, provenance: "measured" },
    sideCarryYd: { value: 8.7, provenance: "measured" },
    apexFt: { value: 82, provenance: "measured" },
    ballSpeedMph: { value: 147, provenance: "measured" },
    launchAngleDeg: { value: 12.4, provenance: "measured" },
    spinRate: { value: 2_480, provenance: "measured" },
    spinAxis: { value: 2.5, provenance: "measured" },
  },
  placementProvenance: "derived",
  trajectoryProvenance: "reconstructed",
  rollProvenance: "reconstructed",
};

describe("Course Twin deterministic golf physics", () => {
  it("produces deterministic, plausible driver flight with bounce and roll", () => {
    const first = simulateCourseTwinShot(
      driver,
      environment(() => "fairway"),
    );
    const second = simulateCourseTwinShot(
      driver,
      environment(() => "fairway"),
    );

    expect(first).toEqual(second);
    expect(first.carryDistanceM).toBeGreaterThan(165);
    expect(first.carryDistanceM).toBeLessThan(275);
    expect(first.totalDistanceM).toBeGreaterThan(first.carryDistanceM);
    expect(first.apexM).toBeGreaterThan(15);
    expect(first.bounceCount).toBeGreaterThan(0);
    expect(first.penalty).toBeNull();
  });

  it("rolls materially farther on a green than in rough", () => {
    const lowShot = { ...driver, ballSpeedMps: 34, launchAngleDeg: 8, backSpinRpm: 1_200 };
    const green = simulateCourseTwinShot(
      lowShot,
      environment(() => "green"),
    );
    const rough = simulateCourseTwinShot(
      lowShot,
      environment(() => "rough"),
    );
    const greenRoll = green.totalDistanceM - green.carryDistanceM;
    const roughRoll = rough.totalDistanceM - rough.carryDistanceM;
    expect(greenRoll).toBeGreaterThan(roughRoll + 3);
  });

  it("stops and records a water penalty at first contact", () => {
    const result = simulateCourseTwinShot(
      { ...driver, ballSpeedMps: 46 },
      environment((x) => (x > 80 ? "water" : "fairway")),
    );
    expect(result.penalty).toBe("water");
    expect(result.landingSurface).toBe("water");
    expect(result.finalSurface).toBe("water");
  });

  it("rejects impossible launch data at the simulation boundary", () => {
    expect(() =>
      simulateCourseTwinShot(
        { ...driver, ballSpeedMps: 999 },
        environment(() => "fairway"),
      ),
    ).toThrow(/Ball speed/);
  });

  it("reconstructs a saved shot with deterministic phases and exact mapped endpoints", () => {
    const first = simulateCourseTwinReplayShot(
      replayShot,
      environment(() => "fairway"),
    );
    const second = simulateCourseTwinReplayShot(
      replayShot,
      environment(() => "fairway"),
    );

    expect(first).toEqual(second);
    expect(first.carryPosition.x).toBeCloseTo(replayShot.carryEnd[0]);
    expect(first.carryPosition.z).toBeCloseTo(replayShot.carryEnd[2]);
    expect(first.finalPosition.x).toBeCloseTo(replayShot.totalEnd[0]);
    expect(first.finalPosition.z).toBeCloseTo(replayShot.totalEnd[2]);
    expect(first.frames.some((frame) => frame.phase === "flight")).toBe(true);
    expect(first.frames.some((frame) => frame.phase === "bounce" || frame.phase === "roll")).toBe(
      true,
    );
    expect(first.landingSurface).toBe("fairway");
    expect(first.finalSurface).toBe("fairway");
    expect(first.provenance).toBe("physics-reconstructed");

    const finish = sampleCourseTwinSimulation(first, 1);
    expect(finish?.phase).toBe("stopped");
    expect(finish?.position).toEqual(first.finalPosition);
  });

  it("fits measured carry and apex while new shots can roll away from the recorded total", () => {
    const slope: CourseTwinPhysicsEnvironment = {
      groundHeight: (_, z) => z * 0.02,
      surfaceAt: () => "green",
    };
    const saved = simulateCourseTwinReplayShot(replayShot, slope);
    const played = simulateCourseTwinReplayShot(replayShot, slope, { simulateRunout: true });
    expect(played.carryPosition).toEqual(saved.carryPosition);
    expect(played.apexM).toBeCloseTo(82 * 0.3048, 1);
    expect(played.flightTimeS).toBeGreaterThan(4);
    expect(played.finalPosition.z).toBeLessThan(saved.finalPosition.z - 0.5);
    expect(saved.finalPosition.x).toBe(207);
    expect(saved.finalPosition.z).toBe(9);
    for (const result of [played, saved]) {
      expect(result.frames.every((f, i) => i === 0 || f.timeS > result.frames[i - 1].timeS)).toBe(
        true,
      );
      expect(
        sampleCourseTwinSimulation(result, result.flightTimeS / result.totalTimeS)?.position.x,
      ).toBeCloseTo(190);
    }
  });

  it("captures the last roll of a chip only in simulated play and leaves the measured finish alone", () => {
    const green = environment(() => "green");
    const chip: CourseTwinReplayShot = {
      ...replayShot,
      clubType: "Pitching Wedge",
      carryEnd: [12, 0, 0],
      totalEnd: [16, 0, 0],
      metrics: {
        ...replayShot.metrics,
        carryYd: { value: 13.12, provenance: "measured" },
        totalYd: { value: 17.5, provenance: "measured" },
        sideCarryYd: { value: 0, provenance: "measured" },
        apexFt: { value: 5, provenance: "measured" },
        ballSpeedMph: { value: 29, provenance: "measured" },
        launchAngleDeg: { value: 24, provenance: "measured" },
        spinRate: { value: 2700, provenance: "measured" },
        spinAxis: { value: 0, provenance: "measured" },
      },
    };
    const free = simulateCourseTwinReplayShot(chip, green, { simulateRunout: true });
    const cup = { x: free.finalPosition.x - 0.25, z: 0 };
    const captured = simulateCourseTwinReplayShot(chip, green, { simulateRunout: true, cup });
    expect(captured.finalPosition).toMatchObject(cup);
    expect(captured.cupEntryTimeS).toBeGreaterThan(captured.flightTimeS);
    expect(captured.totalTimeS).toBeCloseTo(captured.cupEntryTimeS! + 0.13);
    expect(captured.frames.at(-2)?.position.x).toBeLessThan(cup.x);
    expect(captured.frames.at(-1)?.phase).toBe("stopped");
    const outside = simulateCourseTwinReplayShot(chip, green, {
      simulateRunout: true,
      cup: { ...cup, z: 0.08 },
    });
    expect(outside.finalPosition).toEqual(free.finalPosition);
    const recorded = simulateCourseTwinReplayShot(chip, green, { cup });
    expect(recorded.finalPosition.x).toBe(16);
    expect(recorded.cupEntryTimeS).toBeUndefined();
  });

  it("preserves the forward first hop of a recorded wedge that finishes behind its pitch mark", () => {
    const sim = simulateCourseTwinReplayShot(
      {
        ...replayShot,
        clubType: "PW",
        carryEnd: [100, 0, 0],
        totalEnd: [98, 0, 0],
        metrics: {
          ...replayShot.metrics,
          carryYd: { value: 109.36, provenance: "measured" },
          totalYd: { value: 107.17, provenance: "measured" },
          ballSpeedMph: { value: 90, provenance: "measured" },
          launchAngleDeg: { value: 31, provenance: "measured" },
          spinRate: { value: 9600, provenance: "measured" },
          spinAxis: { value: 0, provenance: "measured" },
        },
      },
      environment(() => "green"),
    );
    const landing = sim.frames.filter((f) => f.phase !== "flight");
    expect(landing[0].velocity.x).toBeGreaterThan(0);
    expect(Math.max(...landing.map((f) => f.position.x))).toBeGreaterThan(100.5);
    expect(landing.some((f) => f.phase === "roll" && f.velocity.x < 0)).toBe(true);
    expect(sim.finalPosition.x).toBe(98);
    expect(landing.at(-1)!.velocity.x).toBe(0);
  });

  it("keeps a recorded putt on the ground, with no flight or hop", () => {
    const putt = simulateCourseTwinReplayShot(
      { ...replayShot, clubType: "Putter", carryEnd: [3, 0, 0], totalEnd: [3, 0, 0] },
      environment(() => "green"),
    );
    expect(putt.flightTimeS).toBe(0);
    expect(putt.bounceCount).toBe(0);
    expect(putt.frames.every((f) => f.phase === "roll" || f.phase === "stopped")).toBe(true);
    expect(putt.finalPosition.x).toBe(3);
    expect(sampleCourseTwinSimulation(putt, 0.5)!.position.x).toBeGreaterThan(1.5);
  });

  it("keeps a strongly shaped tracer smooth and progressing toward carry", () => {
    const shaped = simulateCourseTwinReplayShot(
      {
        ...replayShot,
        metrics: {
          ...replayShot.metrics,
          spinAxis: { value: 18, provenance: "derived" },
          launchDirectionDeg: { value: -7, provenance: "derived" },
        },
      },
      environment(() => "fairway"),
    );
    const flight = shaped.frames.filter(
      (frame) => frame.timeS <= shaped.flightTimeS + Number.EPSILON,
    );
    const chord = {
      x: shaped.carryPosition.x - flight[0].position.x,
      z: shaped.carryPosition.z - flight[0].position.z,
    };
    const chordLength = Math.hypot(chord.x, chord.z);
    let previousProgress = -Infinity;

    for (const frame of flight) {
      const relative = {
        x: frame.position.x - flight[0].position.x,
        z: frame.position.z - flight[0].position.z,
      };
      const progress = (relative.x * chord.x + relative.z * chord.z) / chordLength;
      expect(progress).toBeGreaterThanOrEqual(previousProgress - 0.05);
      previousProgress = progress;
    }
    expect(shaped.input.launchAzimuthDeg).toBe(-7);
    expect(shaped.carryPosition.x).toBeCloseTo(replayShot.carryEnd[0]);
    expect(shaped.carryPosition.z).toBeCloseTo(replayShot.carryEnd[2]);
  });

  it("keeps the airborne tracer smooth above detailed terrain", () => {
    const detailedTerrain: CourseTwinPhysicsEnvironment = {
      groundHeight: (x, z) => Math.sin(x * 0.8) * 1.4 + Math.cos(z * 1.1) * 0.6,
      surfaceAt: () => "fairway",
    };
    const result = simulateCourseTwinReplayShot(replayShot, detailedTerrain);
    const flight = result.frames.filter(
      (frame) => frame.timeS <= result.flightTimeS + Number.EPSILON,
    );
    const verticalTurns = flight
      .slice(1, -1)
      .map((frame, index) =>
        Math.abs(flight[index].position.y - 2 * frame.position.y + flight[index + 2].position.y),
      );

    expect(Math.max(...verticalTurns)).toBeLessThan(0.7);
  });

  it("stops the reconstructed replay when its mapped ground path reaches water", () => {
    const result = simulateCourseTwinReplayShot(
      replayShot,
      environment((x) => (x >= 195 ? "water" : "fairway")),
    );

    expect(result.penalty).toBe("water");
    expect(result.finalSurface).toBe("water");
    expect(result.finalPosition.x).toBeGreaterThanOrEqual(195);
    expect(result.finalPosition.x).toBeLessThan(replayShot.totalEnd[0]);
    expect(result.frames.at(-1)?.phase).toBe("stopped");
  });
});
