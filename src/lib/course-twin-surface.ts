import { visualContour } from "./course-twin-contours";
import type {
  CourseTwinFeature,
  CourseTwinManifest,
  CourseTwinPoint,
} from "@/lib/course-twin-contract";

export type CourseTwinSurface =
  "tee" | "fairway" | "green" | "rough" | "bunker" | "water" | "trees" | "out_of_bounds";

type CourseTwinPlayableFeatureType = Exclude<CourseTwinFeature["type"], "course_boundary">;

const SURFACE_PRIORITY: CourseTwinPlayableFeatureType[] = [
  "water",
  "bunker",
  "green",
  "tee",
  "fairway",
  "trees",
  "rough",
];

/** Play uses the same rounded lake edges and island cutouts as the water mesh. */
export function createCourseTwinPlayingSurface(
  manifest: Pick<CourseTwinManifest, "features" | "holes">,
  holeNumber: number,
) {
  const features = manifest.features.map((feature) =>
    feature.type === "water" ? visualContour(feature) : feature,
  );
  const classify = createCourseTwinSurfaceClassifier({ features }, holeNumber);
  const tee = manifest.holes.find((hole) => hole.holeNumber === holeNumber)?.tee;
  // A generated boundary can start exactly on its tee. The polygon's edge
  // rule must not reject that address, including after stroke and distance.
  // Leave every other point to the mapped hazards and boundaries.
  return (x: number, z: number): CourseTwinSurface =>
    tee && x === tee[0] && z === tee[2] ? "tee" : classify(x, z);
}

export function createCourseTwinSurfaceClassifier(
  manifest: Pick<CourseTwinManifest, "features">,
  holeNumber?: number | null,
) {
  // Thousands of queries per shot, mostly in the same few metres. Reject
  // distant rings by their bounds before testing polygon edges.
  const index = (feature: CourseTwinFeature) => {
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const [x, , z] of feature.rings[0] ?? []) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    return (x: number, z: number) =>
      x >= minX && x <= maxX && z >= minZ && z <= maxZ && courseTwinFeatureContains(feature, x, z);
  };
  const groups = SURFACE_PRIORITY.map((type) => ({
    type,
    contains: manifest.features.filter((feature) => feature.type === type).map(index),
  })).filter((group) => group.contains.length > 0);
  const boundaries = manifest.features
    .filter(
      (feature) =>
        feature.type === "course_boundary" &&
        (holeNumber == null || feature.holeNumber == null || feature.holeNumber === holeNumber),
    )
    .map(index);
  return (x: number, z: number): CourseTwinSurface => {
    for (const { type, contains } of groups) {
      for (const test of contains) if (test(x, z)) return type;
    }
    if (boundaries.length > 0 && !boundaries.some((test) => test(x, z))) {
      return "out_of_bounds";
    }
    return "rough";
  };
}

export function courseTwinFeatureContains(feature: CourseTwinFeature, x: number, z: number) {
  if (feature.rings.length === 0 || !pointInCourseTwinRing(feature.rings[0], x, z)) return false;
  for (let i = 1; i < feature.rings.length; i++) {
    if (pointInCourseTwinRing(feature.rings[i], x, z)) return false;
  }
  return true;
}

export function pointInCourseTwinRing(ring: CourseTwinPoint[], x: number, z: number) {
  let inside = false;
  for (let current = 0, previous = ring.length - 1; current < ring.length; previous = current++) {
    const currentX = ring[current][0];
    const currentZ = ring[current][2];
    const previousX = ring[previous][0];
    const previousZ = ring[previous][2];
    const intersects =
      currentZ > z !== previousZ > z &&
      x <
        ((previousX - currentX) * (z - currentZ)) / (previousZ - currentZ || Number.EPSILON) +
          currentX;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function courseTwinRingArea(ring: CourseTwinPoint[]) {
  let area = 0;
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index];
    const next = ring[(index + 1) % ring.length];
    area += current[0] * next[2] - next[0] * current[2];
  }
  return Math.abs(area) / 2;
}
