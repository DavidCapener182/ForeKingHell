import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  loadLocalCourseTwinManifest,
  localCourseTwinMetadataByCourseId,
} from "@/generated/course-twins/local-catalogue";
import { holeHasTerrainCoverage } from "./course-twin-coverage";
import { createCourseTwinPlayingSurface } from "./course-twin-surface";
import { withCourseTwinWater } from "./course-twin-water-data";

const AINTREE_ID = "4de11156-16fd-4a36-84e0-fadda53456b0";
const BOOTLE_ID = "9beb5429-67e4-4f4e-a187-adbe0df74b62";

describe("local Course Twin catalogue", () => {
  it("keeps the directory index lightweight and manifest-free", () => {
    const metadata = localCourseTwinMetadataByCourseId[AINTREE_ID];

    expect(metadata).toMatchObject({
      courseId: AINTREE_ID,
      name: "Aintree Golf Centre",
      grade: "B",
      mappedHoles: 9,
    });
    expect(Object.keys(metadata).sort()).toEqual([
      "courseId",
      "grade",
      "mappedHoles",
      "name",
      "previewImageUrl",
      "terrainResolutionM",
    ]);
    expect(metadata).not.toHaveProperty("holes");
    expect(metadata).not.toHaveProperty("features");
  });

  it("loads a complete manifest only through the course-specific loader", async () => {
    const manifest = await loadLocalCourseTwinManifest(AINTREE_ID);

    expect(manifest?.course.id).toBe(AINTREE_ID);
    expect(manifest?.holes).toHaveLength(9);
    expect(await loadLocalCourseTwinManifest("missing-course")).toBeNull();
  });

  it("allows the published tee on every playable hole, including polygon edges", async () => {
    for (const { courseId } of Object.values(localCourseTwinMetadataByCourseId)) {
      const manifest = await loadLocalCourseTwinManifest(courseId);
      if (!manifest?.supportedModes.includes("play")) continue;
      const course = await withCourseTwinWater(manifest);
      for (const hole of course.holes) {
        const surface = createCourseTwinPlayingSurface(course, hole.holeNumber);
        expect(surface(hole.tee[0], hole.tee[2]), `${course.course.name} ${hole.holeNumber}`).toBe(
          "tee",
        );
      }
    }
  });

  it("keeps the boundary and lake beside the tee on TPC Sawgrass 11", async () => {
    const course = await withCourseTwinWater(
      (await loadLocalCourseTwinManifest("25c03168-562f-4651-8a48-c0111babc752"))!,
    );
    const { tee, green } = course.holes.find((hole) => hole.holeNumber === 11)!;
    const surface = createCourseTwinPlayingSurface(course, 11);
    const dx = green[0] - tee[0],
      dz = green[2] - tee[2];
    const along = (yards: number) => {
      const ratio = (yards * 0.9144) / Math.hypot(dx, dz);
      return surface(tee[0] + dx * ratio, tee[2] + dz * ratio);
    };
    expect(along(0)).toBe("tee");
    expect(along(-0.5)).toBe("out_of_bounds");
    expect(along(0.5)).toBe("fairway");
    expect(along(200)).toBe("water");
  });

  it("keeps Bootle playable on the detailed terrain with all 18 tees, greens and ponds aligned", async () => {
    const manifest = await withCourseTwinWater((await loadLocalCourseTwinManifest(BOOTLE_ID))!);
    expect(manifest.supportedModes).toContain("play");
    expect(manifest.quality).toMatchObject({ grade: "B", verified: false });
    expect(manifest.terrain.kind).toBe("lidar_dtm");
    expect(manifest.terrain.resolutionM).toBeLessThanOrEqual(5);
    expect(localCourseTwinMetadataByCourseId[BOOTLE_ID]).toMatchObject({
      grade: manifest.quality.grade,
      terrainResolutionM: manifest.terrain.resolutionM,
      mappedHoles: 18,
    });
    for (const asset of [manifest.terrain.heightmap!, manifest.terrain.imagery!]) {
      const bytes = readFileSync(`public${asset.url}`);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(asset.sha256);
    }
    expect(manifest.holes).toHaveLength(18);
    expect(manifest.holes[0]).toMatchObject({ holeNumber: 1, par: 3, yards: 190 });
    expect(manifest.features.filter((f) => f.type === "water")).toHaveLength(3);
    for (const hole of manifest.holes) {
      expect(holeHasTerrainCoverage(hole, manifest.terrain.heightmap!.localBounds)).toBe(true);
      const lie = createCourseTwinPlayingSurface(manifest, hole.holeNumber);
      expect(lie(hole.tee[0], hole.tee[2])).toBe("tee");
      expect(lie(hole.green[0], hole.green[2])).toBe("green");
    }
  });
});
