import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { CourseTwinFeature } from "@/lib/course-twin-contract";
import { visualContour } from "@/lib/course-twin-contours";
import { islandShore, appendTimberFace } from "./course-twin-bulkhead";

it("follows the water around the 17th green and leaves the walkway and far shore clear", () => {
  const context = JSON.parse(
    readFileSync(
      "public/course-twins/common/context-v1/tpc-sawgrass-players-stadium-course-v1.json",
      "utf8",
    ),
  );
  const lake = visualContour(
    context.features.find((f: CourseTwinFeature) => f.id === "context-osm-relation-17360491-0"),
  );
  const ground = () => -0.92;
  const shore = islandShore(lake, ground);
  expect(shore).toBeTruthy();
  expect(shore!.level).toBeLessThan(ground());
  expect(shore!.aroundGreen(166, 339)).toBe(true);
  expect(shore!.aroundGreen(141, 318)).toBe(false);
  expect(shore!.aroundGreen(213, 339)).toBe(false);
  expect(shore!.aroundGreen(229, 432)).toBe(false);
  expect(islandShore({ ...lake, id: "unrelated-lake" }, ground)).toBeNull();
  expect(
    islandShore(
      {
        ...lake,
        rings: [
          [
            [0, 0, 1],
            [0, 0, 2],
            [0, 0, 3],
          ],
        ],
      },
      ground,
    ),
  ).toBeNull();
});

it("batches wet feet, seams and the horizontal rail only along connected timber edges", () => {
  const point = (x: number) => ({ x, y: 0.9, z: 0, nx: 0, nz: 1 });
  const positions: number[] = [],
    colours: number[] = [];
  appendTimberFace([point(0), point(1.5), null, point(10), null], 0, positions, colours);
  expect(positions.length % 9).toBe(0);
  expect(positions.length).toBe(colours.length);
  expect(positions.every(Number.isFinite)).toBe(true);
  expect(Math.max(...positions.filter((_, i) => i % 3 === 0))).toBe(1.5);
  expect(Math.min(...positions.filter((_, i) => i % 3 === 1))).toBeLessThan(0);
  expect(Math.max(...positions.filter((_, i) => i % 3 === 1))).toBeGreaterThan(0.88);
});
