import type { CourseTwinFrame } from "./course-twin-camera";
import { BALL_RADIUS_M } from "./course-twin-contact";
import {
  sampleCourseTwinSimulation,
  type CourseTwinReplaySimulation,
  type CourseTwinSimulationResult,
  type CourseTwinVector3,
} from "./course-twin-physics";
import type { CourseTwinTerrainSampler } from "./course-twin-terrain";

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const ease = (u: number) => {
  const t = clamp(u, 0, 1);
  return t * t * (3 - 2 * t);
};

/** Use the solver's clock. Limit only unusually long traversals of a slope. */
export function courseTwinPlaybackMs(totalTimeS: number) {
  return clamp(totalTimeS * 1000, 250, 20000);
}

export function landingReplayStart(
  simulation: Pick<CourseTwinSimulationResult, "flightTimeS" | "totalTimeS">,
) {
  return Math.max(0, simulation.flightTimeS - 0.68) / Math.max(0.001, simulation.totalTimeS);
}

/** The physical mesh can be finer than the GPU terrain on a phone. Keep the
 * exact solver clearance above the visible putting surface near contact,
 * leaving flight at altitude and every physical result alone. */
export function drapeCourseTwinSimulation(
  simulation: CourseTwinReplaySimulation,
  ground: CourseTwinTerrainSampler,
  visibleGround: CourseTwinTerrainSampler,
): CourseTwinReplaySimulation {
  function lift(p: CourseTwinVector3) {
    const floor = ground(p.x, p.z);
    const gap = Math.max(0, p.y - floor - BALL_RADIUS_M);
    const visible = visibleGround(p.x, p.z);
    // Fade just the terrain difference. Rebuilding the full height from
    // clearance can introduce rounding drift even above the two-metre fade.
    const offset = (visible - floor) * (1 - ease(gap / 2));
    return { ...p, y: Math.max(visible + BALL_RADIUS_M, p.y + offset) };
  }
  return {
    ...simulation,
    carryPosition: lift(simulation.carryPosition),
    finalPosition: lift(simulation.finalPosition),
    frames: simulation.frames.map((f) => ({ ...f, position: lift(f.position) })),
  };
}

/**
 * A chase camera from behind the strike, then a greenside lens with enough
 * lead room to see the first skip. Pan across the path with a fixed heading,
 * even if backspin reverses the ball. No spring state, so a seek or a dropped
 * frame gives the same view as playing through from the beginning.
 */
export function frameCourseTwinBall(
  simulation: CourseTwinReplaySimulation,
  progress: number,
  frame: CourseTwinFrame,
  ground: CourseTwinTerrainSampler,
  pin?: readonly [number, number, number],
) {
  const { totalTimeS, flightTimeS, carryPosition: carry } = simulation;
  const t = clamp(progress, 0, 1) * totalTimeS;
  const at = (time: number) =>
    sampleCourseTwinSimulation(simulation, time / Math.max(totalTimeS, 0.0001))!.position;
  const ball = at(t);
  const { x: ux, z: uz } = simulation.input.direction;
  const before = flightTimeS - t;
  const clearX = Math.max(24, (frame.width - frame.left - frame.right) / 2);
  const clearY = Math.max(24, (frame.height - frame.top - frame.bottom) / 2);
  let x: number, y: number, z: number, fov: number;
  let target: CourseTwinVector3;
  if (before > 0.8 && flightTimeS > 1.52) {
    const chase = ease((t - 0.08) / 0.88);
    const lag = at(t - 0.48);
    const back = 4.5 + 3 * chase;
    const side = 0.85 + 1.9 * chase;
    x = lag.x - back * ux - side * uz;
    z = lag.z - back * uz + side * ux;
    const eye = ground(x, z) + 1.72;
    const lift = Math.max(0, ball.y - ground(ball.x, ball.z));
    y = Math.max(eye, eye + (ball.y + 3.5 + 0.28 * lift - eye) * chase);
    fov = 56 - 13 * chase;
    // Start low in the open canvas. Ease towards a glimpse of the fairway
    // under the ball as the camera catches up.
    const distance = Math.hypot(x - ball.x, y - ball.y, z - ball.z);
    const allowance = distance * (clearY / frame.height);
    target = { ...ball, y: ball.y + allowance * (0.92 - chase * 1.24) };
  } else {
    // A broad opening field captures descent. Tighten gradually to a low
    // tracking shot across the surface. The pan leads, then settles before
    // the ball comes to rest so the last few inches remain visible.
    const incoming = before > 0 ? Math.hypot(ball.x - carry.x, ball.z - carry.z) : 0;
    const after = Math.max(0, -before);
    const settling =
      1 - ease((after - 0.28) / Math.max(0.8, Math.min(4.3, (totalTimeS - flightTimeS) * 0.74)));
    const lift = Math.max(0, ball.y - ground(ball.x, ball.z) - BALL_RADIUS_M);
    const viewScale = clamp(770 / frame.height, 0.7, 1.45);
    const end = simulation.finalPosition;
    const run = Math.min(13, Math.hypot(carry.x - end.x, carry.z - end.z));
    const distance =
      (3.45 +
        settling * ((flightTimeS > 0 ? 3.1 : 0) + run * 0.21) +
        incoming * 0.48 +
        Math.max(0, before) * lift * 0.52) /
      viewScale;
    const dx = (pin?.[0] ?? 0) - simulation.finalPosition.x;
    const dz = (pin?.[2] ?? 0) - simulation.finalPosition.z;
    const leave = Math.hypot(dx, dz);
    // Use one stable viewing direction across the roll. When we are on a
    // green, place the cup to the side of the ball rather than losing it
    // behind a portrait crop or moving the camera around the pin.
    const nearPin = pin && leave > 0.12 && leave < 23;
    const turn = nearPin ? Math.atan2(dz * ux - dx * uz, dx * ux + dz * uz) : 0;
    const sign = turn > 0 ? 1 : -1;
    const shift = nearPin ? sign * clamp(0.6 / leave, 0.075, 0.42) : 0.55;
    const azimuth = Math.atan2(uz, ux) + (nearPin ? clamp(turn, -1.48, 1.48) : 0) - shift;
    const forwardX = Math.cos(azimuth),
      forwardZ = Math.sin(azimuth);
    const padX = (distance * clearX) / frame.height;
    const padY = (distance * clearY) / frame.height;
    const pan = ease((0.8 - before) / 0.65);
    // Let the ball travel across the picture. The pan is centred between
    // pitch mark and finish, yielding only when the ball approaches the
    // edge of the clear viewport. A reversing ball really reverses on screen.
    const mx = ((carry.x + end.x) * 0.5 - ball.x) * pan;
    const mz = ((carry.z + end.z) * 0.5 - ball.z) * pan;
    const across = mz * forwardX - mx * forwardZ;
    const along = mx * forwardX + mz * forwardZ;
    const side = padX * (0.31 * Math.tanh(across / (0.42 * padX)) + (nearPin ? sign * 0.085 : 0));
    const rise = padY * (0.225 + 0.19 * Math.tanh(along / (0.95 * padY)));
    const panX = ball.x - forwardZ * side;
    const panZ = ball.z + forwardX * side;
    x = panX - distance * forwardX;
    z = panZ - distance * forwardZ;
    const floor = ground(ball.x, ball.z);
    const height = distance * (0.16 + 0.052 * settling) + lift * 0.36 * ease(before / 0.44);
    y = Math.max(ground(x, z) + 0.53, floor + height);
    fov = clamp(34 + 9 * settling + Math.min(9, incoming), 32, 53);
    target = {
      x: panX,
      y: ball.y + clamp(rise - lift * 0.8, -padY * 0.45, padY * 0.43),
      z: panZ,
    };
  }
  // Keep the line of sight above a ridge on steep courses.
  for (let i = 1; i < 8; i++) {
    const u = i / 8;
    const floor = ground(x + (ball.x - x) * u, z + (ball.z - z) * u);
    y = Math.max(y, (floor + 0.025 - ball.y * u) / (1 - u));
  }
  return { position: { x, y, z }, target, fov };
}
