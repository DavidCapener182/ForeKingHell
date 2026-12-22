import {
  BALL_RADIUS_M,
  flatGreenSpeed,
  GRAVITY,
  simulateCourseTwinContact,
  constrainRecordedContact,
  courseTwinCupPlayback,
} from "./course-twin-contact";
import type { CourseTwinSurface } from "@/lib/course-twin-surface";
import type { CourseTwinReplayShot } from "@/lib/course-twin-contract";

export type CourseTwinVector3 = { x: number; y: number; z: number };
export type CourseTwinShotPhase = "flight" | "bounce" | "roll" | "stopped";

export type CourseTwinPhysicsEnvironment = {
  groundHeight: (x: number, z: number) => number;
  surfaceAt: (x: number, z: number) => CourseTwinSurface;
};

export type CourseTwinShotInput = {
  position: CourseTwinVector3;
  direction: { x: number; z: number };
  ballSpeedMps: number;
  launchAngleDeg: number;
  launchAzimuthDeg?: number;
  backSpinRpm: number;
  sideSpinRpm?: number;
  windMps?: CourseTwinVector3;
};

export type CourseTwinSimulationFrame = {
  timeS: number;
  position: CourseTwinVector3;
  velocity: CourseTwinVector3;
  phase: CourseTwinShotPhase;
  surface: CourseTwinSurface;
};

export type CourseTwinSimulationResult = {
  frames: CourseTwinSimulationFrame[];
  carryPosition: CourseTwinVector3;
  finalPosition: CourseTwinVector3;
  carryDistanceM: number;
  totalDistanceM: number;
  apexM: number;
  flightTimeS: number;
  totalTimeS: number;
  bounceCount: number;
  landingSurface: CourseTwinSurface;
  finalSurface: CourseTwinSurface;
  penalty: "water" | "out_of_bounds" | null;
};

export type CourseTwinReplaySimulation = CourseTwinSimulationResult & {
  /** Time at the rim, for a holed modelled shot or putt. */
  cupEntryTimeS?: number;
  input: CourseTwinShotInput;
  provenance: "physics-reconstructed" | "putting-contour-model";
};

const BALL_MASS_KG = 0.04593;
const AIR_DENSITY = 1.225;
const BALL_AREA_M2 = Math.PI * BALL_RADIUS_M * BALL_RADIUS_M;
const AERODYNAMIC_SCALE = (0.5 * AIR_DENSITY * BALL_AREA_M2) / BALL_MASS_KG;
const SPIN_DECAY_PER_SECOND = 0.035;

type FlightOptions = { stepS?: number; maxTimeS?: number; frameIntervalS?: number };
export function simulateCourseTwinShot(
  input: CourseTwinShotInput,
  environment: CourseTwinPhysicsEnvironment,
  options: FlightOptions = {},
): CourseTwinSimulationResult {
  const flight = integrateFlight(input, environment, options);
  const contact = simulateCourseTwinContact({
    carry: flight.carryPosition,
    velocity: flight.velocity,
    spin: flight.spin,
    environment,
    timeS: flight.flightTimeS,
    stepS: flight.stepS,
    frameIntervalS: flight.frameIntervalS,
    maxTimeS: flight.maxTimeS,
  });
  const start = flight.frames[0]?.position ?? input.position;
  return {
    ...contact,
    frames: [...flight.frames, ...contact.frames],
    carryPosition: flight.carryPosition,
    carryDistanceM: horizontalDistance(start, flight.carryPosition),
    totalDistanceM: horizontalDistance(start, contact.finalPosition),
    flightTimeS: flight.flightTimeS,
    apexM: flight.apexM,
    landingSurface: environment.surfaceAt(flight.carryPosition.x, flight.carryPosition.z),
  };
}

function integrateFlight(
  input: CourseTwinShotInput,
  environment: CourseTwinPhysicsEnvironment,
  options: FlightOptions = {},
) {
  validateShotInput(input);
  const stepS = clamp(options.stepS ?? 1 / 120, 1 / 500, 1 / 30);
  const maxTimeS = clamp(options.maxTimeS ?? 35, 1, 90);
  const frameIntervalS = Math.max(stepS, options.frameIntervalS ?? 1 / 30);
  const start = { ...input.position };
  const groundAtStart = environment.groundHeight(start.x, start.z);
  start.y = Math.max(start.y, groundAtStart + BALL_RADIUS_M);

  const baseDirection = normalize2d(input.direction.x, input.direction.z);
  const launchDirection = rotate2d(
    baseDirection.x,
    baseDirection.z,
    degreesToRadians(input.launchAzimuthDeg ?? 0),
  );
  const launchAngle = degreesToRadians(input.launchAngleDeg);
  const horizontalSpeed = input.ballSpeedMps * Math.cos(launchAngle);
  let velocity: CourseTwinVector3 = {
    x: launchDirection.x * horizontalSpeed,
    y: input.ballSpeedMps * Math.sin(launchAngle),
    z: launchDirection.z * horizontalSpeed,
  };
  let position = { ...start };
  let spin = initialSpinVector(launchDirection, input.backSpinRpm, input.sideSpinRpm ?? 0);
  const wind = input.windMps ?? { x: 0, y: 0, z: 0 };
  const frames: CourseTwinSimulationFrame[] = [];
  let timeS = 0;
  let nextFrameTimeS = 0;
  let apexM = position.y - groundAtStart;
  let clearance = start.y - groundAtStart - BALL_RADIUS_M;

  while (timeS < maxTimeS) {
    if (timeS + 1e-7 >= nextFrameTimeS) {
      frames.push(
        frame(timeS, position, velocity, "flight", environment.surfaceAt(position.x, position.z)),
      );
      nextFrameTimeS += frameIntervalS;
    }
    const air = subtract(velocity, wind);
    const speed = magnitude(air);
    const liftAxis = cross(spin, air);
    const perpendicularSpin = magnitude(liftAxis) / Math.max(0.01, speed);
    const spinRatio = Math.min(0.6, (perpendicularSpin * BALL_RADIUS_M) / Math.max(1, speed));
    // Bound lift at high spin and let it die away with airspeed. Linear
    // spin x velocity alone made short irons float as they slowed down.
    const lift = 0.33 * (1 - Math.exp(-7.4 * spinRatio));
    const drag = 0.218 + 0.18 * spinRatio + 0.032 * clamp((44 - speed) / 22, 0, 1);
    const acceleration = add(
      multiply(air, -AERODYNAMIC_SCALE * speed * drag),
      multiply(normalize(liftAxis), AERODYNAMIC_SCALE * speed * speed * lift),
    );
    acceleration.y -= GRAVITY;
    const dt = Math.min(stepS, maxTimeS - timeS);
    const next = add(position, multiply(add(velocity, multiply(acceleration, dt * 0.5)), dt));
    const height = environment.groundHeight(next.x, next.z);
    const gap = next.y - height - BALL_RADIUS_M;
    const hit = gap <= 0;
    const elapsed = hit && clearance > 0 ? (dt * clearance) / (clearance - gap) : dt;
    position = hit ? lerpVector(position, next, elapsed / dt) : next;
    velocity = add(velocity, multiply(acceleration, elapsed));
    spin = multiply(spin, Math.exp(-SPIN_DECAY_PER_SECOND * elapsed));
    timeS += elapsed;
    clearance = gap;
    if (hit) {
      position.y = environment.groundHeight(position.x, position.z) + BALL_RADIUS_M;
      break;
    }
    apexM = Math.max(apexM, position.y - height);
  }
  return {
    frames,
    carryPosition: position,
    flightTimeS: timeS,
    velocity,
    spin,
    apexM,
    stepS,
    maxTimeS,
    frameIntervalS,
  };
}

export function simulateCourseTwinReplayShot(
  shot: CourseTwinReplayShot,
  environment: CourseTwinPhysicsEnvironment,
  options: {
    windMps?: CourseTwinVector3;
    simulateRunout?: boolean;
    cup?: Pick<CourseTwinVector3, "x" | "z">;
  } = {},
): CourseTwinReplaySimulation {
  const start = terrainPosition(shot.start, environment);
  const carryTarget = terrainPosition(shot.carryEnd, environment);
  const totalTarget = terrainPosition(shot.totalEnd, environment);
  const carryVector = { x: carryTarget.x - start.x, z: carryTarget.z - start.z };
  const totalVector = { x: totalTarget.x - start.x, z: totalTarget.z - start.z };
  const targetVector = Math.hypot(carryVector.x, carryVector.z) > 0.05 ? carryVector : totalVector;
  const targetDirection =
    Math.hypot(targetVector.x, targetVector.z) > 0.05
      ? normalize2d(targetVector.x, targetVector.z)
      : { x: 1, z: 0 };
  const carryDistanceM = horizontalDistance(start, carryTarget);
  const launchAngleDeg = replayLaunchAngle(shot, carryDistanceM);
  const spinRate = shot.metrics.spinRate.value ?? fallbackSpinRate(shot.clubType);
  const spinAxisRadians = degreesToRadians(shot.metrics.spinAxis.value ?? 0);
  const input: CourseTwinShotInput = {
    position: start,
    direction: targetDirection,
    ballSpeedMps:
      shot.metrics.ballSpeedMph.value !== null
        ? clamp(shot.metrics.ballSpeedMph.value * 0.44704, 4, 110)
        : fallbackBallSpeed(carryDistanceM, launchAngleDeg),
    launchAngleDeg,
    launchAzimuthDeg: replayLaunchDirectionDeg(shot),
    backSpinRpm: clamp(Math.abs(spinRate * Math.cos(spinAxisRadians)), 150, 12_000),
    sideSpinRpm: clamp(spinRate * Math.sin(spinAxisRadians), -5_000, 5_000),
    windMps: options.windMps,
  };
  // Launch monitor readings constrain the carry, not the roll of a newly
  // played shot. Integrate in free air first: a hill on the unmapped raw
  // path must not truncate a shot that lands somewhere else on this hole.
  const rollOnly = carryDistanceM < 0.05 || /^(?:p[tu]|putt(?:er)?)$/i.test(shot.clubType.trim());
  const landing = rollOnly ? start : carryTarget;
  const landingSurface = environment.surfaceAt(landing.x, landing.z);
  const air = integrateFlight(
    { ...input, launchAngleDeg: Math.max(1, input.launchAngleDeg) },
    {
      groundHeight: () => start.y - BALL_RADIUS_M,
      surfaceAt: () => landingSurface,
    },
    { frameIntervalS: 1 / 60 },
  );
  const flight = rollOnly
    ? { frames: [], flightTimeS: 0, impact: { x: 0, y: 0, z: 0 }, apexM: 0 }
    : fitRecordedFlight(shot, air, start, landing, environment);
  const impact = rollOnly
    ? {
        x: targetDirection.x * flatGreenSpeed(horizontalDistance(start, totalTarget)),
        y: 0,
        z: targetDirection.z * flatGreenSpeed(horizontalDistance(start, totalTarget)),
      }
    : flight.impact;
  // A recorded shot is fitted to its finish after the integration. Check
  // water/OB against that mapped contact path, not a longer unconstrained one.
  const contactEnvironment =
    options.simulateRunout || landingSurface === "water" || landingSurface === "out_of_bounds"
      ? environment
      : {
          groundHeight: environment.groundHeight,
          surfaceAt(x: number, z: number) {
            const surface = environment.surfaceAt(x, z);
            return surface === "water" || surface === "out_of_bounds" ? landingSurface : surface;
          },
        };
  const free = simulateCourseTwinContact({
    carry: landing,
    velocity: impact,
    spin: air.spin,
    environment: contactEnvironment,
    timeS: flight.flightTimeS,
    rolling: rollOnly,
    cup: options.simulateRunout && !rollOnly ? options.cup : undefined,
  });
  const contact =
    options.simulateRunout && !rollOnly
      ? free
      : constrainRecordedContact(free, landing, totalTarget, flight.flightTimeS, environment);
  const drop = free.holed ? courseTwinCupPlayback(free) : null;
  return {
    ...contact,
    ...(drop ? { cupEntryTimeS: drop.cupEntryTimeS, totalTimeS: drop.totalTimeS } : {}),
    frames: [...flight.frames, ...(drop?.frames ?? contact.frames)],
    carryPosition: landing,
    carryDistanceM: rollOnly ? 0 : carryDistanceM,
    totalDistanceM: horizontalDistance(start, contact.finalPosition),
    apexM: flight.apexM,
    flightTimeS: flight.flightTimeS,
    landingSurface,
    input,
    provenance: "physics-reconstructed",
  };
}

/** Fit the free-air solution to the saved carry. Using travelled distance
 * preserves drag and the late bend from spin instead of pacing the shot at
 * constant horizontal speed. Derive touchdown velocity from the fitted path.
 */
function fitRecordedFlight(
  shot: CourseTwinReplayShot,
  air: ReturnType<typeof integrateFlight>,
  start: CourseTwinVector3,
  end: CourseTwinVector3,
  environment: CourseTwinPhysicsEnvironment,
) {
  const length = horizontalDistance(start, end);
  const rawLength = Math.max(0.0001, horizontalDistance(start, air.carryPosition));
  const along = normalize2d(end.x - start.x, end.z - start.z);
  const rawAlong = {
    x: (air.carryPosition.x - start.x) / rawLength,
    z: (air.carryPosition.z - start.z) / rawLength,
  };
  const yaw = shot.metrics.launchDirectionDeg;
  const measuredAngle =
    yaw?.value != null ? degreesToRadians(replayLaunchDirectionDeg(shot)) : null;
  const v = air.frames[0].velocity;
  const rawTangent =
    (v.z * rawAlong.x - v.x * rawAlong.z) / Math.max(1, v.x * rawAlong.x + v.z * rawAlong.z);
  const correction =
    measuredAngle === null ? 0 : clamp(Math.tan(measuredAngle) - rawTangent, -0.52, 0.52);
  const measuredApex =
    shot.metrics.apexFt.provenance === "measured" ? shot.metrics.apexFt.value : null;
  const rawPeak = Math.max(0.0001, air.apexM - BALL_RADIUS_M);
  const peak =
    measuredApex !== null && measuredApex >= 0
      ? Math.min(100, measuredApex * 0.3048)
      : clamp((rawPeak * length) / rawLength, 0.02, Math.min(62, length * 0.65));
  const duration = clamp(
    air.flightTimeS * Math.sqrt(peak / rawPeak),
    Math.max(0.13, length / 74),
    14,
  );
  const frames: CourseTwinSimulationFrame[] = [];
  let apexM = 0;
  let previous = 0;
  let raised = false;
  for (const source of air.frames) {
    const x = source.position.x - start.x,
      z = source.position.z - start.z;
    const u = clamp((x * rawAlong.x + z * rawAlong.z) / rawLength, previous, 1);
    previous = u;
    const lateral = (z * rawAlong.x - x * rawAlong.z) / rawLength + correction * u * (1 - u);
    const point = {
      x: start.x + length * (u * along.x - lateral * along.z),
      y:
        start.y +
        (end.y - start.y) * u +
        (Math.max(0, source.position.y - start.y) * peak) / rawPeak,
      z: start.z + length * (u * along.z + lateral * along.x),
    };
    const ground = environment.groundHeight(point.x, point.z);
    if (point.y < ground + BALL_RADIUS_M - 1e-4) raised = true;
    point.y = Math.max(ground + BALL_RADIUS_M, point.y);
    apexM = Math.max(apexM, point.y - ground);
    frames.push(
      frame(
        (source.timeS / air.flightTimeS) * duration,
        point,
        source.velocity,
        "flight",
        environment.surfaceAt(point.x, point.z),
      ),
    );
  }
  if (raised) {
    // Coarse terrain can poke through an otherwise smooth recorded arc.
    // Relax a small neighbourhood up to a smooth envelope, keeping both ends
    // fixed. This does not flatten the subsequent bounce or break.
    for (let pass = 0; pass < 24; pass++) {
      let largest = 0;
      for (let i = 1; i < frames.length; i++) {
        const a = frames[i - 1],
          b = frames[i],
          c = frames[i + 1];
        const t = (b.timeS - a.timeS) / ((c?.timeS ?? duration) - a.timeS);
        const dy = interpolate(a.position.y, c?.position.y ?? end.y, t) - b.position.y;
        if (dy > 0) {
          b.position.y += dy;
          largest = Math.max(largest, dy);
        }
      }
      if (largest < 0.001) break;
    }
  }
  for (let i = 0; i < frames.length; i++) {
    const a = frames[i],
      b = frames[i + 1];
    const dt = (b?.timeS ?? duration) - a.timeS;
    if (dt > 1e-6) a.velocity = multiply(subtract(b?.position ?? end, a.position), 1 / dt);
  }
  // Average over the final few centimetres of flight for numerical stability.
  const approach = frames[Math.max(0, frames.length - 3)];
  const impact = multiply(
    subtract(end, approach.position),
    1 / Math.max(0.001, duration - approach.timeS),
  );
  return { frames, flightTimeS: duration, impact, apexM };
}

export function sampleCourseTwinSimulation(
  simulation: Pick<CourseTwinSimulationResult, "frames" | "totalTimeS">,
  progress: number,
) {
  const frames = simulation.frames;
  if (frames.length === 0) return null;
  const timeS = clamp(progress, 0, 1) * simulation.totalTimeS;
  if (timeS <= 0) return frames[0];
  if (timeS >= frames[frames.length - 1].timeS) return frames[frames.length - 1];
  let rightIndex = frames.length - 1;
  let low = 1;
  while (low < rightIndex) {
    const mid = (low + rightIndex) >>> 1;
    if (frames[mid].timeS < timeS) low = mid + 1;
    else rightIndex = mid;
  }
  const left = frames[rightIndex - 1];
  const right = frames[rightIndex];
  const duration = Math.max(Number.EPSILON, right.timeS - left.timeS);
  const ratio = clamp((timeS - left.timeS) / duration, 0, 1);
  return {
    timeS,
    position: lerpVector(left.position, right.position, ratio),
    velocity: lerpVector(left.velocity, right.velocity, ratio),
    phase: ratio < 0.5 ? left.phase : right.phase,
    surface: ratio < 0.5 ? left.surface : right.surface,
  } satisfies CourseTwinSimulationFrame;
}

function terrainPosition(
  point: readonly [number, number, number],
  environment: CourseTwinPhysicsEnvironment,
): CourseTwinVector3 {
  return {
    x: point[0],
    y: environment.groundHeight(point[0], point[2]) + BALL_RADIUS_M,
    z: point[2],
  };
}

function replayLaunchAngle(shot: CourseTwinReplayShot, carryDistanceM: number) {
  if (shot.metrics.launchAngleDeg.value !== null) {
    return clamp(shot.metrics.launchAngleDeg.value, -5, 60);
  }
  const apexM =
    shot.metrics.apexFt.value !== null
      ? Math.max(0.1, shot.metrics.apexFt.value * 0.3048)
      : Math.min(22, Math.max(0.1, carryDistanceM * 0.09));
  return clamp((Math.atan((4 * apexM) / Math.max(1, carryDistanceM)) * 180) / Math.PI, 4, 45);
}

function replayLaunchDirectionDeg(shot: CourseTwinReplayShot) {
  const measured = shot.metrics.launchDirectionDeg?.value;
  if (measured !== null && measured !== undefined) {
    // Imported launch is relative to the original aim. Generated shots
    // already store the angle from the carry chord.
    const bearing =
      shot.metrics.launchDirectionDeg?.provenance === "measured"
        ? (Math.atan2(
            shot.metrics.sideCarryYd.value ?? 0,
            Math.max(0.1, shot.metrics.carryYd.value ?? 0),
          ) *
            180) /
          Math.PI
        : 0;
    return clamp(measured - bearing, -35, 35);
  }
  return clamp(-(shot.metrics.spinAxis.value ?? 0) * 0.32, -6, 6);
}

function fallbackBallSpeed(carryDistanceM: number, launchAngleDeg: number) {
  const launchAngle = degreesToRadians(launchAngleDeg);
  const ballisticSpeed = Math.sqrt(
    (Math.max(1, carryDistanceM) * GRAVITY) / Math.max(0.12, Math.sin(2 * launchAngle)),
  );
  return clamp(ballisticSpeed * 1.04, 2, 92);
}

function fallbackSpinRate(clubType: string) {
  const club = clubType.toLowerCase();
  if (club.includes("driver")) return 2_400;
  if (club.includes("wood") || club.includes("hybrid")) return 3_400;
  if (/^(pw|aw|gw|sw|lw)$/.test(club) || club.includes("wedge")) return 8_200;
  if (/^[1-9]i$/.test(club) || club.includes("iron")) return 5_400;
  if (club.includes("putter")) return 150;
  return 4_200;
}

function lerpVector(
  left: CourseTwinVector3,
  right: CourseTwinVector3,
  ratio: number,
): CourseTwinVector3 {
  return {
    x: left.x + (right.x - left.x) * ratio,
    y: left.y + (right.y - left.y) * ratio,
    z: left.z + (right.z - left.z) * ratio,
  };
}

function frame(
  timeS: number,
  position: CourseTwinVector3,
  velocity: CourseTwinVector3,
  phase: CourseTwinShotPhase,
  surface: CourseTwinSurface,
): CourseTwinSimulationFrame {
  return { timeS, position: { ...position }, velocity: { ...velocity }, phase, surface };
}

function initialSpinVector(
  direction: { x: number; z: number },
  backSpinRpm: number,
  sideSpinRpm: number,
) {
  const rpmToRadiansPerSecond = (2 * Math.PI) / 60;
  const backSpin = backSpinRpm * rpmToRadiansPerSecond;
  const sideSpin = sideSpinRpm * rpmToRadiansPerSecond;
  return {
    x: -direction.z * backSpin,
    y: -sideSpin,
    z: direction.x * backSpin,
  };
}

function validateShotInput(input: CourseTwinShotInput) {
  const values = [
    input.position.x,
    input.position.y,
    input.position.z,
    input.direction.x,
    input.direction.z,
    input.ballSpeedMps,
    input.launchAngleDeg,
    input.backSpinRpm,
    input.sideSpinRpm ?? 0,
    input.windMps?.x ?? 0,
    input.windMps?.y ?? 0,
    input.windMps?.z ?? 0,
  ];
  if (!values.every(Number.isFinite)) throw new Error("Course Twin shot input must be finite.");
  if (input.ballSpeedMps <= 0 || input.ballSpeedMps > 110) {
    throw new Error("Ball speed must be between 0 and 110 m/s.");
  }
  if (input.launchAngleDeg < -10 || input.launchAngleDeg > 70) {
    throw new Error("Launch angle is outside the supported range.");
  }
  if (Math.hypot(input.direction.x, input.direction.z) < 0.0001) {
    throw new Error("Shot direction must have a horizontal magnitude.");
  }
}

function horizontalDistance(left: CourseTwinVector3, right: CourseTwinVector3) {
  return Math.hypot(right.x - left.x, right.z - left.z);
}

function rotate2d(x: number, z: number, radians: number) {
  return {
    x: x * Math.cos(radians) - z * Math.sin(radians),
    z: x * Math.sin(radians) + z * Math.cos(radians),
  };
}

function normalize2d(x: number, z: number) {
  const length = Math.hypot(x, z);
  return { x: x / length, z: z / length };
}

function add(left: CourseTwinVector3, right: CourseTwinVector3): CourseTwinVector3 {
  return { x: left.x + right.x, y: left.y + right.y, z: left.z + right.z };
}

function subtract(left: CourseTwinVector3, right: CourseTwinVector3): CourseTwinVector3 {
  return { x: left.x - right.x, y: left.y - right.y, z: left.z - right.z };
}

function multiply(vector: CourseTwinVector3, scalar: number): CourseTwinVector3 {
  return { x: vector.x * scalar, y: vector.y * scalar, z: vector.z * scalar };
}

function cross(left: CourseTwinVector3, right: CourseTwinVector3): CourseTwinVector3 {
  return {
    x: left.y * right.z - left.z * right.y,
    y: left.z * right.x - left.x * right.z,
    z: left.x * right.y - left.y * right.x,
  };
}

function magnitude(vector: CourseTwinVector3) {
  return Math.hypot(vector.x, vector.y, vector.z);
}

function normalize(vector: CourseTwinVector3) {
  const length = magnitude(vector) || 1;
  return multiply(vector, 1 / length);
}

function degreesToRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function interpolate(start: number, end: number, progress: number) {
  return start + (end - start) * progress;
}
