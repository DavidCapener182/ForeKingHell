import type { CourseTwinHole, CourseTwinManifest } from "./course-twin-contract";
import type { SceneryInstance } from "./course-twin-scenery";
import { seededRandom } from "./course-twin-vegetation-placement";
import type { CourseTwinTerrainSampler } from "./course-twin-terrain";

// Visual screening only. Look for mottled, dark green crowns with adjacent
// shadows. Uniform lawns, open water and pale rooftops should stay open.
export function woodlandPixel({ data, width, height }: ImageData, x: number, y: number) {
  if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) return false;
  let low = 255,
    high = 0,
    foliage = 0;
  for (let row = y - 1; row <= y + 1; row++)
    for (let col = x - 1; col <= x + 1; col++) {
      const i = 4 * (row * width + col),
        r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      const leaf = g > 29 && g < 125 && g >= r - 2 && g > b + 6;
      if (row === y && col === x && !leaf) return false;
      if (leaf) foliage++;
      low = Math.min(low, g);
      high = Math.max(high, g);
    }
  return foliage >= 4 && low < 69 && high - low > 24 && high < 172;
}

export function surroundingCanopy(
  image: ImageData,
  bounds: CourseTwinManifest["bounds"],
  hole: CourseTwinHole,
  clear: (x: number, z: number) => boolean,
  terrain: CourseTwinTerrainSampler,
) {
  const { minX, maxX, minZ, maxZ } = bounds;
  const rng = seededRandom(7919);
  const trees: SceneryInstance[] = [];
  const capacity = 850;
  let seen = 0;
  const route = [hole.tee, ...hole.centerline, hole.green];
  const [gx, , gz] = hole.green,
    [tx, , tz] = hole.tee;
  const dx = gx - tx,
    dz = gz - tz,
    length = Math.hypot(dx, dz) || 1;
  // World-aligned cells keep the same scenery when a neighbouring hole is selected.
  for (
    let x0 = Math.floor((Math.min(gx, tx) - 385) / 10);
    x0 <= Math.ceil((Math.max(gx, tx) + 385) / 10);
    x0++
  ) {
    for (
      let z0 = Math.floor((Math.min(gz, tz) - 385) / 10);
      z0 <= Math.ceil((Math.max(gz, tz) + 385) / 10);
      z0++
    ) {
      const random = seededRandom(Math.imul(x0, 73856093) ^ Math.imul(z0, 19349663));
      const x = (x0 + random()) * 10,
        z = (z0 + random()) * 10;
      const along = ((x - tx) * dx + (z - tz) * dz) / length;
      const lateral = Math.abs((x - tx) * dz - (z - tz) * dx) / length;
      if (
        lateral > 340 ||
        along < -140 ||
        along > length + 380 ||
        (along > -35 && along < length + 36 && lateral < 42)
      )
        continue;
      const u = Math.floor(((x - minX) / (maxX - minX)) * image.width),
        v = Math.floor(((z - minZ) / (maxZ - minZ)) * image.height);
      if (
        !woodlandPixel(image, u, v) ||
        !clear(x, z) ||
        !clear(x - 4, z) ||
        !clear(x + 4, z) ||
        !clear(x, z - 4) ||
        !clear(x, z + 4)
      )
        continue;
      // A dogleg can take the camera well outside the tee-to-green chord.
      if (
        route.some(([a, , b], i) => {
          if (!i) return false;
          const u = route[i - 1][0] - a,
            v = route[i - 1][2] - b;
          const t = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)));
          return Math.hypot(x - a - u * t, z - b - v * t) < 30;
        })
      )
        continue;
      const tree = {
        x,
        y: terrain(x, z) - 0.35,
        z,
        height: 5 + random() * 9,
        widthScale: 0.85 + random() * 0.45,
        tint: random() * 2 - 1,
        rotation: random() * Math.PI,
        variant: random() < 0.42 ? 1 : 0,
      };
      // Reservoir sampling avoids bias towards one edge of a densely wooded course.
      seen++;
      if (trees.length < capacity) trees.push(tree);
      else {
        const index = Math.floor(rng() * seen);
        if (index < capacity) trees[index] = tree;
      }
    }
  }
  return trees;
}
