import type { CourseTwinFeature } from "@/lib/course-twin-contract";
import type { CourseTwinTerrainSampler } from "@/lib/course-twin-terrain";
import { seededRandom } from "@/lib/course-twin-vegetation-placement";

// Local east/south metres for this OSM lake. Keep the two sides of the
// access path open. A changed context origin falls back to a natural bank.
export function islandShore(feature: CourseTwinFeature, ground: CourseTwinTerrainSampler) {
  if (feature.id !== "context-osm-relation-17360491-0") return null;
  const aroundGreen = (x: number, z: number) => x > 148.5 && Math.hypot(x - 163, z - 325) < 17.3;
  if (!feature.rings[0]?.some(([x, , z]) => aroundGreen(x, z))) return null;
  // The elevation grid averages over the vertical timber face and lake.
  // Recess the reflective plane to leave freeboard. All heights here are
  // decorative, including the narrow lip at the top of each timber.
  return { level: ground(163, 325) - 1.24, aroundGreen };
}

export type TimberEdge = {
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
};
type Vertex = [number, number, number];

// Extrude individually shaded vertical sleepers into the existing bank
// buffers. The darker foot is submerged. Seams and bevels catch the light
// at grazing angles without a separate mesh or material per board.
export function appendTimberFace(
  edge: (TimberEdge | null)[],
  water: number,
  positions: number[],
  colours: number[],
) {
  const random = seededRandom(1713);
  const quad = (a: Vertex, b: Vertex, c: Vertex, d: Vertex, lower: number, upper: number) => {
    positions.push(...a, ...b, ...c, ...c, ...b, ...d);
    for (const value of [lower, lower, upper, upper, lower, upper])
      colours.push(value, value * 0.78, value * 0.57);
  };
  for (let j = 0; j < edge.length; j++) {
    const a = edge[j],
      b = edge[(j + 1) % edge.length];
    if (!a || !b) continue;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.ceil(length / 0.22);
    const along = (t: number, inset: number, raise: number): Vertex => [
      a.x + (b.x - a.x) * t + (a.nx + (b.nx - a.nx) * t) * inset,
      a.y + (b.y - a.y) * t + raise,
      a.z + (b.z - a.z) * t + (a.nz + (b.nz - a.nz) * t) * inset,
    ];
    const light = 0.98 + 0.22 * (a.nx - 0.55 * a.nz);
    for (let k = 0; k < count; k++) {
      const left = k / count,
        right = (k + 1) / count;
      const tone = (0.103 + random() * 0.069) * light;
      const height = (random() - 0.5) * 0.022;
      const inset = -0.094 - random() * 0.018;
      const start = along(left, inset, height);
      const end = along(right - 0.065 / count, inset, height);
      const seam = along(right, inset + 0.012, height - 0.009);
      const base = (p: Vertex, y: number): Vertex => [p[0], water + y, p[2]];
      const lowA = base(start, 0.14),
        lowB = base(end, 0.14);
      quad(base(start, -0.06), base(end, -0.06), lowA, lowB, tone * 0.14, tone * 0.5);
      quad(lowA, lowB, start, end, tone * 0.57, tone);
      quad(base(end, -0.06), base(seam, -0.06), end, seam, 0.008, 0.031);
      quad(
        start,
        seam,
        along(left, 0.11, -0.009),
        along(right, 0.11, -0.009),
        tone * 1.75,
        tone * 1.17,
      );
    }
    // The horizontal rail overlaps the board ends and joins the corners.
    const left = along(0, -0.157, -0.095),
      right = along(1, -0.157, -0.095);
    quad(
      along(0, -0.157, -0.205),
      along(1, -0.157, -0.205),
      left,
      right,
      0.054 * light,
      0.105 * light,
    );
    quad(
      left,
      right,
      along(0, -0.078, -0.095),
      along(1, -0.078, -0.095),
      0.192 * light,
      0.164 * light,
    );
  }
}
