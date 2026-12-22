import type { CourseTwinTerrainAsset } from "./course-twin-contract";
import { createCourseTwinTerrainSampler } from "./course-twin-terrain";

/** Rendering only: the original heightmap remains authoritative for physics and putting. */
export function courseTwinTerrainRenderGrid(
  asset: CourseTwinTerrainAsset,
  samples: Float32Array,
  maxSegments: number | "native" = 192,
  display = asset.localBounds,
) {
  const limit =
    maxSegments === "native"
      ? Infinity
      : Math.max(1, Math.min(192, Math.floor(maxSegments) || 192));
  const columns = Math.min(asset.width - 1, limit);
  const rows = Math.min(asset.height - 1, limit);
  if (columns < 1 || rows < 1) throw new Error("Terrain needs at least two rows and columns.");
  const sample = createCourseTwinTerrainSampler(asset, samples);
  const { minX, maxX, minZ, maxZ } = asset.localBounds;
  // One row/column at each uncovered edge extrudes its boundary heights.
  // Keep every interior triangle in sync with createCourseTwinRenderSampler.
  const left = Number(display.minX < minX);
  const top = Number(display.minZ < minZ);
  const width = columns + left + Number(display.maxX > maxX);
  const depth = rows + top + Number(display.maxZ > maxZ);
  const positions = new Float32Array((width + 1) * (depth + 1) * 3);
  const uv = new Float32Array((width + 1) * (depth + 1) * 2);
  const indices = new Uint32Array(width * depth * 6);
  for (let row = 0; row <= depth; row++) {
    const j = row - top;
    const z = j < 0 ? display.minZ : j > rows ? display.maxZ : minZ + (j / rows) * (maxZ - minZ);
    for (let column = 0; column <= width; column++) {
      const i = column - left;
      const index = row * (width + 1) + column;
      const x =
        i < 0 ? display.minX : i > columns ? display.maxX : minX + (i / columns) * (maxX - minX);
      positions[index * 3] = x;
      positions[index * 3 + 1] =
        maxSegments === "native" && i >= 0 && j >= 0 && i <= columns && j <= rows
          ? samples[j * asset.width + i]
          : sample(x, z);
      positions[index * 3 + 2] = z;
      uv[index * 2] = (x - display.minX) / (display.maxX - display.minX);
      uv[index * 2 + 1] = (display.maxZ - z) / (display.maxZ - display.minZ);
      if (row < depth && column < width) {
        const next = index + width + 1;
        const face = (row * width + column) * 6;
        indices[face] = index;
        indices[face + 1] = next;
        indices[face + 2] = indices[face + 3] = index + 1;
        indices[face + 4] = next;
        indices[face + 5] = next + 1;
      }
    }
  }
  return { positions, uv, indices };
}
