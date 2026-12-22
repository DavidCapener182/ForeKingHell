import type {
  CourseTwinPhysicsEnvironment,
  CourseTwinSimulationFrame,
  CourseTwinVector3,
} from "./course-twin-physics";
import type { CourseTwinSurface } from "./course-twin-surface";

type Vec = CourseTwinVector3;
export const GRAVITY = 9.80665;
export const BALL_RADIUS_M = 0.02135;
export const CUP_RADIUS_M = 0.054;
const GREEN_ROLLING_DECELERATION_MPS2 = 0.34;
const ROLL_DRAG = 0.023;

// Integrate v dv/ds = -(a + b v²) backwards on a level green. This sets
// putter launch pace only. The same solver decides break, capture and leave.
export function flatGreenSpeed(distanceM: number, terminalMps = 0) {
  const resistance = GREEN_ROLLING_DECELERATION_MPS2 / ROLL_DRAG;
  return Math.sqrt(
    (terminalMps ** 2 + resistance) * Math.exp(2 * ROLL_DRAG * Math.min(70, distanceM)) -
      resistance,
  );
}

// Effective turf parameters, not measured green speeds. The first impact
// compresses the turf. Later, shallower contacts dissipate much less energy.
type Turf = {
  rebound: number;
  retention: number;
  grip: number;
  spinRetention: number;
  deceleration: number;
};
const turfResponse: Record<Exclude<CourseTwinSurface, "water" | "out_of_bounds">, Turf> = {
  green: {
    rebound: 0.185,
    retention: 0.32,
    grip: 0.47,
    spinRetention: 0.77,
    deceleration: GREEN_ROLLING_DECELERATION_MPS2,
  },
  fairway: { rebound: 0.26, retention: 0.49, grip: 0.4, spinRetention: 0.39, deceleration: 0.79 },
  tee: { rebound: 0.25, retention: 0.48, grip: 0.39, spinRetention: 0.4, deceleration: 0.74 },
  rough: { rebound: 0.115, retention: 0.25, grip: 0.65, spinRetention: 0.17, deceleration: 2.25 },
  trees: { rebound: 0.1, retention: 0.21, grip: 0.64, spinRetention: 0.13, deceleration: 2.65 },
  bunker: { rebound: 0.045, retention: 0.12, grip: 0.82, spinRetention: 0.04, deceleration: 5.1 },
};

// Approximate the capture envelope at the near rim. Penner, The physics of
// putting, equations 23 and 30 (https://raypenner.com/golf-putting.pdf#page=8).
// Aim error uses the perpendicular miss distance, not distance to the pin.
export function courseTwinCaptureLimit(offsetM: number, uphillSine: number) {
  const centreLimit = 1.63 / Math.sqrt(1 - Math.max(-0.2, Math.min(0.2, uphillSine)));
  return centreLimit * Math.max(0, 1 - (offsetM / CUP_RADIUS_M) ** 2);
}

type ContactInput = {
  carry: Vec;
  velocity: Vec;
  spin: Vec; // World-space angular velocity in rad/s at touchdown.
  environment: CourseTwinPhysicsEnvironment;
  timeS: number;
  stepS?: number;
  frameIntervalS?: number;
  maxTimeS?: number;
  rolling?: boolean;
  cup?: Pick<Vec, "x" | "z">;
};

export function surfacePenalty(surface: CourseTwinSurface) {
  return surface === "water" || surface === "out_of_bounds" ? surface : null;
}

function slopeAt(
  surface: CourseTwinSurface,
  ground: CourseTwinPhysicsEnvironment["groundHeight"],
  x: number,
  z: number,
) {
  // Sample a patch, not one pixel of the elevation tile. Smooth DEM spikes on
  // approximate greens, but still let a genuine downslope pull the ball off.
  const r = surface === "green" ? 0.38 : 0.55;
  let dx = (ground(x + r, z) - ground(x - r, z)) / (2 * r);
  let dz = (ground(x, z + r) - ground(x, z - r)) / (2 * r);
  const limit = surface === "green" ? 0.085 : 0.28;
  const scale = Math.min(1, limit / (Math.hypot(dx, dz) || 1));
  dx *= scale;
  dz *= scale;
  const ny = 1 / Math.hypot(1, dx, dz);
  return { x: -dx * ny, y: ny, z: -dz * ny };
}

const zero = () => ({ x: 0, y: 0, z: 0 });

/**
 * Integrate from first contact. No requested finish or animation duration
 * enters the solver. Contact transfers linear and angular momentum, including
 * the possibility of checking and then spinning back on a receptive green.
 */
export function simulateCourseTwinContact({
  carry,
  velocity: incoming,
  spin,
  environment,
  timeS: startTime,
  stepS = 1 / 120,
  frameIntervalS = 1 / 60,
  maxTimeS = startTime + 25,
  rolling = false,
  cup,
}: ContactInput) {
  if (!(stepS > 0) || !(frameIntervalS > 0) || !Number.isFinite(maxTimeS))
    throw new RangeError("Contact must use a positive integration step and a finite time limit.");
  const { groundHeight, surfaceAt } = environment;
  let { x, y, z } = carry;
  let { x: vx, y: vy, z: vz } = incoming;
  let timeS = startTime;
  let surface = surfaceAt(x, z);
  let normal = slopeAt(surface, groundHeight, x, z);
  // Horizontal components of omega cross the radius to the contact patch.
  let spinX = BALL_RADIUS_M * (spin.z * normal.y - spin.y * normal.z);
  let spinZ = BALL_RADIUS_M * (spin.y * normal.x - spin.x * normal.y);
  let bounceCount = 0;
  let airborne = false;
  let holed = false;
  let crossingCup = false;
  let sliding = !rolling;
  let penalty = surfacePenalty(surface);
  const frames: CourseTwinSimulationFrame[] = [];
  let nextFrame = startTime;
  const record = (phase: CourseTwinSimulationFrame["phase"]) => {
    if (frames.length && timeS - frames[frames.length - 1].timeS < 1e-7) frames.pop();
    frames.push({
      timeS,
      position: { x, y, z },
      velocity: phase === "stopped" ? zero() : { x: vx, y: vy, z: vz },
      surface,
      phase,
    });
    nextFrame = timeS + frameIntervalS;
  };

  const collide = () => {
    if (surface === "water" || surface === "out_of_bounds") return;
    const turf = turfResponse[surface];
    normal = slopeAt(surface, groundHeight, x, z);
    const normalSpeed = Math.max(0, -(vx * normal.x + vy * normal.y + vz * normal.z));
    // Oblique shots skip. Steep shots leave more energy in a pitch mark.
    const tx = vx + normalSpeed * normal.x;
    const tz = vz + normalSpeed * normal.z;
    const steep = normalSpeed / (Math.hypot(tx, tz) + normalSpeed || 1);
    const first = bounceCount === 0;
    // A soft chip barely depresses the green. It keeps more horizontal
    // speed than a full wedge, whose steeper impact makes a deeper mark.
    const shallow = Math.max(0, Math.min(1, (18 - normalSpeed) / 14));
    const skip = surface === "green" ? 0.248 * shallow * shallow : 0;
    const retention = first
      ? Math.max(0.08, Math.min(0.79, turf.retention + skip + (0.45 - steep) * 0.36))
      : 0.83;
    const outgoing = normalSpeed * turf.rebound * (first ? 1 : 0.76);
    vx = tx * retention;
    vz = tz * retention;
    spinX *= first ? turf.spinRetention : 0.9;
    spinZ *= first ? turf.spinRetention : 0.9;
    const slipX = vx + spinX,
      slipZ = vz + spinZ;
    const slip = Math.hypot(slipX, slipZ);
    // I = 2/5 mr². An impulse of 2/7 of the slip speed reaches no-slip
    // rolling. Limit it by available grip, leaving spin for the next contact.
    const impulse = Math.min(
      (slip * 2) / 7,
      turf.grip * (normalSpeed + outgoing),
      first ? Math.hypot(vx, vz) * 0.55 : Infinity,
    );
    const jx = (impulse * slipX) / (slip || 1),
      jz = (impulse * slipZ) / (slip || 1);
    vx -= jx;
    vz -= jz;
    spinX -= 2.5 * jx;
    spinZ -= 2.5 * jz;
    vy = -(vx * normal.x + vz * normal.z) / normal.y;
    airborne = outgoing > 0.45 && bounceCount < 4;
    if (airborne) {
      vx += outgoing * normal.x;
      vy += outgoing * normal.y;
      vz += outgoing * normal.z;
      bounceCount++;
    }
    record(airborne ? "bounce" : "roll");
  };

  if (rolling) {
    vy = 0;
    record("roll");
  } else if (!penalty) collide();
  while (timeS < maxTimeS && !penalty) {
    const dt = Math.min(stepS, maxTimeS - timeS);
    if (dt < 1e-7) break;
    if (airborne) {
      const nextY = y + vy * dt - 0.5 * GRAVITY * dt * dt;
      const floor = groundHeight(x + vx * dt, z + vz * dt) + BALL_RADIUS_M;
      // Interpolate the time of a bounce between integration ticks. An
      // impact frame must exist even if the whole hop is shorter than 1/30 s.
      const gap = Math.max(0, y - groundHeight(x, z) - BALL_RADIUS_M);
      const hit = nextY <= floor;
      const elapsed = hit && gap > 1e-6 ? (dt * gap) / (gap + floor - nextY) : dt;
      x += vx * elapsed;
      z += vz * elapsed;
      y = hit ? groundHeight(x, z) + BALL_RADIUS_M : nextY;
      vy -= GRAVITY * elapsed;
      timeS += elapsed;
      surface = surfaceAt(x, z);
      if (hit) {
        penalty = surfacePenalty(surface);
        if (!penalty) collide();
      } else if (timeS + 1e-7 >= nextFrame) record("bounce");
      continue;
    }

    if (surface === "water" || surface === "out_of_bounds") break;
    const turf = turfResponse[surface];
    normal = slopeAt(surface, groundHeight, x, z);
    const oldX = vx,
      oldZ = vz;
    // Solid-sphere rolling acceleration, resolved on the local tangent plane.
    const gravity = GRAVITY * normal.y * (sliding ? 1 : 5 / 7);
    vx += gravity * normal.x * dt;
    vz += gravity * normal.z * dt;
    if (sliding) {
      const slipX = vx + spinX,
        slipZ = vz + spinZ;
      const slip = Math.hypot(slipX, slipZ);
      const grip = turf.grip * GRAVITY * dt;
      const factor = Math.min(2 / 7, grip / (slip || 1));
      vx -= slipX * factor;
      vz -= slipZ * factor;
      spinX -= 2.5 * slipX * factor;
      spinZ -= 2.5 * slipZ * factor;
      sliding = (slip * 2) / 7 > grip;
    }
    const speed = Math.hypot(vx, vz);
    const drag = (turf.deceleration + ROLL_DRAG * speed * speed) * dt;
    const factor = Math.max(0, 1 - drag / (speed || 1));
    vx *= factor;
    vz *= factor;
    const moveX = (oldX + vx) * dt * 0.5;
    const moveZ = (oldZ + vz) * dt * 0.5;
    if (cup) {
      const cx = cup.x - x,
        cz = cup.z - z;
      const travel = Math.hypot(moveX, moveZ);
      const ux = travel > 1e-9 ? moveX / travel : 0;
      const uz = travel > 1e-9 ? moveZ / travel : 0;
      const forward = cx * ux + cz * uz,
        offset = cx * uz - cz * ux;
      const halfChord = Math.sqrt(Math.max(0, CUP_RADIUS_M ** 2 - offset ** 2));
      const distanceToLip = forward - halfChord;

      // Evaluate a crossing just once, even when the step spans the cup.
      // A stop on the very edge can still drop in under gravity.
      if (speed < 0.015 && Math.hypot(cx, cz) < CUP_RADIUS_M) holed = true;
      if (!crossingCup && halfChord > 0 && forward >= 0 && distanceToLip <= travel) {
        const uphill = -(normal.x * ux + normal.z * uz);
        holed = speed <= courseTwinCaptureLimit(offset, uphill);
        crossingCup = !holed;
      }
      if (crossingCup && forward + halfChord <= travel) {
        crossingCup = false;
        // A putt travelling too fast to fall clips the far lip. Estimate
        // its vertical fall across the opening, then take energy out of the
        // component normal to that lip. Glancing misses deflect sideways.
        const crossingTime = (2 * halfChord) / Math.max(0.1, speed);
        const drop = Math.min(1, (0.5 * GRAVITY * crossingTime ** 2) / BALL_RADIUS_M);
        const r = Math.max(CUP_RADIUS_M, Math.abs(offset));
        const nx = (halfChord * ux - offset * uz) / r;
        const nz = (halfChord * uz + offset * ux) / r;
        const impulse = Math.max(0, vx * nx + vz * nz) * drop * 0.68;
        vx -= impulse * nx;
        vz -= impulse * nz;
      }
    }
    x = holed && cup ? cup.x : x + moveX;
    z = holed && cup ? cup.z : z + moveZ;
    const height = groundHeight(x, z) + BALL_RADIUS_M;
    vy = (height - y) / dt;
    y = height;
    timeS += dt;
    surface = surfaceAt(x, z);
    penalty = surfacePenalty(surface);
    if (holed) break;
    if (
      !sliding &&
      speed <= drag + 0.012 &&
      gravity * Math.hypot(normal.x, normal.z) <= turf.deceleration + 0.01
    )
      break;
    if (timeS + 1e-7 >= nextFrame) record("roll");
  }
  record("stopped");
  return {
    frames,
    holed,
    bounceCount,
    penalty,
    finalPosition: { x, y, z },
    finalSurface: surface,
    totalTimeS: timeS,
  };
}

/** Let a captured ball drop below the green while retaining the original
 * finish and time in the ledger. Used for both putts and holed approaches. */
export function courseTwinCupPlayback(result: {
  frames: CourseTwinSimulationFrame[];
  totalTimeS: number;
  holed: boolean;
}) {
  const frames = result.frames.slice();
  const last = frames.at(-1);
  const totalTimeS = result.totalTimeS + (result.holed ? 0.13 : 0);
  if (result.holed && last) {
    const incoming = frames.at(-2);
    if (incoming) {
      // The contact integrator reports the cup centre for scoring. Preserve
      // the entry side until the ball is below the plane of the green.
      const dx = incoming.position.x - last.position.x,
        dz = incoming.position.z - last.position.z;
      const fraction = Math.min(0.85, 0.03 / Math.max(0.001, Math.hypot(dx, dz)));
      frames[frames.length - 1] = {
        ...last,
        phase: "roll",
        position: {
          x: last.position.x + fraction * dx,
          y: last.position.y,
          z: last.position.z + fraction * dz,
        },
      };
    }
    frames.push({ ...last, timeS: totalTimeS });
  }

  return { frames, totalTimeS, cupEntryTimeS: result.holed ? result.totalTimeS : undefined };
}

/** Split an observed spin-back at the second contact. Stretching the
 * entire path to a finish behind the pitch mark would reverse the first
 * bounce in mid-air. Keep that hop and infer a residual spin at touchdown.
 * This is only a replay fit. No launch readings or scores change. */
function recordedCheck(
  contact: ReturnType<typeof simulateCourseTwinContact>,
  carry: Vec,
  finish: Vec,
  environment: CourseTwinPhysicsEnvironment,
) {
  const first = contact.frames[0];
  if (first?.phase !== "bounce" || first.surface !== "green") return null;
  const dx = finish.x - carry.x,
    dz = finish.z - carry.z;
  if (dx * first.velocity.x + dz * first.velocity.z >= -0.01) return null;
  const second = contact.frames.findIndex(
    (f, i) =>
      i > 0 &&
      f.position.y - environment.groundHeight(f.position.x, f.position.z) <= BALL_RADIUS_M + 1e-6,
  );
  if (second < 1) return null;
  const { timeS, position } = contact.frames[second];
  const surface = environment.surfaceAt(position.x, position.z);
  if (surface !== "green") return null;
  const x = position.x - finish.x,
    z = position.z - finish.z;
  const distance = Math.hypot(x, z);
  if (distance < 0.01) return null;
  const slip = Math.min(20, (flatGreenSpeed(distance) * 3.5) / turfResponse.green.spinRetention);
  const omega = slip / (distance * BALL_RADIUS_M);
  const residual = simulateCourseTwinContact({
    carry: position,
    timeS,
    velocity: zero(),
    spin: { x: -z * omega, y: 0, z: x * omega },
    environment,
  });
  const reverse = constrainRecordedContact(residual, position, finish, timeS, environment);
  return {
    ...reverse,
    frames: [...contact.frames.slice(0, second), ...reverse.frames],
    bounceCount: 1,
  };
}

// Replays have an observed or previously saved stopping point. Preserve the
// integrated timing, vertical hops, check and break, then distribute any
// horizontal residual by distance already travelled. No time-based easing.
export function constrainRecordedContact(
  contact: ReturnType<typeof simulateCourseTwinContact>,
  carry: Vec,
  finish: Vec,
  timeS: number,
  environment: CourseTwinPhysicsEnvironment,
): Omit<ReturnType<typeof simulateCourseTwinContact>, "holed"> {
  const { groundHeight, surfaceAt } = environment;
  const desired = Math.hypot(finish.x - carry.x, finish.z - carry.z);
  const dx = finish.x - contact.finalPosition.x,
    dz = finish.z - contact.finalPosition.z;
  if (
    Math.hypot(dx, dz) < 1e-7 &&
    contact.frames.every((f) => !surfacePenalty(surfaceAt(f.position.x, f.position.z)))
  )
    return contact;
  const check = recordedCheck(contact, carry, finish, environment);
  if (check) return check;
  const stops: CourseTwinSimulationFrame[] = [];
  const lengths: number[] = [0];
  for (let i = 1; i < contact.frames.length; i++) {
    const a = contact.frames[i - 1].position,
      b = contact.frames[i].position;
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const length = lengths.at(-1) ?? 0;
  const ratio = desired / Math.max(0.001, length);
  const timeScale = Math.max(0.45, Math.min(2.25, Math.sqrt(ratio)));
  const at = surfaceAt(carry.x, carry.z);
  let penalty = surfacePenalty(at);
  if (desired < 1e-7 || penalty) {
    stops.push({ timeS, position: carry, velocity: zero(), surface: at, phase: "stopped" });
  } else if (length < 0.06 || contact.frames.length < 3) {
    // An imported total with no usable impact speed (e.g. a putt) still
    // travels at a diminishing speed. Don't manufacture an airborne shot.
    const duration = Math.sqrt(
      (2 * desired) / (at === "green" ? GREEN_ROLLING_DECELERATION_MPS2 : 1.1),
    );
    const count = Math.min(1200, Math.ceil(duration * 60));
    for (let i = 0; i <= count; i++) {
      const t = i / count,
        distance = t * (2 - t);
      const x = carry.x + (finish.x - carry.x) * distance,
        z = carry.z + (finish.z - carry.z) * distance;
      const surface = surfaceAt(x, z);
      stops.push({
        timeS: timeS + t * duration,
        position: { x, y: groundHeight(x, z) + BALL_RADIUS_M, z },
        velocity: zero(),
        phase: "roll",
        surface,
      });
      penalty = surfacePenalty(surface);
      if (penalty) break;
    }
  } else {
    const keepShape = Math.min(1, ratio);
    for (const [i, item] of contact.frames.entries()) {
      const fraction = lengths[i] / length;
      const p = item.position;
      const x =
        carry.x +
        (finish.x - carry.x) * fraction +
        (p.x - carry.x - (contact.finalPosition.x - carry.x) * fraction) * keepShape;
      const z =
        carry.z +
        (finish.z - carry.z) * fraction +
        (p.z - carry.z - (contact.finalPosition.z - carry.z) * fraction) * keepShape;
      const height = Math.max(0, p.y - groundHeight(p.x, p.z) - BALL_RADIUS_M);
      const y = groundHeight(x, z) + BALL_RADIUS_M + height * Math.min(1, timeScale * timeScale);
      const surface = surfaceAt(x, z);
      stops.push({
        ...item,
        timeS: timeS + (item.timeS - timeS) * timeScale,
        position: { x, y, z },
        surface,
      });
      if (height < 0.002 && (penalty = surfacePenalty(surface))) break;
    }
  }
  const last = stops[stops.length - 1];
  last.phase = "stopped";
  last.velocity = zero();
  if (!penalty) last.position = { ...finish };
  const bounceCount = stops.reduce(
    (n, f, i) =>
      n +
      Number(
        f.phase === "bounce" && (i === 0 || (f.velocity.y > 0 && stops[i - 1].velocity.y <= 0)),
      ),
    0,
  );
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1],
      b = stops[i];
    const dt = Math.max(0.00001, b.timeS - a.timeS);
    a.velocity = {
      x: (b.position.x - a.position.x) / dt,
      y: (b.position.y - a.position.y) / dt,
      z: (b.position.z - a.position.z) / dt,
    };
  }
  return {
    frames: stops,
    finalPosition: last.position,
    finalSurface: last.surface,
    penalty,
    bounceCount,
    totalTimeS: last.timeS,
  };
}
