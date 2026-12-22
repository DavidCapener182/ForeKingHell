import {
  BALL_RADIUS_M,
  courseTwinCupPlayback,
  flatGreenSpeed,
  simulateCourseTwinContact,
  surfacePenalty,
} from "./course-twin-contact";
import type { CourseTwinSurface } from "@/lib/course-twin-surface";
import type { CourseTwinPoint, CourseTwinReplayShot } from "@/lib/course-twin-contract";
import type { CourseTwinReplaySimulation } from "@/lib/course-twin-physics";

export type CourseTwinPuttVector = { x: number; y: number; z: number };

export type CourseTwinPuttInput = {
  start: CourseTwinPuttVector;
  hole: CourseTwinPuttVector;
  aimOffsetDeg: number;
  pacePercent: number;
};

export type CourseTwinPuttingEnvironment = {
  groundHeight: (x: number, z: number) => number;
  surfaceAt: (x: number, z: number) => CourseTwinSurface;
};

export type CourseTwinPuttFrame = {
  timeS: number;
  position: CourseTwinPuttVector;
  velocity: CourseTwinPuttVector;
  phase: "roll" | "stopped";
  surface: CourseTwinSurface;
};

export type CourseTwinPuttResult = {
  input: CourseTwinPuttInput;
  frames: CourseTwinPuttFrame[];
  finalPosition: CourseTwinPuttVector;
  holed: boolean;
  totalDistanceM: number;
  remainingDistanceM: number;
  totalTimeS: number;
  finalSurface: CourseTwinSurface;
  provenance: "survey-contour-model";
};

/** Summarise the crossfall over the intended putt, on the same mesh as the
 * rolling solver. A positive sideways grade rises to the golfer's right. */
export function readCourseTwinGreen(
  start: CourseTwinPoint,
  cup: CourseTwinPoint,
  ground: (x: number, z: number) => number,
) {
  const dx = cup[0] - start[0],
    dz = cup[2] - start[2],
    length = Math.hypot(dx, dz);
  if (length < 0.05) return { riseCm: 0, breakDirection: "straight" as const };
  const sx = (-dz / length) * 0.25,
    sz = (dx / length) * 0.25;
  const samples = 12;
  let sum = 0,
    changing = false;
  let direction = 0;
  for (let i = 0; i < samples; i++) {
    const t = (i + 0.5) / samples;
    const x = start[0] + dx * t,
      z = start[2] + dz * t;
    const grade = (ground(x + sx, z + sz) - ground(x - sx, z - sz)) / 0.5;
    if (Math.abs(grade) > 0.005) {
      if (direction * grade < 0) changing = true;
      direction = Math.sign(grade);
    }
    sum += grade;
  }
  const crossfall = sum / samples;
  const breakDirection = changing
    ? "mixed"
    : Math.abs(crossfall) < 0.003
      ? "straight"
      : crossfall > 0
        ? "left"
        : "right";
  return {
    riseCm: Math.round((ground(cup[0], cup[2]) - ground(start[0], start[2])) * 100),
    breakDirection,
  };
}

export function simulateCourseTwinPutt(
  input: CourseTwinPuttInput,
  environment: CourseTwinPuttingEnvironment,
  options: { stepS?: number; maxTimeS?: number; frameIntervalS?: number } = {},
): CourseTwinPuttResult {
  validatePuttInput(input);
  const stepS = clamp(options.stepS ?? 1 / 120, 1 / 500, 1 / 30);
  const maxTimeS = clamp(options.maxTimeS ?? 25, 1, 60);
  const frameIntervalS = Math.max(stepS, options.frameIntervalS ?? 1 / 30);
  const targetDirection = normalise2d(input.hole.x - input.start.x, input.hole.z - input.start.z);
  const direction = rotate2d(
    targetDirection.x,
    targetDirection.z,
    (input.aimOffsetDeg * Math.PI) / 180,
  );
  const targetDistanceM = Math.hypot(input.hole.x - input.start.x, input.hole.z - input.start.z);
  const launchSpeedMps = flatGreenSpeed(targetDistanceM, 0.42) * (input.pacePercent / 100);
  const contact = simulateCourseTwinContact({
    carry: {
      ...input.start,
      y: environment.groundHeight(input.start.x, input.start.z) + BALL_RADIUS_M,
    },
    velocity: { x: direction.x * launchSpeedMps, y: 0, z: direction.z * launchSpeedMps },
    spin: { x: 0, y: 0, z: 0 },
    environment,
    cup: input.hole,
    rolling: true,
    timeS: 0,
    stepS,
    frameIntervalS,
    maxTimeS,
  });
  const frames = contact.frames as CourseTwinPuttFrame[]; // Rolling contacts cannot become airborne.
  const totalDistanceM = frames.reduce((total, frame, i) => {
    if (!i) return 0;
    const previous = frames[i - 1].position;
    return total + Math.hypot(frame.position.x - previous.x, frame.position.z - previous.z);
  }, 0);
  const { finalPosition, holed, finalSurface, totalTimeS } = contact;
  return {
    input: { ...input, start: { ...input.start }, hole: { ...input.hole } },
    frames,
    finalPosition,
    holed,
    totalDistanceM,
    finalSurface,
    totalTimeS,
    remainingDistanceM: holed
      ? 0
      : Math.hypot(input.hole.x - finalPosition.x, input.hole.z - finalPosition.z),
    provenance: "survey-contour-model",
  };
}

export function buildCourseTwinPuttEventPayload({
  holeNumber,
  puttNumber,
  result,
}: {
  holeNumber: number;
  puttNumber: number;
  result: CourseTwinPuttResult;
}) {
  return {
    holeNumber,
    puttNumber,
    source: "modelled" as const,
    start: vectorToPosition(result.input.start),
    end: vectorToPosition(result.finalPosition),
    distanceM: result.totalDistanceM,
    remainingDistanceM: result.remainingDistanceM,
    aimOffsetDeg: result.input.aimOffsetDeg,
    pacePercent: result.input.pacePercent,
    holed: result.holed,
    ...(surfacePenalty(result.finalSurface)
      ? { penalty: surfacePenalty(result.finalSurface)! }
      : {}),
  };
}

export function buildCourseTwinPuttReplay({
  id,
  holeNumber,
  puttNumber,
  result,
}: {
  id: string;
  holeNumber: number;
  puttNumber: number;
  result: CourseTwinPuttResult;
}): { shot: CourseTwinReplayShot; simulation: CourseTwinReplaySimulation } {
  const start = vectorToPosition(result.input.start);
  const end = vectorToPosition(result.finalPosition);
  const totalYd = result.totalDistanceM / 0.9144;
  const firstVelocity = result.frames[0]?.velocity ?? { x: 0, y: 0, z: 0 };
  const firstSpeed = Math.hypot(firstVelocity.x, firstVelocity.z);
  const direction = normalise2d(
    result.input.hole.x - result.input.start.x,
    result.input.hole.z - result.input.start.z,
  );
  const { frames, totalTimeS, cupEntryTimeS } = courseTwinCupPlayback(result);
  const shot: CourseTwinReplayShot = {
    id,
    holeNumber,
    holeShotNumber: puttNumber,
    clubType: "putter",
    start,
    carryEnd: start,
    totalEnd: end,
    trajectory: result.frames.map((puttFrame) => vectorToPosition(puttFrame.position)),
    metrics: {
      carryYd: { value: 0, provenance: "derived" },
      totalYd: { value: totalYd, provenance: "derived" },
      sideCarryYd: { value: null, provenance: "unavailable" },
      apexFt: { value: 0, provenance: "derived" },
      ballSpeedMph: { value: firstSpeed * 2.236_936, provenance: "derived" },
      launchAngleDeg: { value: 0, provenance: "derived" },
      spinRate: { value: null, provenance: "unavailable" },
      spinAxis: { value: null, provenance: "unavailable" },
    },
    placementProvenance: "derived",
    trajectoryProvenance: "reconstructed",
    rollProvenance: "reconstructed",
  };
  return {
    shot,
    simulation: {
      input: {
        position: { ...result.input.start },
        direction,
        ballSpeedMps: firstSpeed,
        launchAngleDeg: 0,
        backSpinRpm: 0,
      },
      frames,
      ...(cupEntryTimeS !== undefined ? { cupEntryTimeS } : {}),
      carryPosition: { ...result.input.start },
      finalPosition: { ...result.finalPosition },
      carryDistanceM: 0,
      totalDistanceM: result.totalDistanceM,
      apexM: 0,
      flightTimeS: 0,
      totalTimeS,
      bounceCount: 0,
      landingSurface: "green",
      finalSurface: result.finalSurface,
      penalty: surfacePenalty(result.finalSurface),
      provenance: "putting-contour-model",
    },
  };
}

export function sampleCourseTwinPutt(result: CourseTwinPuttResult, progress: number) {
  if (!result.frames.length) return null;
  const targetTime = clamp(progress, 0, 1) * result.totalTimeS;
  const rightIndex = result.frames.findIndex((candidate) => candidate.timeS >= targetTime);
  if (rightIndex <= 0) return result.frames[0];
  const right = result.frames[rightIndex];
  const left = result.frames[rightIndex - 1];
  const span = Math.max(Number.EPSILON, right.timeS - left.timeS);
  const amount = (targetTime - left.timeS) / span;
  return {
    ...right,
    timeS: targetTime,
    position: lerpVector(left.position, right.position, amount),
    velocity: lerpVector(left.velocity, right.velocity, amount),
  };
}

function validatePuttInput(input: CourseTwinPuttInput) {
  for (const [label, point] of [
    ["Putt start", input.start],
    ["Hole", input.hole],
  ] as const) {
    if (![point.x, point.y, point.z].every(Number.isFinite)) {
      throw new Error(`${label} must use finite coordinates.`);
    }
  }
  const distance = Math.hypot(input.hole.x - input.start.x, input.hole.z - input.start.z);
  // A previous round can resume with a ball already resting on the lip.
  if (distance > 70) {
    throw new Error("Putt distance must be at most 70 m.");
  }
  if (!Number.isFinite(input.aimOffsetDeg) || Math.abs(input.aimOffsetDeg) > 45) {
    throw new Error("Putt aim must be within 45 degrees of the hole.");
  }
  if (!Number.isFinite(input.pacePercent) || input.pacePercent < 25 || input.pacePercent > 200) {
    throw new Error("Putt pace must be between 25% and 200%.");
  }
}

function vectorToPosition(value: CourseTwinPuttVector): [number, number, number] {
  return [value.x, value.y, value.z];
}

function normalise2d(x: number, z: number) {
  const length = Math.hypot(x, z) || 1;
  return { x: x / length, z: z / length };
}

function rotate2d(x: number, z: number, radians: number) {
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return { x: x * cosine - z * sine, z: x * sine + z * cosine };
}

function lerpVector(left: CourseTwinPuttVector, right: CourseTwinPuttVector, amount: number) {
  return {
    x: left.x + (right.x - left.x) * amount,
    y: left.y + (right.y - left.y) * amount,
    z: left.z + (right.z - left.z) * amount,
  };
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}
