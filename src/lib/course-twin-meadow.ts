import type { CourseTwinFeature, CourseTwinHole, CourseTwinPoint } from "./course-twin-contract";
import { hashString, seededRandom } from "./course-twin-vegetation-placement";
import type { SceneryInstance } from "./course-twin-scenery";
import type { CourseTwinTerrainSampler } from "./course-twin-terrain";
import { courseTwinFeatureContains } from "./course-twin-surface";

type Context = {
  roads: { width: number; points: CourseTwinPoint[] }[];
  buildings: { ring: [number, number][] }[];
  parking: { ring: CourseTwinPoint[] }[];
};

/** One bounding sphere per patch lets each camera cull the grass independently.
 * Build once per hole. The mirror must still see patches behind the main camera. */
export function meadowPatches<T extends { x: number; z: number }>(tufts: T[]) {
  const patches = new Map<string, T[]>();
  for (const tuft of tufts) {
    const key = `${Math.floor(tuft.x / 56)},${Math.floor(tuft.z / 56)}`;
    const patch = patches.get(key);
    if (patch) patch.push(tuft);
    else patches.set(key, [tuft]);
  }
  return Array.from(patches);
}

// Filter nearby polygons first. Some course packages include thousands of buildings.
export function meadowClearance(features: CourseTwinFeature[], context: Context | null) {
  const index = new Map<string, CourseTwinFeature[]>();
  const cell = (n: number) => Math.floor(n / 32);
  function add(f: CourseTwinFeature) {
    const ring = f.rings[0];
    if (!ring?.length) return;
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[2]);
    const maxX = cell(Math.max(...xs)),
      maxZ = cell(Math.max(...zs));
    for (let x = cell(Math.min(...xs)); x <= maxX; x++)
      for (let z = cell(Math.min(...zs)); z <= maxZ; z++) {
        const key = x + "," + z;
        if (!index.has(key)) index.set(key, []);
        index.get(key)!.push(f);
      }
  }
  for (const f of features)
    if (["tee", "green", "bunker", "fairway", "water"].includes(f.type)) add(f);
  const exclude = (ring: CourseTwinPoint[]) =>
    add({ rings: [ring], id: "scenery", holeNumber: null, type: "rough", source: "context" });
  context?.parking.forEach((p) => exclude(p.ring));
  context?.buildings.forEach((b) => exclude(b.ring.map(([x, z]) => [x, 0, z])));
  for (const { points, width } of context?.roads ?? []) {
    for (let i = 1; i < points.length; i++) {
      const [x, , z] = points[i - 1],
        [u, , v] = points[i];
      const scale = (width / 2 + 0.6) / (Math.hypot(u - x, v - z) || 1);
      const dx = (v - z) * scale,
        dz = (x - u) * scale;
      exclude([
        [x + dx, 0, z + dz],
        [u + dx, 0, v + dz],
        [u - dx, 0, v - dz],
        [x - dx, 0, z - dz],
      ]);
    }
  }
  return (x: number, z: number) =>
    !index.get(cell(x) + "," + cell(z))?.some((f) => courseTwinFeatureContains(f, x, z));
}

// Plant irregular drifts along the active fairway and tee. The same seed is used
// across all render qualities, so switching quality never moves the existing tufts.
export function fairwayMeadow(
  hole: CourseTwinHole,
  features: CourseTwinFeature[],
  clear: (x: number, z: number) => boolean,
  terrain: CourseTwinTerrainSampler,
  high: boolean,
) {
  const rng = seededRandom(hashString(JSON.stringify(hole.tee)));
  const tufts: SceneryInstance[] = [];
  const route = [hole.tee, ...hole.centerline, hole.green];
  const anchors: number[][] = [];
  for (const f of features) {
    if (f.type !== "fairway" && f.type !== "tee") continue;
    const ring = f.rings[0] ?? [];
    for (let i = 0; i < ring.length; i++) {
      const [x, , z] = ring[i],
        [u, , v] = ring[(i + 1) % ring.length];
      const len = Math.hypot(u - x, v - z);
      if (len < 0.01) continue;
      for (let k = rng() * 3; k < len; k += 3.5) {
        const px = x + ((u - x) * k) / len,
          pz = z + ((v - z) * k) / len;
        const close = route.some(([a, , b], j) => {
          if (!j) return false;
          const dx = route[j - 1][0] - a,
            dz = route[j - 1][2] - b;
          const t = Math.max(
            0,
            Math.min(1, ((px - a) * dx + (pz - b) * dz) / (dx * dx + dz * dz || 1)),
          );
          return Math.hypot(px - a - dx * t, pz - b - dz * t) < 48;
        });
        if (close) anchors.push([px, pz, (v - z) / len, (x - u) / len]);
      }
    }
  }
  const limit = high ? 2400 : 900;
  while (anchors.length && tufts.length < limit) {
    const [a, b, nx, nz] = anchors.splice(Math.floor(rng() * anchors.length), 1)[0];
    const side = clear(a + nx, b + nz) ? 1 : -1;
    const width = 1 + rng() * 3;
    const tone = rng() * 2 - 1;
    for (let i = 0; i < 19 && tufts.length < limit; i++) {
      const offset = side * (0.85 + width * rng()),
        along = (rng() - 0.5) * 4;
      const x = a + nx * offset - nz * along,
        z = b + nz * offset + nx * along;
      if (
        !clear(x, z) ||
        !clear(x + 0.55, z) ||
        !clear(x - 0.55, z) ||
        !clear(x, z + 0.55) ||
        !clear(x, z - 0.55)
      )
        continue;
      tufts.push({
        x,
        y: terrain(x, z),
        z,
        height: 0.16 + 0.15 * rng() + Math.abs(offset) * 0.035,
        widthScale: 1.1 + rng() * 0.65,
        rotation: rng() * Math.PI * 2,
        variant: 0,
        tint: tone * 0.75 + rng() * 0.5 - 0.25,
      });
    }
  }
  return tufts;
}

// The default golfer camera sits behind the tee. Protect the entire sightline,
// including the width of the crown rather than only the trunk position.
export function clearsTeeView(
  tree: Pick<SceneryInstance, "x" | "z" | "height" | "widthScale">,
  holes: CourseTwinHole[],
  behind: number,
) {
  const radius = 2 + tree.height * Math.max(0.65, tree.widthScale * 0.75);
  return holes.every(({ tee, green }) => {
    const x = tree.x - tee[0],
      z = tree.z - tee[2];
    if (Math.abs(x) > behind + radius || Math.abs(z) > behind + radius) return true;
    const dx = green[0] - tee[0],
      dz = green[2] - tee[2];
    const len = Math.hypot(dx, dz) || 1;
    const t = Math.max(-behind, Math.min(0, (x * dx + z * dz) / len));
    return Math.hypot(x - (t * dx) / len, z - (t * dz) / len) > radius;
  });
}
