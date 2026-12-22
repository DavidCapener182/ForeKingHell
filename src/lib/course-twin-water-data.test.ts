import { describe, expect, it } from "vitest";
import { loadLocalCourseTwinManifest } from "@/generated/course-twins/local-catalogue";
import { createCourseTwinPlayingSurface } from "./course-twin-surface";
import { withCourseTwinWater } from "./course-twin-water-data";

const sawgrass = "25c03168-562f-4651-8a48-c0111babc752";
describe("Course Twin mapped water", () => {
  it("plays the lake and dry island on Sawgrass 17 at the rendered shoreline", async () => {
    const manifest = (await loadLocalCourseTwinManifest(sawgrass))!;
    const course = await withCourseTwinWater(manifest);
    const { tee, green } = course.holes.find((hole) => hole.holeNumber === 17)!;
    const surface = createCourseTwinPlayingSurface(course, 17);
    const dx = green[0] - tee[0],
      dz = green[2] - tee[2];
    const atYard = (yd: number) => {
      const d = (yd * 0.9144) / Math.hypot(dx, dz);
      return surface(tee[0] + dx * d, tee[2] + dz * d);
    };
    expect(surface(tee[0], tee[2])).not.toBe("water");
    expect(atYard(95)).toBe("water");
    expect(surface(green[0], green[2])).toBe("green");
    expect(atYard(160)).toBe("water");
    expect((await withCourseTwinWater(course)).features).toEqual(course.features);
  });

  it("leaves a different terrain version alone", async () => {
    const manifest = (await loadLocalCourseTwinManifest(sawgrass))!;
    const changed = {
      ...manifest,
      terrain: {
        ...manifest.terrain,
        heightmap: { ...manifest.terrain.heightmap!, sha256: "0".repeat(64) },
      },
    };
    expect(await withCourseTwinWater(changed)).toBe(changed);
  });
});
