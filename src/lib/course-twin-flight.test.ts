import { describe, it, expect } from "vitest";
import { Vector3 } from "three";
import { buildHoleFlight } from "./course-twin-flight";
import type { CourseTwinHole } from "./course-twin-contract";

const hole: CourseTwinHole = {
  holeNumber: 1,
  par: 4,
  yards: 400,
  strokeIndex: null,
  tee: [0, 0, 0],
  green: [160, 0, -160],
  centerline: [
    [0, 0, 0],
    [0, 0, -160],
    [160, 0, -160],
  ],
};
describe("Hole flyover", () => {
  it("follows the dogleg, clears elevated terrain and finishes looking at the green", () => {
    const original = structuredClone(hole);
    const terrain = (x: number) => (x > 10 ? 42 : 2);
    const flight = buildHoleFlight(hole, terrain);
    const eye = new Vector3(),
      look = new Vector3();
    for (let i = 0; i <= 100; i++) {
      flight.sample(i / 100, eye, look);
      expect(eye.y).toBeGreaterThanOrEqual(terrain(eye.x) + 8);
      if (i === 50) expect(eye.z).toBeLessThan(-115);
    }
    expect(look.toArray()).toEqual([160, 43.5, -160]);
    expect(hole).toEqual(original);
    expect(flight.seconds).toBeGreaterThan(10);
  });
  it("handles repeated points and scrubbing outside the time range", () => {
    const flight = buildHoleFlight(
      { ...hole, centerline: [hole.tee, hole.tee], green: hole.tee },
      () => 0,
    );
    const eye = new Vector3(),
      look = new Vector3();
    expect(flight.seconds).toBe(10);
    for (const t of [-1, 0, 0.5, 1, 2]) {
      flight.sample(t, eye, look);
      expect(Number.isFinite(eye.distanceTo(look))).toBe(true);
    }
    expect(look.toArray()).toEqual([0, 1.5, 0]);
  });
});
