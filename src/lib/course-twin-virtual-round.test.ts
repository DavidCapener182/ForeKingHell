import { simulateCourseTwinReplayShot } from "./course-twin-physics";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CourseTwinHole, CourseTwinPoint } from "@/lib/course-twin-contract";
import type { CourseTwinStrategyClub } from "@/lib/course-twin-strategy";
import {
  buildCourseTwinVirtualShot,
  courseTwinPlayClubs,
  drawCourseTwinShot,
  courseTwinShotPool,
  courseTwinShotSelection,
  type CourseTwinRecordedShot,
  courseTwinAimDirectionDegToPoint,
  courseTwinVirtualClubOptions,
  courseTwinVirtualShotKind,
  courseTwinVirtualShotKindOptions,
} from "@/lib/course-twin-virtual-round";

const hole: CourseTwinHole = {
  holeNumber: 5,
  par: 4,
  yards: 360,
  strokeIndex: 3,
  tee: [0, 0, 0],
  green: [329, 0, 0],
  centerline: [
    [0, 0, 0],
    [329, 0, 0],
  ],
};

const club: CourseTwinStrategyClub = {
  clubId: "driver",
  clubType: "driver",
  sampleSize: 32,
  confidenceScore: 84,
  carryMedianYd: 225,
  aimOffsetYd: 0,
  landingCloud: [],
  probabilities: {
    tee: 0,
    fairway: 0.7,
    green: 0,
    rough: 0.2,
    bunker: 0.05,
    water: 0.05,
    trees: 0,
    out_of_bounds: 0,
  },
  averageRemainingYd: 135,
  expectedRiskStrokes: 0.5,
  confidence: "measured",
  shotModel: {
    carryMedianYd: 225,
    carryStdDevYd: 8,
    totalMedianYd: 239,
    sideMeanYd: 1.5,
    sideStdDevYd: 11,
    ballSpeedMeanMph: 148,
    ballSpeedStdDevMph: 3,
    launchMeanDeg: 12.5,
    launchStdDevDeg: 1.2,
    spinMeanRpm: 2_450,
    spinStdDevRpm: 220,
    spinAxisMeanDeg: 5.5,
    spinAxisStdDevDeg: 3.2,
  },
};

const gapWedge: CourseTwinStrategyClub = {
  ...club,
  clubId: "gap-wedge",
  clubType: "gw",
  carryMedianYd: 94,
  shotModel: {
    ...club.shotModel,
    carryMedianYd: 94,
    carryStdDevYd: 5,
    totalMedianYd: 98,
    sideMeanYd: 0.5,
    sideStdDevYd: 5,
    ballSpeedMeanMph: 72,
    ballSpeedStdDevMph: 4,
    launchMeanDeg: 29,
    launchStdDevDeg: 2,
    spinMeanRpm: 7_100,
    spinStdDevRpm: 600,
  },
};

const driverSwing: CourseTwinRecordedShot = {
  id: "d1",
  clubId: club.clubId,
  clubType: club.clubType,
  kind: "full",
  shotNumber: 27,
  shotAt: "2026-11-30T09:30:00Z",
  carryYd: 217.5,
  totalYd: 234,
  sideYd: -12,
  apexFt: 89.3,
  ballSpeedMph: 139,
  clubSpeedMph: 104,
  launchAngleDeg: 14.1,
  launchDirectionDeg: 2.4,
  spinRateRpm: 3107,
  spinAxisDeg: -13.5,
};
const wedgeSwing: CourseTwinRecordedShot = {
  ...driverSwing,
  id: "w1",
  clubId: gapWedge.clubId,
  clubType: gapWedge.clubType,
  carryYd: 94,
  totalYd: 98,
  sideYd: 1.1,
  spinAxisDeg: 1.6,
  spinRateRpm: 7700,
  launchAngleDeg: 30,
  launchDirectionDeg: 0.5,
  ballSpeedMph: 80,
};

describe("Course Twin virtual round", () => {
  const now = new Date("2026-12-23T12:00:00.000Z");
  beforeEach(() => {
    vi.setSystemTime(now);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("builds Play clubs from eligible saved swings even without a 30-day Plan profile", () => {
    const older = { ...driverSwing, shotAt: "2026-10-15T08:30:00Z" };
    const expired = { ...wedgeSwing, clubId: "expired", shotAt: "2026-08-15T08:30:00Z" };
    const bag = courseTwinPlayClubs([older, expired, wedgeSwing], 110, "tee");
    expect(bag.map((entry) => entry.clubId)).toEqual([gapWedge.clubId, club.clubId]);
    expect(courseTwinShotSelection([older], bag[1], 300, "tee").pool).toEqual([older]);
    expect(courseTwinPlayClubs([expired], 110, "tee")).toEqual([]);
  });

  it("keeps clubs with the same name distinct and short shots out of full-swing distances", () => {
    const second = {
      ...wedgeSwing,
      id: "second",
      carryYd: 106,
      launchAngleDeg: null,
      spinRateRpm: 7300,
    };
    const chip = { ...wedgeSwing, kind: "chip" as const, carryYd: 15, id: "chip" };
    const other = { ...chip, id: "other", clubId: "other-wedge" };
    const shots = [chip, other, wedgeSwing, second];
    expect(courseTwinPlayClubs([other], 150, "tee")).toEqual([]);
    const bag = courseTwinPlayClubs(shots, 25, "rough");
    expect(bag).toMatchObject([
      {
        clubId: gapWedge.clubId,
        carryMedianYd: 100,
        shotModel: { launchMeanDeg: 30, spinMeanRpm: 7500 },
      },
      { clubId: other.clubId, carryMedianYd: null },
    ]);
    expect(courseTwinShotSelection(shots, bag[1], 150, "tee").pool).toEqual([]);
    expect(courseTwinShotSelection(shots, bag[1], 18, "rough", "chip").pool).toEqual([other]);
    expect(courseTwinShotSelection(shots, bag[1], 45, "rough")).toEqual({
      kind: "chip",
      pool: [other],
    });
    expect(courseTwinShotSelection(shots, bag[1], 45, "rough", "pitch").pool).toEqual([]);
  });

  it("uses the time the swing was hit, including the exact three-month boundary", () => {
    const first = { ...driverSwing, id: "first", shotAt: "2026-09-23T12:00:00.000Z" };
    const latest = { ...driverSwing, id: "latest", shotAt: now.toISOString() };
    const invalid = [
      { ...first, shotAt: "2026-09-23T11:59:59.999Z" },
      { ...first, shotAt: "2026-12-23T12:00:00.001Z" },
      { ...first, shotAt: "unknown" },
    ];
    expect(courseTwinShotPool([...invalid, first, latest], club.clubId, "full")).toEqual([
      first,
      latest,
    ]);
    expect(drawCourseTwinShot(invalid)).toBeNull();
    expect(drawCourseTwinShot([...invalid, latest], latest.id)).toBe(latest);
  });

  it("clamps a calendar-month cutoff to the last day of February, including leap years", () => {
    for (const [year, day] of [
      [2026, 28],
      [2028, 29],
    ]) {
      vi.setSystemTime(new Date(`${year}-05-31T13:45:00.000Z`));
      const first = { ...driverSwing, shotAt: `${year}-02-${day}T13:45:00.000Z` };
      const older = { ...first, shotAt: `${year}-02-${day}T13:44:59.999Z` };
      expect(courseTwinShotPool([first, older], club.clubId, "full")).toEqual([first]);
    }
  });

  it("halves each swing's weight every 30 days, independent of row order", () => {
    const shots = [0, 30, 60].map((days) => ({
      ...driverSwing,
      id: String(days),
      shotAt: new Date(now.getTime() - days * 86_400_000).toISOString(),
    }));
    for (const pool of [shots, [...shots].reverse()]) {
      // Evenly spaced draws make the probability check deterministic.
      const draws = Array.from({ length: 700 }, (_, i) =>
        drawCourseTwinShot(pool, undefined, () => (i + 0.5) / 700),
      );
      expect(shots.map((shot) => draws.filter((draw) => draw === shot).length)).toEqual([
        400, 200, 100,
      ]);
    }
    expect(drawCourseTwinShot(shots, shots[0].id, () => 0.65)).toBe(shots[1]);
    expect(drawCourseTwinShot(shots, shots[0].id, () => 0.68)).toBe(shots[2]);
  });

  it("lets a chip expire mid-round and only falls back to this club's recent full swing", () => {
    const chip = {
      ...wedgeSwing,
      id: "chip",
      kind: "chip" as const,
      shotAt: "2026-09-23T12:00:00Z",
    };
    const bag = [chip, wedgeSwing, driverSwing];
    const original = courseTwinShotPool(bag, gapWedge.clubId, "chip");
    expect(original).toEqual([chip]);
    vi.setSystemTime(new Date(now.getTime() + 1));
    expect(drawCourseTwinShot(original)).toBeNull();
    expect(courseTwinShotPool(bag, gapWedge.clubId, "chip")).toEqual([wedgeSwing]);
    expect(courseTwinShotPool([chip, driverSwing], gapWedge.clubId, "chip")).toEqual([]);
  });

  it("draws one intact swing for the selected club and avoids an immediate repeat", () => {
    const right = {
      ...driverSwing,
      id: "d2",
      carryYd: 206.2,
      sideYd: 15.2,
      launchAngleDeg: 11,
      spinAxisDeg: 21,
    };
    const bag = [driverSwing, wedgeSwing, right];
    const eligible = courseTwinShotPool(bag, club.clubId, "full");
    expect(eligible).toEqual([driverSwing, right]);
    expect(drawCourseTwinShot(eligible, undefined, () => 0)).toBe(driverSwing);
    expect(drawCourseTwinShot(eligible, undefined, () => 0.97)).toBe(right);
    expect(drawCourseTwinShot(eligible, right.id)).toBe(driverSwing);
    expect(drawCourseTwinShot([right], right.id)).toBe(right);
    expect(drawCourseTwinShot(courseTwinShotPool(bag, "other-club", "full"))).toBeNull();
    const input = { hole, start: hole.tee, club, aimOffsetYd: 0, shotNumber: 1 };
    expect(() => buildCourseTwinVirtualShot({ ...input, recording: wedgeSwing })).toThrow(/club/);
    for (const recording of eligible) {
      const result = buildCourseTwinVirtualShot({ ...input, recording });
      expect(result).toEqual(buildCourseTwinVirtualShot({ ...input, recording }));
      expect(result.provenance).toBe("recorded-shot");
      expect(result.sampled).toMatchObject({
        scaled: false,
        recordedAt: recording.shotAt,
        recordedNumber: 27,
        carryYd: recording.carryYd,
        sideYd: recording.sideYd,
        spinAxisDeg: recording.spinAxisDeg,
        ballSpeedMph: 139,
        clubSpeedMph: 104,
      });
      for (const [metric, value] of Object.entries({
        carryYd: recording.carryYd,
        sideCarryYd: recording.sideYd,
        totalYd: 234,
        ballSpeedMph: 139,
        apexFt: 89.3,
        launchAngleDeg: recording.launchAngleDeg,
        launchDirectionDeg: 2.4,
        spinRate: 3107,
        spinAxis: recording.spinAxisDeg,
      }))
        expect(result.shot.metrics).toHaveProperty(metric, { value, provenance: "measured" });
      const sim = simulateCourseTwinReplayShot(
        result.shot,
        { groundHeight: () => 0, surfaceAt: () => "fairway" },
        { simulateRunout: true },
      );
      expect(sim.carryPosition.x / 0.9144).toBeCloseTo(recording.carryYd);
      expect(sim.carryPosition.z / 0.9144).toBeCloseTo(recording.sideYd);
      expect(sim.apexM / 0.3048).toBeCloseTo(89.3, 0);
    }
  });

  it("moves the same deterministic sample when the golfer changes aim", () => {
    const left = buildCourseTwinVirtualShot({
      recording: driverSwing,
      hole,
      start: hole.tee,
      club,
      aimOffsetYd: -12,
      shotNumber: 2,
    });
    const right = buildCourseTwinVirtualShot({
      recording: driverSwing,
      hole,
      start: hole.tee,
      club,
      aimOffsetYd: 12,
      shotNumber: 2,
    });

    expect(left.shot.carryEnd[2]).toBeLessThan(right.shot.carryEnd[2]);
    expect(left.sampled.aimOffsetYd).toBe(-12);
    expect(right.sampled.aimOffsetYd).toBe(12);
  });

  it("rotates the start line without changing the sampled strike", () => {
    const left = buildCourseTwinVirtualShot({
      recording: driverSwing,
      hole,
      start: hole.tee,
      club,
      aimOffsetYd: 0,
      aimDirectionDeg: -12,
      shotNumber: 7,
    });
    const right = buildCourseTwinVirtualShot({
      recording: driverSwing,
      hole,
      start: hole.tee,
      club,
      aimOffsetYd: 0,
      aimDirectionDeg: 12,
      shotNumber: 7,
    });

    expect(left.sampled.carryYd).toBe(right.sampled.carryYd);
    expect(left.sampled.sideYd).toBe(right.sampled.sideYd);
    expect(left.sampled.spinAxisDeg).toBe(right.sampled.spinAxisDeg);
    expect(left.sampled.aimDirectionDeg).toBe(-12);
    expect(right.sampled.aimDirectionDeg).toBe(12);
    expect(left.shot.carryEnd[2]).toBeLessThan(right.shot.carryEnd[2]);
    expect(left.shot.metrics.launchDirectionDeg?.value).not.toBeNull();
  });

  it("turns a clicked terrain point into a bounded start direction", () => {
    expect(
      courseTwinAimDirectionDegToPoint(hole.tee, hole.green, [100, 0, -20], "full"),
    ).toBeLessThan(0);
    expect(
      courseTwinAimDirectionDegToPoint(hole.tee, hole.green, [100, 0, 20], "full"),
    ).toBeGreaterThan(0);
    expect(courseTwinAimDirectionDegToPoint(hole.tee, hole.green, [1, 0, 100], "chip")).toBe(20);
  });

  it("keeps missing launch data unavailable and preserves the recorded miss", () => {
    const recording = {
      ...driverSwing,
      launchAngleDeg: null,
      launchDirectionDeg: null,
      apexFt: null,
      spinRateRpm: null,
      spinAxisDeg: null,
      totalYd: null,
    };
    const result = buildCourseTwinVirtualShot({
      recording,
      hole,
      start: hole.tee,
      club,
      aimOffsetYd: 0,
      shotNumber: 1,
    });
    expect(result.shot.carryEnd[2]).toBeCloseTo(-12 * 0.9144);
    for (const key of [
      "launchAngleDeg",
      "launchDirectionDeg",
      "spinRate",
      "spinAxis",
      "apexFt",
      "totalYd",
    ]) {
      expect(result.shot.metrics).toHaveProperty(key, { value: null, provenance: "unavailable" });
    }
  });

  it("uses a saved short swing as struck or visibly scales one full swing from that club", () => {
    const saved = {
      ...wedgeSwing,
      id: "chip",
      kind: "chip" as const,
      carryYd: 9,
      totalYd: 19,
      apexFt: 1.8,
    };
    const input = {
      hole,
      start: [311, 0, 0] as CourseTwinPoint,
      club: gapWedge,
      aimOffsetYd: 0,
      shotNumber: 3,
    };
    const pool = courseTwinShotPool([driverSwing, wedgeSwing, saved], gapWedge.clubId, "chip");
    expect(pool).toEqual([saved]);
    const direct = buildCourseTwinVirtualShot({ ...input, recording: pool[0] });
    expect(direct.sampled).toMatchObject({ carryYd: 9, totalYd: 19, sideYd: 1.1, scaled: false });
    expect(courseTwinShotPool([saved], gapWedge.clubId, "full")).toEqual([]);
    const fallback = courseTwinShotPool([driverSwing, wedgeSwing], gapWedge.clubId, "chip");
    expect(fallback).toEqual([wedgeSwing]);
    const derived = buildCourseTwinVirtualShot({ ...input, recording: fallback[0] });
    expect(derived.sampled.scaled).toBe(true);
    expect(derived.sampled.sideYd / derived.sampled.carryYd).toBeCloseTo(
      wedgeSwing.sideYd / wedgeSwing.carryYd,
    );
    expect(derived.shot.metrics.carryYd.provenance).toBe("derived");
    expect(() =>
      buildCourseTwinVirtualShot({ ...input, recording: wedgeSwing, lieSurface: "water" }),
    ).toThrow(/relief/);
  });

  it("turns a twenty-yard rough leave into a scaled chip rather than a full wedge", () => {
    const chip = buildCourseTwinVirtualShot({
      recording: wedgeSwing,
      hole,
      start: [311, 0, 0],
      club: gapWedge,
      aimOffsetYd: 0,
      shotNumber: 3,
      lieSurface: "rough",
      surfaceAt: (x) => (x >= 316 ? "green" : "rough"),
    });

    expect(chip.sampled.shotKind).toBe("chip");
    expect(chip.sampled.lieSurface).toBe("rough");
    expect(chip.sampled.landingSurface).toBe("green");
    expect(chip.sampled.carryYd).toBeGreaterThan(7);
    expect(chip.sampled.carryYd).toBeLessThan(16);
    expect(chip.sampled.totalYd).toBeGreaterThan(chip.sampled.carryYd);
    expect(chip.sampled.totalYd).toBeLessThan(24);
    expect(chip.sampled.launchAngleDeg).toBeGreaterThanOrEqual(15);
    expect(chip.sampled.launchAngleDeg).toBeLessThanOrEqual(28);
    expect(chip.shot.metrics.apexFt.value).toBeLessThanOrEqual(11);
  });

  it("reduces rollout when the same chip lands in rough instead of on the green", () => {
    const input = {
      recording: wedgeSwing,
      hole,
      start: [311, 0, 0] as CourseTwinPoint,
      club: gapWedge,
      aimOffsetYd: 0,
      shotNumber: 4,
      lieSurface: "rough" as const,
    };
    const greenLanding = buildCourseTwinVirtualShot({
      ...input,
      surfaceAt: () => "green",
    });
    const roughLanding = buildCourseTwinVirtualShot({
      ...input,
      surfaceAt: () => "rough",
    });

    expect(greenLanding.sampled.carryYd).toBe(roughLanding.sampled.carryYd);
    expect(greenLanding.sampled.totalYd - greenLanding.sampled.carryYd).toBeGreaterThan(
      roughLanding.sampled.totalYd - roughLanding.sampled.carryYd,
    );
  });

  it("scales impact spin to the short stroke and lets the solver finish the shot", () => {
    for (const yards of [5, 10, 20, 30]) {
      for (const kind of ["bunker-splash", "chip", "pitch"] as const) {
        const result = buildCourseTwinVirtualShot({
          recording: wedgeSwing,
          hole,
          club: gapWedge,
          shotNumber: 3,
          aimOffsetYd: 0,
          start: [hole.green[0] - yards * 0.9144, 0, hole.green[2]],
          lieSurface: kind === "bunker-splash" ? "bunker" : "rough",
          requestedShotKind: kind,
          surfaceAt: () => "green",
        });
        const sim = simulateCourseTwinReplayShot(
          result.shot,
          { groundHeight: () => 0, surfaceAt: () => "green" },
          { simulateRunout: true },
        );
        if (yards === 5) expect(sim.input.backSpinRpm).toBeLessThan(3000);
        expect(sim.finalPosition.x).toBeGreaterThan(result.shot.start[0]);
        expect(sim.totalDistanceM).toBeLessThan(yards * 1.8);
        expect(sim.frames.at(-1)?.phase).toBe("stopped");
      }
    }
  });

  it("uses a high soft splash from a short bunker lie", () => {
    const splash = buildCourseTwinVirtualShot({
      recording: wedgeSwing,
      hole,
      start: [311, 0, 0],
      club: gapWedge,
      aimOffsetYd: 0,
      shotNumber: 5,
      lieSurface: "bunker",
      surfaceAt: () => "green",
    });

    expect(splash.sampled.shotKind).toBe("bunker-splash");
    expect(splash.sampled.launchAngleDeg).toBeGreaterThanOrEqual(40);
    expect(splash.sampled.carryYd / splash.sampled.totalYd).toBeGreaterThan(0.78);
  });

  it("offers scoring clubs only for short-game leaves", () => {
    const pitchingWedge = {
      ...gapWedge,
      clubId: "pitching-wedge",
      clubType: "pw",
      carryMedianYd: 112,
      shotModel: { ...gapWedge.shotModel, carryMedianYd: 112 },
    };
    const swings = [driverSwing, wedgeSwing, { ...wedgeSwing, clubId: pitchingWedge.clubId }];
    const options = courseTwinVirtualClubOptions(
      [club, pitchingWedge, gapWedge],
      20,
      swings,
      "fairway",
    );

    expect(options.map((option) => option.clubType)).toEqual(["gw", "pw"]);
    expect(
      courseTwinVirtualClubOptions([club, pitchingWedge, gapWedge], 120, swings, "fairway"),
    ).toHaveLength(3);
  });

  it("retains a playable iron when the wedge has no saved swing for the selected short shot", () => {
    const iron = { ...club, clubId: "seven", clubType: "7i" };
    const ironSwing = { ...driverSwing, clubId: iron.clubId };
    const bag = [gapWedge, iron];
    for (const kind of ["full", "half", "pitch", "chip", "bunker-splash"] as const) {
      expect(courseTwinVirtualClubOptions(bag, 30, [ironSwing], "bunker", kind)).toEqual([iron]);
    }
    const chip = { ...wedgeSwing, kind: "chip" as const };
    const recordings = [ironSwing, chip];
    expect(courseTwinVirtualClubOptions(bag, 25, recordings, "fairway")).toEqual([gapWedge]);
    expect(courseTwinVirtualClubOptions(bag, 25, recordings, "fairway", "full")).toEqual([iron]);
    expect(courseTwinVirtualClubOptions(bag, 100.3, recordings, "fairway")).toEqual([iron]);
    expect(courseTwinVirtualClubOptions(bag, 25, [chip], "fairway", "pitch")).toEqual(bag);
    expect(courseTwinVirtualClubOptions(bag, 25, [chip], "fairway", "chip")).toEqual([gapWedge]);
  });

  it("opens a long wedge on a measured swing and respects hand-picked short shots", () => {
    const bag = [wedgeSwing];
    const half = { ...wedgeSwing, kind: "half" as const };
    expect(courseTwinShotSelection(bag, gapWedge, 128, "tee")).toEqual({ kind: "full", pool: bag });
    expect(courseTwinShotSelection([...bag, half], gapWedge, 128, "tee")).toEqual({
      kind: "half",
      pool: [half],
    });
    expect(courseTwinShotSelection(bag, gapWedge, 128, "tee", "half").kind).toBe("half");
    expect(courseTwinShotSelection(bag, gapWedge, 85, "fairway").kind).toBe("half");
    expect(courseTwinVirtualClubOptions([club, gapWedge], 128, bag, "tee")).toEqual([
      gapWedge,
      club,
    ]);
  });

  it("uses a controlled half wedge by default inside one hundred yards", () => {
    const halfWedge = buildCourseTwinVirtualShot({
      recording: wedgeSwing,
      hole,
      start: [251, 0, 0],
      club: gapWedge,
      aimOffsetYd: 0,
      shotNumber: 6,
      lieSurface: "fairway",
      surfaceAt: () => "green",
    });

    expect(courseTwinVirtualShotKind(85, "fairway")).toBe("half");
    expect(halfWedge.sampled.shotKind).toBe("half");
    expect(halfWedge.sampled.carryYd).toBeGreaterThan(70);
    expect(halfWedge.sampled.carryYd).toBeLessThan(90);
    expect(halfWedge.sampled.totalYd).toBeLessThan(100);
    expect(halfWedge.sampled.launchAngleDeg).toBeGreaterThanOrEqual(23);
    expect(halfWedge.sampled.launchAngleDeg).toBeLessThanOrEqual(38);
  });

  it("offers explicit shot choices appropriate to the remaining distance", () => {
    for (const distance of [2, 20, 31, 48, 61, 85, 100, 100.3]) {
      for (const lie of ["fairway", "rough", "trees", "tee"] as const) {
        expect(courseTwinVirtualShotKindOptions(distance, lie)).toEqual([
          "full",
          "half",
          "pitch",
          "chip",
        ]);
      }
      expect(courseTwinVirtualShotKindOptions(distance, "bunker")).toEqual([
        "full",
        "half",
        "pitch",
        "chip",
        "bunker-splash",
      ]);
    }
    expect(courseTwinVirtualShotKindOptions(20, "water")).toEqual([]);
    expect(courseTwinVirtualShotKindOptions(20, "out_of_bounds")).toEqual([]);
    expect(courseTwinVirtualShotKindOptions(102, "fairway", "pw")).toEqual(["half", "full"]);
    expect(courseTwinVirtualShotKindOptions(102, "fairway", "gw")).toEqual(["half", "full"]);
    expect(courseTwinVirtualShotKindOptions(102, "fairway", "driver")).toEqual(["full"]);
    expect(courseTwinVirtualShotKindOptions(120, "fairway")).toEqual(["full"]);
  });

  it("keeps a controlled half shot available when a wedge is selected just beyond 100 yards", () => {
    const controlledWedge = buildCourseTwinVirtualShot({
      recording: wedgeSwing,
      hole,
      start: [236, 0, 0],
      club: gapWedge,
      aimOffsetYd: 0,
      shotNumber: 8,
      lieSurface: "fairway",
      surfaceAt: () => "green",
    });

    expect(courseTwinVirtualShotKind(102, "fairway", "gw")).toBe("half");
    expect(controlledWedge.sampled.shotKind).toBe("half");
    expect(controlledWedge.sampled.carryYd).toBeGreaterThan(80);
    expect(controlledWedge.sampled.totalYd).toBeLessThan(120);
  });

  it("honours the selected short-shot button without accepting an invalid choice", () => {
    const input = {
      recording: wedgeSwing,
      hole,
      start: [251, 0, 0] as CourseTwinPoint,
      club: gapWedge,
      aimOffsetYd: 0,
      shotNumber: 7,
      lieSurface: "fairway" as const,
      surfaceAt: () => "green" as const,
    };
    const selectedFull = buildCourseTwinVirtualShot({
      ...input,
      requestedShotKind: "full",
    });
    const selectedChip = buildCourseTwinVirtualShot({
      ...input,
      requestedShotKind: "chip",
    });

    expect(selectedFull.sampled.shotKind).toBe("full");
    expect(selectedChip.sampled.shotKind).toBe("chip");
    expect(
      buildCourseTwinVirtualShot({ ...input, requestedShotKind: "bunker-splash" }).sampled.shotKind,
    ).toBe("half");
  });
});
