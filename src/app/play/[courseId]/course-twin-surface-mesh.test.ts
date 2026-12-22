import { describe, expect, it } from "vitest";
import type { CourseTwinFeature, CourseTwinTerrainAsset } from "@/lib/course-twin-contract";
import { createCourseTwinRenderSampler, CUT_CLEARANCE_M } from "@/lib/course-twin-render-sampler";
import { buildCourseSurface } from "./course-twin-surface-mesh";

const asset = {
  width: 4,
  height: 3,
  localBounds: { minX: -15, maxX: 15, minZ: -10, maxZ: 10 },
} as CourseTwinTerrainAsset;
const heights = Float32Array.from([1, 2, 1, 4, -1, 1.8, 3, 1.5, 1, 1, 4, 1]);
const green: CourseTwinFeature = {
  type: "green",
  id: "cut",
  holeNumber: 1,
  source: "test",
  rings: [
    [
      [-14, 0, -8],
      [14, 0, -8],
      [14, 0, 8],
      [-14, 0, 8],
    ],
    [
      [-2, 0, 1],
      [2, 0, 1],
      [2, 0, -1],
      [-2, 0, -1],
    ],
  ],
};

describe("3D grass and bunker surfaces", () => {
  it.each([true, false])(
    "keeps the putting surface flush with the underlying terrain without filling its cutout (high=%s)",
    (high) => {
      const ground = createCourseTwinRenderSampler(asset, heights, high);
      const mesh = buildCourseSurface(green, asset, high, ground, 4);
      const positions = mesh.getAttribute("position"),
        triangles = mesh.index!.array;
      let area = 0,
        maxGap = 0;
      for (let i = 0; i < triangles.length; i += 3) {
        const a = triangles[i],
          b = triangles[i + 1],
          c = triangles[i + 2];
        const x = positions.getX(a),
          z = positions.getZ(a),
          x1 = positions.getX(b),
          z1 = positions.getZ(b),
          x2 = positions.getX(c),
          z2 = positions.getZ(c);
        area += ((z1 - z) * (x2 - x) - (x1 - x) * (z2 - z)) * 0.5;
        const h = (positions.getY(a) + positions.getY(b) + positions.getY(c)) / 3;
        maxGap = Math.max(
          maxGap,
          Math.abs(h - CUT_CLEARANCE_M - ground((x + x1 + x2) / 3, (z + z1 + z2) / 3)),
        );
      }
      expect(area).toBeCloseTo(28 * 16 - 4 * 2, 3);
      expect(maxGap).toBeLessThan(0.0001);
      expect(triangles.length / 3).toBeLessThan(3000);
      mesh.dispose();
    },
  );
  it("relieves the sand along the rim without lifting the whole bunker", () => {
    const geometry = buildCourseSurface({ ...green, type: "bunker" }, asset, false, () => 0, 2);
    const positions = geometry.getAttribute("position"),
      edges = geometry.getAttribute("cutEdge");
    let highest = 0,
      inner = 0;
    for (let i = 0; i < positions.count; i++) {
      const lift = positions.getY(i) - CUT_CLEARANCE_M;
      highest = Math.max(highest, lift);
      if (edges.getX(i) > 1.6) inner = Math.max(inner, lift);
    }
    expect(highest).toBeGreaterThan(0.025);
    expect(highest).toBeLessThan(0.055);
    expect(inner).toBeLessThan(0.001);
    geometry.dispose();
  });
});
