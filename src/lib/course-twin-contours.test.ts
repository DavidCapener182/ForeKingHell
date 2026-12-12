import { expect, it } from "vitest";
import { roundedContour, visualContour } from "./course-twin-contours";
import type { CourseTwinFeature, CourseTwinPoint } from "./course-twin-contract";

const ring: CourseTwinPoint[] = [
  [0, 0, 0],
  [12, 0, 0],
  [12, 0, 12],
  [0, 0, 12],
  [0, 0, 0],
];
it("rounds closed corners inside their control edges and leaves the source intact", () => {
  const feature: CourseTwinFeature = {
    id: "sand",
    type: "bunker",
    source: "survey",
    holeNumber: 1,
    rings: [ring],
  };
  const before = structuredClone(feature);
  const rounded = visualContour(feature).rings[0];
  expect(rounded.length).toBeGreaterThan(ring.length);
  expect(rounded.every(([x, , z]) => x >= 0 && z >= 0 && x <= 12 && z <= 12)).toBe(true);
  expect(rounded.some(([x, , z]) => x === 0 && z === 0)).toBe(false);
  expect(feature).toEqual(before);
  expect(visualContour({ ...feature, type: "tee" }).rings[0]).toBe(ring);
  expect(visualContour({ ...feature, source: "estimated_centerline" }).rings[0]).toBe(ring);
});
it("keeps path junctions fixed and tolerates adjacent duplicate samples", () => {
  const road = [ring[0], ring[1], ring[1], ring[2]];
  const curve = roundedContour(road, 5, false);
  expect(curve[0]).toEqual(road[0]);
  expect(curve.at(-1)).toEqual(road.at(-1));
  expect(curve.flat().every(Number.isFinite)).toBe(true);
  expect(curve.length).toBeGreaterThan(road.length);
});
