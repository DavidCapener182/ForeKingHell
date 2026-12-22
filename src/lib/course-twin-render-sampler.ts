import type { CourseTwinTerrainAsset } from "./course-twin-contract";
import { createCourseTwinTerrainSampler } from "./course-twin-terrain";

function courseTwinRenderSegments(asset: CourseTwinTerrainAsset, high: boolean) {
  const columns = high ? asset.width - 1 : Math.min(asset.width - 1, 192);
  const rows = high ? asset.height - 1 : Math.min(asset.height - 1, 192);
  return { columns, rows };
}

/** Decorative surfaces must follow rendered triangles, not the physics bilinear interpolation. */
export function createCourseTwinRenderSampler(
  asset: CourseTwinTerrainAsset,
  samples: Float32Array,
  high: boolean,
) {
  const { columns, rows } = courseTwinRenderSegments(asset, high);
  const { minX, maxX, minZ, maxZ } = asset.localBounds;
  const source = createCourseTwinTerrainSampler(asset, samples);
  const heights = high
    ? samples
    : Float32Array.from({ length: (columns + 1) * (rows + 1) }, (_, i) =>
        source(
          minX + ((i % (columns + 1)) / columns) * (maxX - minX),
          minZ + (Math.floor(i / (columns + 1)) / rows) * (maxZ - minZ),
        ),
      );
  return (x: number, z: number) => {
    const gx = Math.max(0, Math.min(columns, ((x - minX) / (maxX - minX)) * columns));
    const gz = Math.max(0, Math.min(rows, ((z - minZ) / (maxZ - minZ)) * rows));
    const ix = Math.min(columns - 1, Math.floor(gx)),
      iz = Math.min(rows - 1, Math.floor(gz));
    const u = gx - ix,
      v = gz - iz,
      i = iz * (columns + 1) + ix;
    const a = heights[i],
      b = heights[i + 1],
      c = heights[i + columns + 1],
      d = heights[i + columns + 2];
    return u + v <= 1
      ? a * (1 - u - v) + b * u + c * v
      : b * (1 - v) + c * (1 - u) + d * (u + v - 1);
  };
}

type CutPoint = { x: number; z: number; tag: number };
export const CUT_CLEARANCE_M = 0.003;

function split(points: CutPoint[], nx: number, nz: number, level: number) {
  const low: CutPoint[] = [],
    high: CutPoint[] = [];
  let a = points[points.length - 1],
    da = nx * a.x + nz * a.z - level;
  for (const b of points) {
    const db = nx * b.x + nz * b.z - level;
    if (da * db < 0) {
      const t = da / (da - db);
      const intersection = {
        tag: a.tag + t * (b.tag - a.tag),
        x: a.x + t * (b.x - a.x),
        z: a.z + t * (b.z - a.z),
      };
      low.push(intersection);
      high.push(intersection);
    }
    if (db <= 0) low.push(b);
    if (db >= 0) high.push(b);
    a = b;
    da = db;
  }
  return [low, high];
}

// Split a convex patch at every crossed grid line. Outside the heightmap the
// renderer extrudes its boundary heights, so no extra divisions are needed.
function strips(
  polygon: CutPoint[],
  axis: "x" | "z",
  limit: number,
  visit: (points: CutPoint[], i: number) => void,
) {
  let minimum = Infinity,
    maximum = -Infinity;
  for (const point of polygon) {
    minimum = Math.min(minimum, point[axis]);
    maximum = Math.max(maximum, point[axis]);
  }
  let remainder = polygon;
  let i = Math.max(-1, Math.floor(minimum));
  for (; i < limit && i + 1 < maximum; i++) {
    const [piece, next] = split(remainder, axis === "x" ? 1 : 0, axis === "z" ? 1 : 0, i + 1);
    if (piece.length >= 3) visit(piece, i);
    remainder = next;
  }
  if (remainder.length >= 3) visit(remainder, i);
}

/** Cut a triangulated outline along the same grid AND diagonals as the
 * visible mesh. A single triangle spanning two different terrain planes
 * can bridge a hollow or sink into a crest, particularly at the fringe.
 * Before draping, the middle coordinate is available for an interpolated
 * attribute such as the distance across a paved strip. */
export function clipCourseTwinCut(
  asset: CourseTwinTerrainAsset,
  high: boolean,
  coordinates: ArrayLike<number>,
  indices?: ArrayLike<number>,
) {
  const { columns, rows } = courseTwinRenderSegments(asset, high);
  const { minX, maxX, minZ, maxZ } = asset.localBounds;
  const cellX = (maxX - minX) / columns,
    cellZ = (maxZ - minZ) / rows;
  const output: number[] = [];
  function emit(points: CutPoint[]) {
    const a = points[0];
    for (let i = 2; i < points.length; i++) {
      const b = points[i - 1],
        c = points[i];
      if (Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) < 1e-11) continue;
      output.push(
        minX + a.x * cellX,
        a.tag,
        minZ + a.z * cellZ,
        minX + b.x * cellX,
        b.tag,
        minZ + b.z * cellZ,
        minX + c.x * cellX,
        c.tag,
        minZ + c.z * cellZ,
      );
    }
  }
  const vertex = (i: number) => {
    const offset = (indices ? indices[i] : i) * 3;
    return {
      tag: coordinates[offset + 1],
      x: (coordinates[offset] - minX) / cellX,
      z: (coordinates[offset + 2] - minZ) / cellZ,
    };
  };
  const count = indices?.length ?? coordinates.length / 3;
  for (let k = 0; k + 2 < count; k += 3) {
    strips([vertex(k), vertex(k + 1), vertex(k + 2)], "z", rows, (row, j) => {
      strips(row, "x", columns, (patch, i) => {
        if (i < 0 || i >= columns || j < 0 || j >= rows) return emit(patch);
        const [a, b] = split(patch, 1, 1, i + j + 1);
        emit(a);
        emit(b);
      });
    });
  }
  return new Float32Array(output);
}
