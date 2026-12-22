import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import type { CourseTwinPoint } from "./course-twin-contract";
import {
  frameCourseTwinGolfer,
  frameCourseTwinPutt,
  frameCourseTwinHole,
  type CourseTwinFrame,
} from "./course-twin-camera";

const frames = [
  { width: 320, height: 568, top: 190, bottom: 260, left: 26, right: 68 },
  { width: 390, height: 844, top: 244, bottom: 267, left: 26, right: 68 },
  { width: 844, height: 390, top: 88, bottom: 146, left: 26, right: 68 },
  { width: 1184, height: 836, top: 200, bottom: 112, left: 337, right: 68 },
];
function assertFramed(
  frame: CourseTwinFrame,
  shot: ReturnType<typeof frameCourseTwinHole>,
  points: CourseTwinPoint[],
) {
  const { width, height, top, bottom, left, right } = frame;
  const camera = new PerspectiveCamera(shot.fov, width / height, 0.5, 6000);
  camera.setViewOffset(width, height, (right - left) / 2, (bottom - top) / 2, width, height);
  camera.position.set(...shot.position);
  camera.lookAt(...shot.target);
  camera.updateMatrixWorld();
  for (const point of points) {
    const ndc = new Vector3(...point).project(camera);
    const x = ((ndc.x + 1) * width) / 2,
      y = ((1 - ndc.y) * height) / 2;
    expect(x).toBeGreaterThanOrEqual(left - 0.1);
    expect(x).toBeLessThanOrEqual(width - right + 0.1);
    expect(y).toBeGreaterThanOrEqual(top - 0.1);
    expect(y).toBeLessThanOrEqual(height - bottom + 0.1);
    expect(Math.abs(ndc.z)).toBeLessThan(1);
  }
}
describe.each(frames)("Course Twin framing at $width × $height", (frame) => {
  it.each(["broadcast", "aerial"] as const)(
    "keeps the entire elevated dogleg visible in %s",
    (view) => {
      for (const points of [
        [
          [0, 22, 20],
          [-49, 18, -70],
          [45, 35, -264],
          [164, 60, -370],
        ],
        [
          [10, 35, 120],
          [115, 4, 102],
        ],
        [
          [-414, 3, 118],
          [-332, 2, 118],
          [9, 1, 98],
          [80, 2, 94],
        ],
        [
          [1, 1, 1],
          [1, 1, 1],
        ],
      ] as CourseTwinPoint[][]) {
        const shot = frameCourseTwinHole(points[0], points.at(-1)!, points, frame, view);
        assertFramed(frame, shot, points);
      }
    },
  );
  it("raises the view over a ridge immediately behind the tee", () => {
    const tee: CourseTwinPoint = [0, 0, 0],
      green: CourseTwinPoint = [160, 0, 0];
    const ground = (x: number) => Math.min(17, Math.max(0, -x * 0.78));
    const shot = frameCourseTwinHole(tee, green, [], frame, "broadcast", ground);
    expect(shot.position[1]).toBeGreaterThan(ground(shot.position[0]));
    for (let i = 0; i < 100; i++) {
      const ratio = 1 - i / 100;
      expect(shot.position[1] * ratio).toBeGreaterThan(ground(shot.position[0] * ratio) - 0.01);
    }
    assertFramed(frame, shot, [tee, green]);
  });

  it("holds the putt and cup between the controls on tap-ins and sloping lag putts", () => {
    for (const frame of frames)
      for (const length of [0.08, 0.45, 1.2, 5, 17, 42])
        for (const grade of [-0.03, 0, 0.03]) {
          const ground = (x: number) => x * grade;
          const cup: CourseTwinPoint = [length, ground(length), 0];
          const pose = frameCourseTwinPutt([0, 0, 0], cup, frame, ground);
          assertFramed(frame, pose, [[0, 0.02135, 0], cup]);
          expect(pose.position[1]).toBeGreaterThan(ground(pose.position[0]));
        }
  });
  it("keeps the ball clear of the action tray as the terrain slopes", () => {
    for (const slope of [-0.09, 0, 0.09]) {
      const ground = (x: number) => x * slope;
      const tee: CourseTwinPoint = [0, 0, 0],
        pin: CourseTwinPoint = [185, ground(185), 0];
      for (const lens of [
        { fov: 51, behindDistance: 6.8, lateralDistance: 0, eyeHeight: 1.72 },
        { fov: 56, behindDistance: 4.5, lateralDistance: 0.85, eyeHeight: 1.72 },
      ]) {
        const shot = frameCourseTwinGolfer(tee, pin, frame, lens, ground);
        expect(shot.position[1]).toBeGreaterThan(ground(shot.position[0]));
        assertFramed(frame, shot, [[0, 0.14, 0], pin]);
      }
    }
  });
});
