import type {
  CourseTwinFeature,
  CourseTwinHole,
  CourseTwinManifest,
  CourseTwinPoint,
} from "./course-twin-contract";
import type { CourseTwinTerrainSampler } from "./course-twin-terrain";
import {
  courseTwinFeatureContains,
  courseTwinRingArea,
  createCourseTwinSurfaceClassifier,
} from "./course-twin-surface";
import { sceneryClearOfPlay, type SceneryInstance } from "./course-twin-scenery";

// An optional low-resolution mask is used only to group distant scenery.
// The sampled image does not define obstacles, yardages, or playable surfaces.
export type CourseTwinFoliageMask = { size: number; pixels: Uint8ClampedArray };

export function woodlandAt(mask: CourseTwinFoliageMask, u: number, v: number) {
  const { size, pixels } = mask;
  const x = Math.floor(u * size),
    z = Math.floor(v * size);
  if (x < 1 || z < 1 || x >= size - 1 || z >= size - 1) return false;
  const centre = z * size + x;
  let foliage = 0;
  let low = 255,
    high = 0;
  for (const offset of [0, -size, size, -1, 1]) {
    const p = (centre + offset) * 4;
    const r = pixels[p],
      g = pixels[p + 1],
      b = pixels[p + 2];
    if (g > 21 && g < 81 && g > r + 11 && g > b + 9) foliage++;
    low = Math.min(low, g);
    high = Math.max(high, g);
  }
  return foliage >= 4 && high - low >= 8;
}

/** Keep a clear line of sight between an elevated camera and the tee.
 * Only decorative instances in front of the lens are hidden. */
export function visibleCourseTwinTrees(
  trees: SceneryInstance[],
  camera: CourseTwinPoint | undefined,
  tee: CourseTwinPoint,
) {
  if (!camera) return trees;
  const dx = tee[0] - camera[0],
    dz = tee[2] - camera[2];
  const d2 = dx * dx + dz * dz;
  if (d2 < 1) return trees;
  return trees.filter((tree) => {
    const t = ((tree.x - camera[0]) * dx + (tree.z - camera[2]) * dz) / d2;
    if (t < -0.1 || t > 1.08) return true;
    const height = camera[1] + (tee[1] - camera[1]) * t;
    if (tree.y + tree.height < height - 2.5) return true;
    const across = Math.abs((tree.x - camera[0]) * dz - (tree.z - camera[2]) * dx) / Math.sqrt(d2);
    return across > tree.height * tree.widthScale * 0.57 + 5;
  });
}

/** Spend the finite mobile instance budget around the current hole, not on
 * whichever woodland happened to be exported first. The full course and its
 * lie classifier are unchanged. Decorations use the rendered triangle height.
 */
export function courseTwinHoleVegetation(
  features: CourseTwinFeature[],
  holes: CourseTwinHole[],
  hole: CourseTwinHole,
  bounds: CourseTwinManifest["bounds"],
  ground: CourseTwinTerrainSampler,
  high: boolean,
  foliage?: CourseTwinFoliageMask | null,
  imageBounds = bounds,
) {
  const route = [hole.tee, ...hole.centerline, hole.green];
  const xs = route.map((point) => point[0]);
  const zs = route.map((point) => point[2]);
  const radius = high ? 285 : 210;
  const nearby = {
    minX: Math.max(bounds.minX, Math.min(...xs) - radius),
    maxX: Math.min(bounds.maxX, Math.max(...xs) + radius),
    minZ: Math.max(bounds.minZ, Math.min(...zs) - radius),
    maxZ: Math.min(bounds.maxZ, Math.max(...zs) + radius),
  };
  const distance = (x: number, z: number) => {
    let best = Infinity;
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1],
        b = route[i];
      const dx = b[0] - a[0],
        dz = b[2] - a[2];
      const t = Math.max(
        0,
        Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)),
      );
      best = Math.min(best, (x - a[0] - t * dx) ** 2 + (z - a[2] - t * dz) ** 2);
    }
    return best;
  };
  const local = features
    .flatMap((feature) => {
      if (feature.type === "course_boundary") return [];
      const ring = feature.rings[0];
      if (!ring?.length) return [];
      const x = ring.map((p) => p[0]),
        z = ring.map((p) => p[2]);
      const x1 = Math.min(...x),
        x2 = Math.max(...x),
        z1 = Math.min(...z),
        z2 = Math.max(...z);
      if (
        x2 < nearby.minX - 5 ||
        x1 > nearby.maxX + 5 ||
        z2 < nearby.minZ - 5 ||
        z1 > nearby.maxZ + 5
      )
        return [];
      return [{ feature, distance: distance((x1 + x2) / 2, (z1 + z2) / 2) }];
    })
    .sort((a, b) => a.distance - b.distance)
    .map(({ feature }) => feature);
  const clear = (p: SceneryInstance) =>
    p.x >= nearby.minX &&
    p.x <= nearby.maxX &&
    p.z >= nearby.minZ &&
    p.z <= nearby.maxZ &&
    sceneryClearOfPlay(p, local);
  const closest = (points: SceneryInstance[], count: number) =>
    points
      .map((p) => ({ p, distance: distance(p.x, p.z) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, count)
      .map(({ p }) => p);
  const seeds = buildTreeInstances(local, holes, nearby, ground).filter(clear);
  const clusters: SceneryInstance[] = [];
  for (const tree of seeds) {
    const random = seededRandom(hashString(`grove:${tree.x}:${tree.z}`));
    // Group foliage at existing stands and screens. Never promote it to a hazard.
    const neighbours = Math.floor(random() * 4);
    for (let i = 0; i < neighbours; i++) {
      const angle = random() * Math.PI * 2;
      const gap = 5 + random() * 10;
      const x = tree.x + gap * Math.cos(angle);
      const z = tree.z + gap * Math.sin(angle);
      const sapling = {
        x,
        z,
        y: ground(x, z),
        height: tree.height * (0.55 + random() * 0.42),
        rotation: angle,
        widthScale: 0.82 + random() * 0.43,
        variant: Math.floor(random() * 3),
        tint: random() * 2 - 1,
      };
      if (clear(sapling)) clusters.push(sapling);
    }
  }
  const wood: SceneryInstance[] = [];
  if (foliage) {
    const spacing = high ? 9 : 11;
    for (let row = Math.ceil(nearby.minZ / spacing); row * spacing < nearby.maxZ; row++) {
      for (
        let column = Math.ceil(nearby.minX / spacing);
        column * spacing < nearby.maxX;
        column++
      ) {
        const random = seededRandom(hashString(`wood:${row}:${column}`));
        const x = (column + random() * 0.9) * spacing;
        const z = (row + random() * 0.9) * spacing;
        if (
          distance(x, z) < 30 ** 2 ||
          !woodlandAt(
            foliage,
            (x - imageBounds.minX) / (imageBounds.maxX - imageBounds.minX),
            (z - imageBounds.minZ) / (imageBounds.maxZ - imageBounds.minZ),
          )
        )
          continue;
        const tree = {
          x,
          z,
          y: ground(x, z),
          height: 10 + random() * 9,
          widthScale: 0.85 + random() * 0.54,
          rotation: random() * Math.PI * 2,
          tint: random() * 2 - 1,
          variant: Math.floor(random() * 3),
        };
        if (clear(tree)) wood.push(tree);
      }
    }
  }
  const trees = closest([...seeds, ...clusters, ...wood], high ? 650 : 280);
  const bushes = closest(
    buildBushInstances(local, holes, nearby, ground).filter(clear),
    high ? 1200 : 480,
  );
  const grass = bushes
    .flatMap((bush) =>
      [0, 1, 2, 3].map((i) => {
        const x = bush.x + Math.cos(i * 1.7) * 2.5;
        const z = bush.z + Math.sin(i * 1.7) * 2.5;
        return { ...bush, x, z, y: ground(x, z), height: 0.3 + i * 0.06, widthScale: 2.5 };
      }),
    )
    .filter(clear);
  // Continue the wooded skyline past the near-model budget. Distant
  // clusters share a single lightweight instanced layer with no shadow pass.
  // Use dark foliage pixels and mapped woodland, leaving playing areas open.
  const distant: SceneryInstance[] = [];
  if (foliage) {
    const classify = createCourseTwinSurfaceClassifier({ features });
    const random = seededRandom(hashString("skyline:" + hole.holeNumber));
    const extent = high ? 645 : 525;
    const budget = high ? 1400 : 820;
    for (let i = 0; i < 5200 && distant.length < budget; i++) {
      const u = random(),
        angle = random() * Math.PI * 2;
      const gap = 115 + random() * (extent - 115);
      const cx = hole.tee[0] + u * (hole.green[0] - hole.tee[0]) + Math.cos(angle) * gap;
      const cz = hole.tee[2] + u * (hole.green[2] - hole.tee[2]) + Math.sin(angle) * gap;
      if (
        distance(cx, cz) < 110 ** 2 ||
        cx < bounds.minX + 16 ||
        cz < bounds.minZ + 16 ||
        cx > bounds.maxX - 16 ||
        cz > bounds.maxZ - 16
      )
        continue;
      const forest = woodlandAt(
        foliage,
        (cx - imageBounds.minX) / (imageBounds.maxX - imageBounds.minX),
        (cz - imageBounds.minZ) / (imageBounds.maxZ - imageBounds.minZ),
      );
      if (!forest && classify(cx, cz) !== "trees") continue;
      const size = 3 + Math.floor(random() * 4);
      const tall = 10 + random() * 9;
      for (let j = 0; j < size && distant.length < budget; j++) {
        const x = cx + (random() - 0.5) * 29,
          z = cz + (random() - 0.5) * 29;
        const surface = classify(x, z);
        if (surface !== "rough" && surface !== "trees" && surface !== "out_of_bounds") continue;
        const height = tall * (0.65 + random() * 0.56);
        distant.push({
          x,
          z,
          y: ground(x, z) - height * 0.1,
          height,
          widthScale: 1.05 + random() * 0.63,
          tint: random() * 1.4 - 0.72,
          rotation: angle,
          variant: j % 2,
        });
      }
    }
  }
  return { trees, bushes, grass, distant };
}

// Shared offline/runtime placement. Coordinates and simulation remain authoritative elsewhere.
export function buildTreeInstances(
  features: CourseTwinFeature[],
  holes: CourseTwinHole[],
  terrainBounds: CourseTwinManifest["bounds"],
  sampleTerrain: CourseTwinTerrainSampler,
) {
  const treeFeatures = features.filter((feature) => feature.type === "trees");
  const exclusionFeatures = features.filter((feature) =>
    ["tee", "fairway", "green", "bunker", "water"].includes(feature.type),
  );
  const instances: SceneryInstance[] = [];

  for (const feature of treeFeatures) {
    const ring = feature.rings[0];
    if (!ring || ring.length < 4) continue;
    const xs = ring.map((point) => point[0]);
    const zs = ring.map((point) => point[2]);
    const minX = Math.max(terrainBounds.minX, Math.min(...xs));
    const maxX = Math.min(terrainBounds.maxX, Math.max(...xs));
    const minZ = Math.max(terrainBounds.minZ, Math.min(...zs));
    const maxZ = Math.min(terrainBounds.maxZ, Math.max(...zs));
    if (minX >= maxX || minZ >= maxZ) continue;
    const targetCount = Math.min(96, Math.max(6, Math.round(courseTwinRingArea(ring) / 330)));
    const random = seededRandom(hashString(feature.id));
    let accepted = 0;
    for (let attempt = 0; attempt < targetCount * 28 && accepted < targetCount; attempt += 1) {
      const x = minX + random() * (maxX - minX);
      const z = minZ + random() * (maxZ - minZ);
      if (!courseTwinFeatureContains(feature, x, z)) continue;
      if (exclusionFeatures.some((candidate) => courseTwinFeatureContains(candidate, x, z))) {
        continue;
      }
      const variant = Math.floor(random() * 3);
      const height = 8.5 + random() * 8.5;
      instances.push({
        x,
        y: sampleTerrain(x, z),
        z,
        height,
        widthScale: 0.78 + random() * 0.46,
        tint: random() * 2 - 1,
        variant,
        rotation: random() * Math.PI * 2,
      });
      accepted += 1;
    }
  }
  return [
    ...buildCourseTwinScreenTrees(features, holes, terrainBounds, sampleTerrain),
    ...instances,
  ].slice(0, 650);
}

export function buildBushInstances(
  features: CourseTwinFeature[],
  holes: CourseTwinHole[],
  terrainBounds: CourseTwinManifest["bounds"],
  sampleTerrain: CourseTwinTerrainSampler,
) {
  const treeFeatures = features.filter(
    (feature) => feature.type === "trees" || feature.type === "rough",
  );
  const exclusionFeatures = features.filter((feature) =>
    ["tee", "fairway", "green", "bunker", "water"].includes(feature.type),
  );
  const instances: SceneryInstance[] = [];

  for (const feature of treeFeatures) {
    const ring = feature.rings[0];
    if (!ring || ring.length < 4) continue;
    const xs = ring.map((point) => point[0]);
    const zs = ring.map((point) => point[2]);
    const minX = Math.max(terrainBounds.minX, Math.min(...xs));
    const maxX = Math.min(terrainBounds.maxX, Math.max(...xs));
    const minZ = Math.max(terrainBounds.minZ, Math.min(...zs));
    const maxZ = Math.min(terrainBounds.maxZ, Math.max(...zs));
    if (minX >= maxX || minZ >= maxZ) continue;
    const targetCount = Math.min(126, Math.max(8, Math.round(courseTwinRingArea(ring) / 210)));
    const random = seededRandom(hashString(`${feature.id}:bushes`));
    let accepted = 0;
    for (let attempt = 0; attempt < targetCount * 24 && accepted < targetCount; attempt += 1) {
      const x = minX + random() * (maxX - minX);
      const z = minZ + random() * (maxZ - minZ);
      if (!courseTwinFeatureContains(feature, x, z)) continue;
      if (exclusionFeatures.some((candidate) => courseTwinFeatureContains(candidate, x, z))) {
        continue;
      }
      instances.push({
        x,
        y: sampleTerrain(x, z),
        z,
        height: 1.1 + random() * 2.1,
        widthScale: 0.82 + random() * 0.42,
        tint: random() * 2 - 1,
        variant: Math.floor(random() * 1),
        rotation: random() * Math.PI * 2,
      });
      accepted += 1;
    }
  }
  const screeningBushes = buildCourseTwinScreenTrees(features, holes, terrainBounds, sampleTerrain)
    .filter((_, index) => index % 2 === 0)
    .map((tree, index) => {
      const random = seededRandom(hashString(`screening-bush:${tree.x}:${tree.z}`));
      const distance = 2.6 + random() * 3.8;
      const angle = random() * Math.PI * 2;
      const x = tree.x + Math.cos(angle) * distance;
      const z = tree.z + Math.sin(angle) * distance;
      return {
        x,
        y: sampleTerrain(x, z),
        z,
        height: 1.2 + random() * 1.9,
        widthScale: 0.86 + random() * 0.36,
        tint: random() * 2 - 1,
        variant: index % 1,
        rotation: random() * Math.PI * 2,
      };
    });
  return [...instances, ...screeningBushes].slice(0, 1_200);
}

function buildCourseTwinScreenTrees(
  features: CourseTwinFeature[],
  holes: CourseTwinHole[],
  terrainBounds: CourseTwinManifest["bounds"],
  sampleTerrain: CourseTwinTerrainSampler,
) {
  const exclusions = features.filter((feature) =>
    ["tee", "fairway", "green", "bunker", "water"].includes(feature.type),
  );
  const instances: SceneryInstance[] = [];

  for (const hole of holes) {
    const start = hole.centerline[0] ?? hole.tee;
    const end = hole.centerline.at(-1) ?? hole.green;
    const dx = end[0] - start[0];
    const dz = end[2] - start[2];
    const length = Math.hypot(dx, dz);
    if (length < 1) continue;

    const directionX = dx / length;
    const directionZ = dz / length;
    const sideX = -directionZ;
    const sideZ = directionX;
    const pairs = Math.min(8, Math.max(3, Math.round(length / 78)));
    const random = seededRandom(hashString(`screening:${hole.holeNumber}:${start[0]}:${start[2]}`));

    for (let index = 0; index < pairs; index += 1) {
      const progress = (index + 0.5 + (random() - 0.5) * 0.35) / pairs;
      const along = length * progress;
      for (const side of [-1, 1] as const) {
        const setback = 28 + random() * 38;
        const x = start[0] + directionX * along + sideX * setback * side;
        const z = start[2] + directionZ * along + sideZ * setback * side;
        if (
          x < terrainBounds.minX + 8 ||
          x > terrainBounds.maxX - 8 ||
          z < terrainBounds.minZ + 8 ||
          z > terrainBounds.maxZ - 8 ||
          exclusions.some((feature) => courseTwinFeatureContains(feature, x, z))
        ) {
          continue;
        }
        instances.push({
          x,
          y: sampleTerrain(x, z),
          z,
          height: 8.5 + random() * 8,
          widthScale: 0.78 + random() * 0.5,
          tint: random() * 2 - 1,
          variant: Math.floor(random() * 3),
          rotation: random() * Math.PI * 2,
        });
      }
    }
  }

  return instances.slice(0, 260);
}

export function hashString(value: string) {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

export function seededRandom(seed: number) {
  let state = seed || 1;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 4_294_967_296;
  };
}
