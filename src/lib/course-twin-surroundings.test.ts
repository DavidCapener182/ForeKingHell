import { expect, it } from "vitest";
import { woodlandPixel, surroundingCanopy } from "./course-twin-surroundings";
import type { CourseTwinHole } from "./course-twin-contract";
const hole: CourseTwinHole = {
  holeNumber: 1,
  par: 4,
  tee: [0, 0, 0],
  green: [0, 0, 300],
  centerline: [],
  yards: 329,
  strokeIndex: null,
};
function raster(mottled: boolean) {
  const data = new Uint8ClampedArray(128 * 128 * 4);
  for (let i = 0; i < data.length; i += 4) data.set([40, mottled && i % 8 ? 92 : 53, 29, 255], i);
  return { data, width: 128, height: 128 } as ImageData;
}
it("requires canopy contrast, avoids the frame edge and rejects uniform green", () => {
  expect(woodlandPixel(raster(false), 10, 10)).toBe(false);
  expect(woodlandPixel(raster(true), 10, 10)).toBe(true);
  expect(woodlandPixel(raster(true), 0, 10)).toBe(false);
});
it("respects mapped exclusions and leaves the playing line clear", () => {
  const render = () =>
    surroundingCanopy(
      raster(true),
      { minX: -400, maxX: 400, minZ: -400, maxZ: 700 },
      hole,
      (x) => x > 0,
      () => 3,
    );
  const trees = render();
  expect(trees.length).toBeGreaterThan(0);
  expect(trees.length).toBeLessThanOrEqual(850);
  expect(trees.every((t) => t.x > 4 && (t.z <= -35 || t.z >= 336 || t.x >= 42))).toBe(true);
  expect(render()).toEqual(trees);
});
