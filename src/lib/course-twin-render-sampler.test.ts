import { describe, it, expect } from "vitest";
import type { CourseTwinTerrainAsset } from "./course-twin-contract";
import { createCourseTwinRenderSampler, clipCourseTwinCut } from "./course-twin-render-sampler";
import { courseTwinTerrainRenderGrid } from "./course-twin-terrain-lod";
const asset = {
  width: 2,
  height: 2,
  localBounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1 },
} as CourseTwinTerrainAsset;
describe("decorative terrain draping", () => {
  it.each([true, false])(
    "keeps every cut flush across a saddle, a ridge and the outer margin (high=%s)",
    (high) => {
      const terrain = {
        ...asset,
        width: 4,
        height: 3,
        localBounds: { minX: -1, maxX: 2, minZ: -1, maxZ: 1 },
      };
      const profile = Float32Array.from([1, 2, 1, 4, -1, 1.8, 3, 1.5, 1, 1, 4, 1]);
      const h = createCourseTwinRenderSampler(terrain, profile, high);
      const cut = clipCourseTwinCut(
        terrain,
        high,
        [-1.25, 0, -0.8, -1.25, 0, 1.5, 2.1, 0, 1.5, 2.1, 0, -0.8],
        [0, 1, 2, 0, 2, 3],
      );
      let area = 0;
      for (let i = 0; i < cut.length; i += 9) {
        const [x, , z, a, , b, c, , d] = cut.slice(i, i + 9);
        const twice = (b - z) * (c - x) - (a - x) * (d - z);
        expect(twice).toBeGreaterThanOrEqual(-0.000001);
        area += twice * 0.5;
        expect((h(x, z) + h(a, b) + h(c, d)) / 3).toBeCloseTo(
          h((x + a + c) / 3, (z + b + d) / 3),
          5,
        );
      }
      expect(area).toBeCloseTo(3.35 * 2.3, 5);
    },
  );
  it.each([true, false])(
    "follows the rendered diagonal rather than a bilinear saddle (high=%s)",
    (high) => {
      const samples = new Float32Array([0, 0, 0, 10]);
      const sample = createCourseTwinRenderSampler(asset, samples, high);
      expect(sample(0.5, 0.5)).toBe(0);
      expect(sample(0.75, 0.75)).toBe(5);
      expect(sample(1, 1)).toBe(10);
      expect(sample(-2, -2)).toBe(0);
      expect([...samples]).toEqual([0, 0, 0, 10]);
    },
  );
  it("matches reduced terrain triangle interpolation", () => {
    const large = { ...asset, width: 257, height: 257 };
    const samples = Float32Array.from({ length: 257 * 257 }, (_, i) => Math.sin(i * 0.07) * 3);
    const grid = courseTwinTerrainRenderGrid(large, samples);
    const sample = createCourseTwinRenderSampler(large, samples, false);
    for (let i = 0; i < grid.indices.length; i += 234) {
      const ids = [grid.indices[i], grid.indices[i + 1], grid.indices[i + 2]];
      const avg = (axis: number) =>
        ids.reduce((sum, id) => sum + grid.positions[id * 3 + axis], 0) / 3;
      expect(sample(avg(0), avg(2))).toBeCloseTo(avg(1), 3);
    }
  });
});
