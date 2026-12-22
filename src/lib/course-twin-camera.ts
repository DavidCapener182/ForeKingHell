import type { CourseTwinPoint } from "./course-twin-contract";

/** Keep both the ball and cup in the clear part of the screen while the
 * player adjusts the start line. Looking at the cup keeps the view steady.
 * A short tap-in needs a lower eye and much shorter working distance. */
export function frameCourseTwinPutt(
  start: CourseTwinPoint,
  cup: CourseTwinPoint,
  frame: CourseTwinFrame,
  ground: (x: number, z: number) => number,
) {
  const dx = cup[0] - start[0],
    dz = cup[2] - start[2];
  const length = Math.hypot(dx, dz);
  const ux = length ? dx / length : 0,
    uz = length ? dz / length : -1;
  const fov = 41;
  const focal = frame.height / (2 * Math.tan((fov * Math.PI) / 360));
  const halfAngle = Math.atan(
    (Math.max(55, frame.height - frame.top - frame.bottom) * 0.35) / focal,
  );
  let behind = Math.min(2.1, 0.83 + length * 0.075);
  const eye = Math.min(1.65, 0.91 + length * 0.13);
  let position: CourseTwinPoint = start,
    tilt = 0;
  for (let attempt = 0; attempt < 20; attempt++) {
    const x = start[0] - ux * behind,
      z = start[2] - uz * behind;
    const y = Math.max(start[1] + eye, ground(x, z) + 0.69);
    position = [x, y, z];
    const ballAngle = Math.atan2(start[1] + 0.02135 - y, behind);
    const cupAngle = Math.atan2(cup[1] - y, behind + length);
    tilt = (cupAngle + ballAngle) / 2;
    if (Math.abs(tilt - ballAngle) < halfAngle || attempt === 19) break;
    behind *= 1.14;
  }
  const depth = Math.max(2.5, behind + Math.min(length * 0.5, 4));
  const target: CourseTwinPoint = [
    position[0] + ux * depth,
    position[1] + Math.tan(tilt) * depth,
    position[2] + uz * depth,
  ];
  return { position, target, distance: depth / Math.cos(tilt), fov };
}

export type CourseTwinCameraView = "broadcast" | "golfer" | "aerial";

export type CourseTwinFrame = {
  width: number;
  height: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
};

/** Fit the whole route inside the clear part of the canvas, including bends and elevation.
 * Positive Z runs south. The camera looks down the hole from behind the tee.
 */
export function frameCourseTwinHole(
  start: CourseTwinPoint,
  end: CourseTwinPoint,
  route: CourseTwinPoint[],
  frame: CourseTwinFrame,
  view: Exclude<CourseTwinCameraView, "golfer"> = "aerial",
  ground?: (x: number, z: number) => number,
) {
  const dx = end[0] - start[0];
  const dz = end[2] - start[2];
  const length = Math.hypot(dx, dz);
  const ux = length ? dx / length : 0;
  const uz = length ? dz / length : -1;
  const fov = 48;
  const focal = frame.height / (2 * Math.tan((fov * Math.PI) / 360));
  const halfHeight = Math.max(30, (frame.height - frame.top - frame.bottom) / 2);
  const halfWidth = Math.max(30, (frame.width - frame.left - frame.right) / 2);
  // Put the broadcast focus close to the tee. The corresponding pitch
  // keeps the green just below the skyline at every viewport aspect ratio.
  const openingAngle =
    view === "broadcast"
      ? Math.atan(halfHeight / (focal * 0.82))
      : (Math.PI / 180) * (frame.width < frame.height ? 55 : 44);
  const fit = (angle: number) => {
    const rise = Math.sin(angle);
    const run = Math.cos(angle);
    // The near half of a tilted fairway occupies more pixels per metre.
    const focus = 0.5 - (halfHeight * run) / (2 * focal * rise);
    const target: CourseTwinPoint = [
      start[0] + dx * focus,
      start[1] + (end[1] - start[1]) * focus,
      start[2] + dz * focus,
    ];
    let distance = 38;
    for (const point of [start, end, ...route]) {
      const x = point[0] - target[0];
      const y = point[1] - target[1];
      const z = point[2] - target[2];
      const along = x * ux + z * uz;
      const across = z * ux - x * uz;
      const up = along * rise + y * run;
      const depth = along * run - y * rise;
      distance = Math.max(
        distance,
        (Math.abs(up) * focal) / halfHeight - depth,
        (Math.abs(across) * focal) / halfWidth - depth,
      );
    }
    const position: CourseTwinPoint = [
      target[0] - distance * run * ux,
      target[1] + distance * rise,
      target[2] - distance * run * uz,
    ];
    return { position, target, distance, fov };
  };
  let shot = fit(openingAngle);
  if (!ground) return shot;
  // A ridge behind the tee can cover the entire fairway even when both
  // markers project inside the frame. Pitch up only as far as needed to see
  // over that ridge. Refit the course at each elevation to retain the margins.
  const clears = (point: CourseTwinPoint) => {
    const [x, y, z] = shot.position;
    const steps = Math.min(128, Math.max(4, Math.ceil(Math.hypot(point[0] - x, point[2] - z) / 3)));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const surface = ground(x + (point[0] - x) * t, z + (point[2] - z) * t);
      if (y + (point[1] - y) * t < surface + (1 - t) * 2) return false;
    }
    return true;
  };
  for (let angle = openingAngle; angle < 1.25 && (!clears(start) || !clears(end));) {
    angle = Math.min(1.25, angle + 0.105);
    shot = fit(angle);
  }
  return shot;
}

export type CourseTwinLens = {
  fov: number;
  behindDistance: number;
  lateralDistance: number;
  eyeHeight: number;
};

/** Fit the ball and the downrange sight line between real controls, including
 * raised greens. The eye stays above the ground behind the tee on downhill lies. */
export function frameCourseTwinGolfer(
  start: CourseTwinPoint,
  end: CourseTwinPoint,
  frame: CourseTwinFrame,
  lens: CourseTwinLens,
  ground: (x: number, z: number) => number,
) {
  const dx = end[0] - start[0],
    dz = end[2] - start[2];
  const distance = Math.hypot(dx, dz);
  const ux = distance ? dx / distance : 0,
    uz = distance ? dz / distance : -1;
  const focal = frame.height / (2 * Math.tan((lens.fov * Math.PI) / 360));
  const usable = Math.max(64, frame.height - frame.top - frame.bottom);
  const roomBelow = Math.atan((usable * 0.395) / focal);
  const roomAbove = Math.atan((usable * 0.32) / focal);
  const side = lens.lateralDistance;
  let behind = Math.max(
    lens.behindDistance,
    (side * focal) / Math.max(32, (frame.width - frame.left - frame.right) * 0.35),
  );
  let position: CourseTwinPoint = start;
  let tilt = 0;
  for (let attempt = 0; attempt < 10; attempt++) {
    const x = start[0] - behind * ux - side * uz,
      z = start[2] - behind * uz + side * ux;
    const y = Math.max(start[1] + lens.eyeHeight, ground(x, z) + 1.2);
    position = [x, y, z];
    const ballAngle = Math.atan2(start[1] + 0.1 - y, behind);
    const farAngle = Math.atan2(end[1] + 0.6 - y, distance + behind);
    tilt = Math.min(0.12, ballAngle + roomBelow);
    if (tilt + roomAbove >= farAngle) break;
    if (attempt < 9) behind *= 1.16;
  }
  const focus = Math.max(24, Math.min(distance * 0.62, 85));
  const forward = behind + focus;
  const target: CourseTwinPoint = [
    start[0] + ux * focus,
    position[1] + Math.tan(tilt) * forward,
    start[2] + uz * focus,
  ];
  return {
    position,
    target,
    distance: Math.hypot(forward, target[1] - position[1], side),
    fov: lens.fov,
  };
}
