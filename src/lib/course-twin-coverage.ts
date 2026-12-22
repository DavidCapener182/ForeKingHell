import type { CourseTwinHole, CourseTwinManifest } from "./course-twin-contract";

type Bounds = CourseTwinManifest["bounds"];

// Some exports include playable holes beyond the rectangular aerial/height tile.
// The package bounds and flight/putting samples are immutable. Reserve space for
// a camera behind either end of the hole on the decorative mesh only.
export function courseTwinDisplayBounds(bounds: Bounds, holes: CourseTwinHole[]) {
  const result = { ...bounds };
  const margin = 430;
  for (const hole of holes) {
    for (const [x, , z] of [hole.tee, ...hole.centerline, hole.green]) {
      result.minX = Math.min(result.minX, x - margin);
      result.maxX = Math.max(result.maxX, x + margin);
      result.minZ = Math.min(result.minZ, z - margin);
      result.maxZ = Math.max(result.maxZ, z + margin);
    }
  }
  return result;
}

export function holeHasTerrainCoverage(hole: CourseTwinHole, bounds?: Bounds) {
  if (!bounds) return false;
  return [hole.tee, ...hole.centerline, hole.green].every(
    ([x, , z]) => x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ,
  );
}

// UVs originate at the bottom left, while Z increases down the source image.
export function courseTwinPhotoTransform(
  tile: Bounds,
  display: Bounds,
): [number, number, number, number] {
  const width = tile.maxX - tile.minX;
  const depth = tile.maxZ - tile.minZ;
  return [
    (display.maxX - display.minX) / width,
    (display.maxZ - display.minZ) / depth,
    (display.minX - tile.minX) / width,
    (tile.maxZ - display.maxZ) / depth,
  ];
}
