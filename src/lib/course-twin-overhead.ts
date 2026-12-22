import type { CourseTwinHole, CourseTwinPoint, CourseTwinReplayShot } from "./course-twin-contract";

/** Keep metres isotropic, with the reference tee below the green. */
export function overheadProjection(
  hole: CourseTwinHole,
  shots: CourseTwinReplayShot[],
  extraPoints: CourseTwinPoint[] = [],
) {
  const dx = hole.green[0] - hole.tee[0];
  const dz = hole.green[2] - hole.tee[2];
  const length = Math.hypot(dx, dz);
  const east = length ? dx / length : 0;
  const south = length ? dz / length : -1;
  const rotate = ([x, , z]: CourseTwinPoint): [number, number] => [
    (z - hole.tee[2]) * east - (x - hole.tee[0]) * south,
    -((x - hole.tee[0]) * east + (z - hole.tee[2]) * south),
  ];
  const points = [
    hole.tee,
    hole.green,
    ...hole.centerline,
    ...extraPoints,
    ...shots.flatMap((s) => [s.start, s.carryEnd, s.totalEnd, ...s.trajectory]),
  ].map(rotate);
  let minX = 0,
    maxX = 0,
    minY = 0,
    maxY = 0;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const scale = Math.min(280 / (maxX - minX + 50), 300 / (maxY - minY + 32));
  const project = (point: CourseTwinPoint): [number, number] => {
    const [x, y] = rotate(point);
    return [
      round(160 + (x - (minX + maxX) / 2) * scale),
      round(180 + (y - (minY + maxY) / 2) * scale),
    ];
  };
  return Object.assign(project, { unitsPerYard: scale * 0.9144 });
}

export function overheadDistance(a: [number, number], b: [number, number], unitsPerYard: number) {
  return Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / unitsPerYard);
}

/** Animate the existing reconstruction; do not infer new landing or strike results. */
export function overheadReplayPosition(shot: CourseTwinReplayShot, progress: number) {
  const t = Math.max(0, Math.min(1, progress));
  const hasRoll = shot.rollProvenance === "reconstructed";
  const flightEnd = hasRoll ? 0.8 : 1;
  if (hasRoll && t >= flightEnd) {
    // Fallback while the terrain model is unavailable. A rolling ball
    // under constant resistance covers most of the distance early.
    const roll = (t - flightEnd) / (1 - flightEnd);
    return interpolate(shot.carryEnd, shot.totalEnd, roll * (2 - roll));
  }
  const path = shot.trajectory.length >= 2 ? shot.trajectory : [shot.start, shot.carryEnd];
  const cursor = (t / flightEnd) * (path.length - 1);
  const index = Math.min(path.length - 2, Math.floor(cursor));
  return interpolate(path[index], path[index + 1], cursor - index);
}

function interpolate(a: CourseTwinPoint, b: CourseTwinPoint, t: number): CourseTwinPoint {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function round(value: number) {
  return Number(value.toFixed(4));
}
