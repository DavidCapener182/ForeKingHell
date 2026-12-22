import * as THREE from "three";
import type { CourseTwinFeature, CourseTwinTerrainAsset } from "@/lib/course-twin-contract";
import type { CourseTwinTerrainSampler } from "@/lib/course-twin-terrain";
import { clipCourseTwinCut, CUT_CLEARANCE_M } from "@/lib/course-twin-render-sampler";
import { COURSE_SUN_DIRECTION } from "@/lib/course-twin-shadow-fit";
import { roundedCut } from "./course-twin-cut-detail";

type SurfacePoint = { x: number; z: number; distance: number; light: number; index: number };

/** Build a continuous cut, then add detail only where the fringe or bunker
 * lip would deviate visibly from the original outline. Most of the putting
 * surface is already planar inside a single clipped terrain triangle. */
export function buildCourseSurface(
  feature: CourseTwinFeature,
  asset: CourseTwinTerrainAsset,
  high: boolean,
  ground: CourseTwinTerrainSampler,
  tileSize: number,
) {
  const bunker = feature.type === "bunker";
  const [outer, ...holes] = feature.rings;
  const ring = bunker || feature.type === "green" ? roundedCut(outer) : outer;
  const shape = new THREE.Shape(ring.map(([x, , z]) => new THREE.Vector2(x, -z)));
  shape.holes = holes.map(
    (points) => new THREE.Path(points.map(([x, , z]) => new THREE.Vector2(x, -z))),
  );
  const source = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  const triangles = clipCourseTwinCut(
    asset,
    high,
    source.getAttribute("position").array,
    source.index?.array,
  );
  source.dispose();

  const segments = [ring, ...holes].flatMap((outline) =>
    outline.map(([x, , z], i) => {
      const q = outline[(i + 1) % outline.length];
      const dx = q[0] - x,
        dz = q[2] - z;
      return { x, z, dx, dz, inv: 1 / (dx * dx + dz * dz || 1) };
    }),
  );
  const locations = new Map<number, SurfacePoint>();
  function sample(x: number, z: number) {
    const key = Math.round(x * 10000) * 100000000 + Math.round(z * 10000);
    const found = locations.get(key);
    if (found) return found;
    let closest = Infinity,
      light = 0;
    for (const s of segments) {
      const t = Math.max(0, Math.min(1, ((x - s.x) * s.dx + (z - s.z) * s.dz) * s.inv));
      const ex = s.x + t * s.dx - x,
        ez = s.z + t * s.dz - z;
      const d = ex * ex + ez * ez;
      if (d >= closest) continue;
      closest = d;
      light = ex * COURSE_SUN_DIRECTION.x + ez * COURSE_SUN_DIRECTION.z;
    }
    const distance = Math.sqrt(closest);
    const p = { x, z, distance, light: light / (distance || 1), index: -1 };
    locations.set(key, p);
    return p;
  }
  const positions: number[] = [],
    uv: number[] = [],
    edge: number[] = [],
    indices: number[] = [];
  function index(p: SurfacePoint) {
    if (p.index >= 0) return p.index;
    p.index = positions.length / 3;
    const lip = bunker ? 0.08 * Math.exp(-p.distance * 3) * Math.min(1, p.distance * 6) : 0;
    positions.push(p.x, ground(p.x, p.z) + CUT_CLEARANCE_M + lip, p.z);
    uv.push(p.x / tileSize, p.z / tileSize);
    edge.push(p.distance, p.light);
    return p.index;
  }
  const range = bunker ? 1.6 : 1.05;
  const threshold = high ? 0.045 : 0.072;
  function midpoint(a: SurfacePoint, b: SurfacePoint) {
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const lengthSq = dx * dx + dz * dz;
    if (lengthSq < 0.13 || (a.distance > range && b.distance > range && lengthSq < 4)) return null;
    const middle = sample(a.x + 0.5 * dx, a.z + 0.5 * dz);
    const nearest = Math.min(a.distance, b.distance, middle.distance);
    if (nearest > range) return null;
    const error = Math.abs((a.distance + b.distance) * 0.5 - middle.distance);
    if (error > threshold || (bunker && nearest < 0.46 && lengthSq > 0.45)) return middle;
    return null;
  }
  function draw(a: SurfacePoint, b: SurfacePoint, c: SurfacePoint, depth = 0) {
    if (a === b || b === c || a === c) return;
    if (depth < 9) {
      const ab = midpoint(a, b),
        bc = midpoint(b, c),
        ca = midpoint(c, a);
      // Split all three edges together on curved patches to avoid a fan
      // of long, thin triangles running along the edge of the green.
      if (ab && bc && ca) {
        draw(a, ab, ca, depth + 1);
        draw(ab, b, bc, depth + 1);
        draw(ca, bc, c, depth + 1);
        draw(ab, bc, ca, depth + 1);
        return;
      }
      if (ab) {
        draw(a, ab, c, depth + 1);
        draw(ab, b, c, depth + 1);
        return;
      }
      if (bc) {
        draw(b, bc, a, depth + 1);
        draw(bc, c, a, depth + 1);
        return;
      }
      if (ca) {
        draw(c, ca, b, depth + 1);
        draw(ca, a, b, depth + 1);
        return;
      }
    }
    indices.push(index(a), index(b), index(c));
  }
  for (let i = 0; i < triangles.length; i += 9) {
    draw(
      sample(triangles[i], triangles[i + 2]),
      sample(triangles[i + 3], triangles[i + 5]),
      sample(triangles[i + 6], triangles[i + 8]),
    );
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  mesh.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  mesh.setAttribute("cutEdge", new THREE.Float32BufferAttribute(edge, 2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}
