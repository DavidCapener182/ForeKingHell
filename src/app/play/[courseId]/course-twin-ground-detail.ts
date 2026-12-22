import type { CanvasTexture } from "three";
import type { CourseTwinHole, CourseTwinManifest } from "@/lib/course-twin-contract";
import type { SceneryInstance } from "@/lib/course-twin-scenery";
import { COURSE_SUN_DIRECTION } from "@/lib/course-twin-shadow-fit";

type Bounds = CourseTwinManifest["bounds"];

/** A graduated mowing pattern within an already clipped estimated corridor.
 * Only the length and width of a decorative pass vary. Mapped polygons,
 * elevation samples and the gameplay classifier never use this path. */
export function drawCentrelineCut(
  context: CanvasRenderingContext2D,
  hole: CourseTwinHole,
  bounds: Bounds,
  size: number,
) {
  const route = hole.centerline.length >= 2 ? hole.centerline : [hole.tee, hole.green];
  const lengths = [0];
  for (let i = 1; i < route.length; i++)
    lengths.push(
      lengths[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][2] - route[i - 1][2]),
    );
  const total = lengths[lengths.length - 1];
  if (total < 8) return;
  const from = Math.min(total * 0.23, 60),
    to = total - Math.min(9, total * 0.1);
  const px = size / (bounds.maxX - bounds.minX),
    pz = size / (bounds.maxZ - bounds.minZ);
  const count = Math.max(12, Math.ceil((to - from) / 5));
  const phase = hole.holeNumber * 2.71;
  for (const [margin, strength] of [
    [4, 0.095],
    [2, 0.135],
    [0, 0.31],
  ]) {
    const left: number[][] = [],
      right: number[][] = [];
    let segment = 1;
    for (let step = 0; step <= count; step++) {
      const d = from + ((to - from) * step) / count;
      while (segment < route.length - 1 && lengths[segment] < d) segment++;
      const a = route[segment - 1],
        b = route[segment];
      const length = lengths[segment] - lengths[segment - 1] || 1;
      const dx = (b[0] - a[0]) / length,
        dz = (b[2] - a[2]) / length;
      const x = a[0] + (d - lengths[segment - 1]) * dx - bounds.minX;
      const z = a[2] + (d - lengths[segment - 1]) * dz - bounds.minZ;
      const width =
        Math.min(1, total / 150) *
        (15.5 + 2.3 * Math.sin(d * 0.043 + phase) + 1.3 * Math.sin(d * 0.075 + 1.5 * phase));
      const taper = Math.sqrt(1 - Math.pow(1 - Math.min(1, (d - from) / 17, (to - d) / 14), 2));
      const inset = 1.65 * Math.sin(d * 0.035 + phase);
      for (const sign of [-1, 1]) {
        const side = (width + margin) * taper * sign + inset;
        (sign < 0 ? left : right).push([(x + dz * side) * px, (z - dx * side) * pz]);
      }
    }
    const path = [...left, ...right.reverse()];
    context.beginPath();
    context.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < path.length; i++) {
      const [x, y] = path[i],
        [nx, ny] = path[(i + 1) % path.length];
      context.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    context.closePath();
    context.globalAlpha = strength;
    context.fillStyle = "#ff0000";
    context.fill();
  }
}

/** The unused blue channel holds soft ambient contact and distant tree shade
 * outside the moving, high-resolution sun shadow. Repaint only on reframing. */
export function drawWoodlandShade(
  texture: CanvasTexture,
  bounds: Bounds,
  trees: SceneryInstance[],
) {
  const canvas: HTMLCanvasElement = texture.image;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const px = canvas.width / (bounds.maxX - bounds.minX),
    pz = canvas.height / (bounds.maxZ - bounds.minZ);
  const sun = COURSE_SUN_DIRECTION;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "#ffff00";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "lighter";
  ctx.scale(px, pz);
  const shade = (x: number, z: number, r: number, opacity: number) => {
    const gradient = ctx.createRadialGradient(x, z, 0, x, z, r);
    gradient.addColorStop(0, `rgba(0,0,255,${opacity})`);
    gradient.addColorStop(0.48, `rgba(0,0,255,${opacity * 0.72})`);
    gradient.addColorStop(1, "rgba(0,0,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, z - r, 2 * r, 2 * r);
  };
  for (const tree of trees) {
    const x = tree.x - bounds.minX,
      z = tree.z - bounds.minZ;
    const height = tree.height;
    const radius = height * tree.widthScale;
    shade(x, z, radius * 0.56, 0.58);
    shade(
      x - ((height * sun.x) / sun.y) * 0.68,
      z - ((height * sun.z) / sun.y) * 0.68,
      radius * 0.52,
      0.86,
    );
  }
  ctx.restore();
  texture.needsUpdate = true;
}
