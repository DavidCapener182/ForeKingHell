import type { CourseTwinPoint, CourseTwinFeature } from "./course-twin-contract";

function distance(a: CourseTwinPoint, b: CourseTwinPoint) {
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
}

// Round the joins only. Long straight sections and open path endpoints stay fixed.
// Quadratic control points are clipped to the adjoining segments so the arc
// cannot overshoot either edge. The original rings remain authoritative for play.
export function roundedContour(points: CourseTwinPoint[], radius: number, closed: boolean) {
  const line = points.filter((p, i) => i === 0 || distance(points[i - 1], p) > 0.01);
  if (closed && line.length > 1 && distance(line[0], line[line.length - 1]) < 0.01) line.pop();
  if (line.length < 3 || radius <= 0) return points;
  const result: CourseTwinPoint[] = [];
  for (let i = 0; i < line.length; i++) {
    const p = line[i];
    if (!closed && (i === 0 || i === line.length - 1)) {
      result.push(p);
      continue;
    }
    const a = line[(i + line.length - 1) % line.length],
      b = line[(i + 1) % line.length];
    const left = distance(a, p),
      right = distance(b, p);
    const reach = Math.min(radius, 0.45 * left, 0.45 * right);
    const turn =
      1 + ((a[0] - p[0]) * (b[0] - p[0]) + (a[2] - p[2]) * (b[2] - p[2])) / (left * right);
    if (reach < 0.08 || turn < 0.002 || turn > 1.98) {
      result.push(p);
      continue;
    }
    const steps = Math.min(8, Math.ceil(Math.sqrt((reach * Math.sqrt(2 * turn)) / 0.12)));
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        u = ((1 - t) ** 2 * reach) / left,
        v = (t * t * reach) / right;
      result.push([
        p[0] + (a[0] - p[0]) * u + (b[0] - p[0]) * v,
        p[1] + (a[1] - p[1]) * u + (b[1] - p[1]) * v,
        p[2] + (a[2] - p[2]) * u + (b[2] - p[2]) * v,
      ]);
    }
  }
  return result;
}

export function visualContour(feature: CourseTwinFeature) {
  const radius =
    feature.type === "bunker"
      ? 4
      : feature.type === "water"
        ? 2
        : feature.type === "green"
          ? 1.8
          : feature.type === "fairway"
            ? 3
            : 0;
  if (!radius || feature.source === "estimated_centerline") return feature;
  return { ...feature, rings: feature.rings.map((ring) => roundedContour(ring, radius, true)) };
}
