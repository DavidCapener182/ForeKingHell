import { describe, expect, it } from "vitest";
import {
  BALL_RADIUS_M,
  CUP_RADIUS_M,
  courseTwinCaptureLimit,
  simulateCourseTwinContact,
} from "./course-twin-contact";
import type { CourseTwinPhysicsEnvironment } from "./course-twin-physics";

const approach = {
  carry: { x: 0, y: BALL_RADIUS_M, z: 0 },
  timeS: 4.3,
  velocity: { x: 24, y: -19, z: 0 },
  spin: { x: 0, y: 0, z: 430 },
};

function green(dx = 0, dz = 0): CourseTwinPhysicsEnvironment {
  return { groundHeight: (x, z) => dx * x + dz * z, surfaceAt: () => "green" };
}

describe("Course Twin ground contact", () => {
  it("uses approach speed, slope and impact offset for cup entry", () => {
    expect(courseTwinCaptureLimit(0, 0)).toBeCloseTo(1.63, 4);
    expect(courseTwinCaptureLimit(0, Math.sin(Math.PI / 36))).toBeCloseTo(1.71, 2);
    expect(courseTwinCaptureLimit(0, -Math.sin(Math.PI / 36))).toBeCloseTo(1.56, 2);
    expect(courseTwinCaptureLimit(CUP_RADIUS_M * 0.5, 0)).toBeCloseTo(1.2225, 4);
    expect(courseTwinCaptureLimit(CUP_RADIUS_M, 0)).toBe(0);
  });
  it("lets a gentle edge fall, deflects a lip-out, and misses completely outside the cup", () => {
    const putt = (z: number, speed: number, stepS = 1 / 120) =>
      simulateCourseTwinContact({
        carry: { x: 0, y: BALL_RADIUS_M, z },
        velocity: { x: speed, y: 0, z: 0 },
        spin: { x: 0, y: 0, z: 0 },
        timeS: 0,
        cup: { x: 0.2, z: 0 },
        environment: green(),
        rolling: true,
        stepS,
      });
    for (const dt of [1 / 60, 1 / 120, 1 / 240]) {
      expect(putt(0.038, 0.8, dt).holed).toBe(true);
      const lip = putt(0.038, 1.25, dt);
      expect(lip.holed).toBe(false);
      expect(lip.finalPosition.z).toBeLessThan(0.038);
      const clean = putt(0.06, 1.25, dt);
      expect(clean.finalPosition.z).toBeCloseTo(0.06, 4);
      expect(clean.finalPosition.x).toBeGreaterThan(lip.finalPosition.x);
      expect(putt(0, 1.8, dt).holed).toBe(false);
      expect(putt(0, 1.6, dt).holed).toBe(true);
    }
  });
  it("transfers spin on impact and lets a high-spin approach check after its forward hop", () => {
    const hit = (spin: number) =>
      simulateCourseTwinContact({
        ...approach,
        velocity: { x: 15, y: -17, z: 0 },
        spin: { x: 0, y: 0, z: spin },
        environment: green(),
      });
    const runner = hit(300),
      checked = hit(960);
    expect(checked.bounceCount).toBeGreaterThan(0);
    expect(Math.max(...checked.frames.map((f) => f.position.x))).toBeGreaterThan(0.4);
    expect(checked.finalPosition.x).toBeLessThan(0);
    expect(runner.finalPosition.x).toBeGreaterThan(checked.finalPosition.x + 2);
    expect(checked.frames.at(-1)).toMatchObject({
      phase: "stopped",
      velocity: { x: 0, y: 0, z: 0 },
    });
  });

  it("runs farther downhill, slows uphill, and breaks to either side across the contour", () => {
    const hit = (x: number, z: number) =>
      simulateCourseTwinContact({ ...approach, environment: green(x, z) });
    const level = hit(0, 0);
    expect(hit(-0.02, 0).finalPosition.x).toBeGreaterThan(level.finalPosition.x + 2);
    expect(hit(0.02, 0).finalPosition.x).toBeLessThan(level.finalPosition.x - 1);
    const left = hit(0, 0.025),
      right = hit(0, -0.025);
    expect(left.finalPosition.z).toBeLessThan(-0.4);
    expect(left.finalPosition.z).toBeCloseTo(-right.finalPosition.z, 6);
    const rolls = left.frames.filter((f) => f.phase === "roll");
    expect(rolls.length).toBeGreaterThan(10);
    for (const frame of rolls)
      expect(frame.position.y).toBeCloseTo(frame.position.z * 0.025 + BALL_RADIUS_M, 7);
  });

  it("loses energy on each bounce then decelerates monotonically on the flat", () => {
    const { frames, bounceCount } = simulateCourseTwinContact({
      ...approach,
      environment: green(),
    });
    expect(bounceCount).toBe(2);
    const impacts = frames.filter(
      (f) => f.phase === "bounce" && f.position.y <= BALL_RADIUS_M + 1e-6,
    );
    expect(impacts).toHaveLength(2);
    expect(impacts[1].velocity.y).toBeLessThan(impacts[0].velocity.y);
    let peak = Infinity;
    for (const frame of frames) {
      if (frame.phase !== "roll") continue;
      expect(frame.velocity.x).toBeLessThanOrEqual(peak);
      peak = frame.velocity.x;
    }
    expect(peak).toBeLessThan(0.05);
  });

  it("re-evaluates resistance and penalties along the path and can clear water on a hop", () => {
    const hit = (surfaceAt: CourseTwinPhysicsEnvironment["surfaceAt"]) =>
      simulateCourseTwinContact({ ...approach, environment: { groundHeight: () => 0, surfaceAt } });
    const normal = hit(() => "green");
    const fringe = hit((x) => (x < 4 ? "green" : "rough"));
    const sand = hit((x) => (x < 4 ? "green" : "bunker"));
    expect(fringe.finalSurface).toBe("rough");
    expect(fringe.finalPosition.x).toBeLessThan(normal.finalPosition.x - 2);
    expect(sand.finalPosition.x).toBeLessThan(fringe.finalPosition.x);
    expect(hit((x) => (x > 0.2 && x < 0.5 ? "water" : "green")).penalty).toBeNull();
    const wet = hit((x) => (x > 4 ? "water" : "green"));
    expect(wet.penalty).toBe("water");
    expect(wet.finalPosition.x).toBeCloseTo(4, 1);
    expect(hit(() => "out_of_bounds").totalTimeS).toBe(approach.timeS);
  });

  it("is repeatable, independent of rendering cadence and converges with smaller integration steps", () => {
    const hit = (stepS: number, frameIntervalS: number) =>
      simulateCourseTwinContact({
        ...approach,
        environment: green(0, 0.018),
        stepS,
        frameIntervalS,
      });
    const a = hit(1 / 120, 1 / 60);
    expect(a).toEqual(hit(1 / 120, 1 / 60));
    expect(hit(1 / 120, 1 / 24).finalPosition).toEqual(a.finalPosition);
    const fine = hit(1 / 240, 1 / 60);
    expect(fine.finalPosition.x).toBeCloseTo(a.finalPosition.x, 1);
    expect(fine.finalPosition.z).toBeCloseTo(a.finalPosition.z, 1);
    expect(() => hit(0, 1 / 60)).toThrow(RangeError);
  });
});
