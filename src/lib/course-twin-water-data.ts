import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import assets from "@/generated/course-twins/context-assets.json";
import type { CourseTwinFeature, CourseTwinManifest } from "./course-twin-contract";
import { mergeCourseTwinFeatures } from "./course-twin-visual-features";

type WaterMap = {
  courseId: string;
  terrainSha256: string;
  origin: Pick<CourseTwinManifest["origin"], "latitude" | "longitude">;
  features: CourseTwinFeature[];
};

// Keep only the public water polygons in memory. Scenery, roads and buildings
// are still loaded separately by the renderer.
const maps = new Map<string, Promise<WaterMap>>();
async function readMap(name: string): Promise<WaterMap> {
  const bytes = await readFile(
    join(process.cwd(), "public/course-twins/common/context-v1", name),
    "utf8",
  );
  const { courseId, terrainSha256, origin, features } = JSON.parse(bytes) as WaterMap;
  return { courseId, terrainSha256, origin, features: features.filter((f) => f.type === "water") };
}

export async function withCourseTwinWater(manifest: CourseTwinManifest) {
  const url = (assets as Record<string, string>)[manifest.course.id];
  if (!url || !manifest.terrain.heightmap) return manifest;
  // The filename is from the checked-in registry, never from the request.
  const name = basename(url);
  let data = maps.get(name);
  if (!data) {
    data = readMap(name).catch((error) => {
      maps.delete(name);
      throw error;
    });
    maps.set(name, data);
  }
  const water = await data;
  if (
    water.courseId !== manifest.course.id ||
    water.origin.latitude !== manifest.origin.latitude ||
    water.origin.longitude !== manifest.origin.longitude ||
    water.terrainSha256 !== manifest.terrain.heightmap.sha256 ||
    water.features.length === 0
  )
    return manifest;
  return { ...manifest, features: mergeCourseTwinFeatures(manifest.features, water.features) };
}
