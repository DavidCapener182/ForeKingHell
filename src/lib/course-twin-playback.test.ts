import { describe, it, expect } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import type { CourseTwinFrame } from "./course-twin-camera";
import { BALL_RADIUS_M } from "./course-twin-contact";
import {
  simulateCourseTwinShot,
  sampleCourseTwinSimulation,
  type CourseTwinReplaySimulation,
} from "./course-twin-physics";
import {
  courseTwinPlaybackMs,
  drapeCourseTwinSimulation,
  frameCourseTwinBall,
  landingReplayStart,
} from "./course-twin-playback";

const phone = { width: 390, height: 844, left: 26, right: 68, top: 162, bottom: 266 };
const ground = (x: number, z: number) => 0.008 * x + 0.014 * z;
function strike(speed = 40, angle = 27, spin = 6400): CourseTwinReplaySimulation {
  const input = {
    position: { x: 0, y: BALL_RADIUS_M, z: 0 },
    direction: { x: 0.8, z: -0.6 },
    ballSpeedMps: speed,
    launchAngleDeg: angle,
    backSpinRpm: spin,
  };
  return {
    ...simulateCourseTwinShot(input, { groundHeight: ground, surfaceAt: () => "green" }),
    input,
    provenance: "physics-reconstructed",
  };
}
function screen(sim: CourseTwinReplaySimulation, t: number, f: CourseTwinFrame) {
  const pin = [sim.finalPosition.x + 4, 0, sim.finalPosition.z - 2] as const;
  const view = frameCourseTwinBall(sim, t, f, ground, pin);
  const cam = new PerspectiveCamera(view.fov, f.width / f.height, 0.5, 6000);
  cam.setViewOffset(
    f.width,
    f.height,
    (f.right - f.left) / 2,
    (f.bottom - f.top) / 2,
    f.width,
    f.height,
  );
  cam.position.copy(view.position);
  cam.lookAt(view.target.x, view.target.y, view.target.z);
  cam.updateMatrixWorld();
  const p = sampleCourseTwinSimulation(sim, t)!.position;
  const v = new Vector3(p.x, p.y, p.z).project(cam);
  return { x: ((v.x + 1) * f.width) / 2, y: ((1 - v.y) * f.height) / 2, z: v.z };
}

describe("shot-following camera", () => {
  it("keeps the ball above the tray and below the navigation through flight, bounce and roll", () => {
    for (const bounds of [
      phone,
      { width: 320, height: 568, left: 26, right: 68, top: 162, bottom: 260 },
      { width: 844, height: 390, left: 26, right: 68, top: 70, bottom: 156 },
      { width: 1440, height: 900, left: 337, right: 68, top: 116, bottom: 112 },
    ]) {
      for (const shot of [
        strike(),
        strike(65, 13, 2400),
        strike(9, 20, 1800),
        strike(34, 34, 11000),
      ]) {
        for (let step = 0; step <= 100; step++) {
          const p = screen(shot, step / 100, bounds);
          expect(p.z).toBeLessThan(1);
          expect(p.x).toBeGreaterThan(bounds.left);
          expect(p.x).toBeLessThan(bounds.width - bounds.right);
          expect(p.y).toBeGreaterThan(bounds.top);
          expect(p.y).toBeLessThan(bounds.height - bounds.bottom);
        }
      }
    }
  });

  it("keeps the first skip in the landing replay and shows motion across a fixed screen", () => {
    const shot = strike();
    const start = shot.flightTimeS / shot.totalTimeS;
    const landing = screen(shot, start, phone),
      finish = screen(shot, 1, phone);
    expect(Math.hypot(landing.x - finish.x, landing.y - finish.y)).toBeGreaterThan(46);
    expect(landingReplayStart(shot)).toBeLessThan(start);
    expect(landingReplayStart(shot)).toBeGreaterThan(0);
    expect(courseTwinPlaybackMs(shot.totalTimeS)).toBeCloseTo(shot.totalTimeS * 1000);
    expect(screen(shot, start, phone)).toEqual(landing);
  });

  it("keeps airborne coordinates exact when the turf correction has faded out", () => {
    const shot = strike();
    const position = { x: 2, y: 24, z: 0 };
    const display = drapeCourseTwinSimulation(
      { ...shot, frames: [{ ...shot.frames[0], position }] },
      ground,
      (x, z) => ground(x, z) + 0.18,
    );
    expect(display.frames[0].position).toEqual(position);
  });

  it("corrects visible turf contact without moving the recorded lie or flattening the hop", () => {
    const shot = strike();
    const rendered = (x: number, z: number) => ground(x, z) + 0.18;
    const display = drapeCourseTwinSimulation(shot, ground, rendered);
    expect(display.finalPosition.y - shot.finalPosition.y).toBeCloseTo(0.18);
    expect(display.finalPosition.x).toBe(shot.finalPosition.x);
    expect(
      display.frames.every(
        (f) => f.position.y >= rendered(f.position.x, f.position.z) + BALL_RADIUS_M - 1e-6,
      ),
    ).toBe(true);
    const highest = (s: CourseTwinReplaySimulation) =>
      Math.max(...s.frames.map((f) => f.position.y));
    expect(highest(display)).toEqual(highest(shot));
    expect(
      display.frames.some(
        (f) => f.phase === "bounce" && f.position.y > rendered(f.position.x, f.position.z) + 0.15,
      ),
    ).toBe(true);
  });
});
