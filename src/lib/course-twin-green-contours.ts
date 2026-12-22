import type { CourseTwinManifest, CourseTwinTerrainAsset } from "./course-twin-contract";
import { courseTwinFeatureContains, courseTwinRingArea } from "./course-twin-surface";
import { createCourseTwinTerrainSampler } from "./course-twin-terrain";

type GreenSource = Pick<
  CourseTwinManifest,
  "features" | "holes" | "puttingSurfaces" | "quality" | "terrain"
>;

/**
 * A multi-metre elevation pixel often straddles a bank and its green. In
 * those packages the hillside can continue right through the cup. Estimate
 * the local grade from a larger patch, retaining the direction and some
 * curvature. Both rendering and play use the same copy. Do not resample
 * surveyed greens, verified packages, or overwrite the source heightmap.
 */
export function courseTwinGreenContours(manifest: GreenSource, samples: Float32Array) {
  const asset = manifest.terrain.heightmap;
  if (!asset || manifest.quality.verified || (manifest.terrain.resolutionM ?? 0) < 2)
    return samples;
  const bounds = asset.localBounds;
  const sx = (bounds.maxX - bounds.minX) / (asset.width - 1);
  const sz = (bounds.maxZ - bounds.minZ) / (asset.height - 1);
  if (Math.max(sx, sz) > 12) return samples;
  const greens = manifest.features.filter((f) => f.type === "green" && f.rings[0]?.length);
  const ground = createCourseTwinTerrainSampler(asset, samples);
  const smooth = (x: number, z: number) =>
    (4 * ground(x, z) +
      ground(x + sx, z) +
      ground(x - sx, z) +
      ground(x, z + sz) +
      ground(x, z - sz)) /
    8;
  let result: Float32Array | undefined;
  for (const hole of manifest.holes) {
    if (manifest.puttingSurfaces?.some((s) => s.holeNumber === hole.holeNumber)) continue;
    const [px, , pz] = hole.green;
    if (px < bounds.minX || px > bounds.maxX || pz < bounds.minZ || pz > bounds.maxZ) continue;
    const green = greens.find((f) => courseTwinFeatureContains(f, px, pz));
    if (!green) continue;
    const radius = Math.min(
      23,
      Math.max(8, Math.sqrt(courseTwinRingArea(green.rings[0]) / Math.PI)),
    );
    let steep = false;
    forEachVertex(asset, px, pz, sx, sz, radius, (index, x, z) => {
      const h = samples[index];
      const gradeX =
        Math.max(Math.abs(h - ground(x - sx, z)), Math.abs(h - ground(x + sx, z))) / sx;
      const gradeZ =
        Math.max(Math.abs(h - ground(x, z - sz)), Math.abs(h - ground(x, z + sz))) / sz;
      if (Math.hypot(gradeX, gradeZ) > 0.04) steep = true;
    });
    if (!steep) continue;
    const r = Math.min(radius, Math.max(7, sx * 1.7));
    const height = ground(px, pz),
      centre = smooth(px, pz);
    const dx = (smooth(px + r, pz) - smooth(px - r, pz)) / (2 * r);
    const dz = (smooth(px, pz + r) - smooth(px, pz - r)) / (2 * r);
    const slope = Math.hypot(dx, dz);
    const limit = 0.028;
    const scale = slope > limit ? limit / slope : 1;
    const width = Math.max(sx, sz);
    const inner = radius + width * 0.68;
    const apron = Math.max(width * 2.6, radius * 0.7);
    const outer = inner + apron;
    forEachVertex(asset, px, pz, sx, sz, outer, (index, x, z, d) => {
      if (
        manifest.puttingSurfaces?.some(
          ({ localBounds: b }) =>
            x >= b.minX - sx && x <= b.maxX + sx && z >= b.minZ - sz && z <= b.maxZ + sz,
        )
      )
        return;
      const plane = dx * (x - px) + dz * (z - pz);
      const curvature = smooth(x, z) - centre - plane;
      const grade = height + plane * scale + 0.052 * Math.tanh(curvature / 0.23);
      const u = Math.min(1, Math.max(0, (outer - d) / apron));
      const delta = (grade - samples[index]) * u * u * (3 - 2 * u);
      if (Math.abs(delta) < 0.0001) return;
      result ??= samples.slice();
      result[index] = samples[index] + delta;
    });
  }
  return result ?? samples;
}

function forEachVertex(
  asset: CourseTwinTerrainAsset,
  cx: number,
  cz: number,
  sx: number,
  sz: number,
  radius: number,
  apply: (index: number, x: number, z: number, distance: number) => void,
) {
  const { minX, minZ } = asset.localBounds;
  const left = Math.max(0, Math.ceil((cx - radius - minX) / sx));
  const top = Math.max(0, Math.ceil((cz - radius - minZ) / sz));
  const right = Math.min(asset.width - 1, Math.floor((cx + radius - minX) / sx));
  const bottom = Math.min(asset.height - 1, Math.floor((cz + radius - minZ) / sz));
  for (let j = top; j <= bottom; j++)
    for (let i = left; i <= right; i++) {
      const x = minX + i * sx,
        z = minZ + j * sz;
      const distance = Math.hypot(x - cx, z - cz);
      if (distance < radius) apply(j * asset.width + i, x, z, distance);
    }
}
