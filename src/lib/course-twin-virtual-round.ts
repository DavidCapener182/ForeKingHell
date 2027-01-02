import type {
  CourseTwinEvidenceValue,
  CourseTwinHole,
  CourseTwinPoint,
  CourseTwinReplayShot,
} from "@/lib/course-twin-contract";
import { courseTwinPlayShotCutoff } from "@/lib/course-twin-recent-shots";
import type { CourseTwinSurface } from "@/lib/course-twin-surface";
import { finiteNumbers, mean, median } from "@/lib/analysis-statistics";

export type CourseTwinVirtualShotKind = "full" | "half" | "chip" | "pitch" | "bunker-splash";

export type CourseTwinRecordedShot = {
  id: string;
  clubId: string;
  clubType: string;
  kind: CourseTwinVirtualShotKind;
  shotAt: string;
  shotNumber: number | null;
  carryYd: number;
  sideYd: number;
  totalYd: number | null;
  apexFt: number | null;
  ballSpeedMph: number | null;
  clubSpeedMph: number | null;
  launchAngleDeg: number | null;
  launchDirectionDeg: number | null;
  spinRateRpm: number | null;
  spinAxisDeg: number | null;
};

const PLAY_SHOT_HALF_LIFE_MS = 30 * 24 * 60 * 60 * 1_000;

export function recentCourseTwinPlayShots(
  shots: readonly CourseTwinRecordedShot[],
  now = new Date(),
) {
  const cutoff = courseTwinPlayShotCutoff(now).getTime();
  return shots.filter((row) => {
    const at = Date.parse(row.shotAt);
    return at >= cutoff && at <= now.getTime();
  });
}

export type CourseTwinPlayClub = Pick<CourseTwinRecordedShot, "clubId" | "clubType"> & {
  carryMedianYd: number | null;
  shotModel: {
    launchMeanDeg: number | null;
    spinMeanRpm: number | null;
  };
};

/** Play draws saved swings directly. It needs no dispersion profile from Plan. */
export function courseTwinPlayClubs(
  recordings: readonly CourseTwinRecordedShot[],
  remainingYd: number,
  lieSurface: CourseTwinSurface,
): CourseTwinPlayClub[] {
  const byClub = new Map<string, CourseTwinRecordedShot[]>();
  for (const shot of recentCourseTwinPlayShots(recordings)) {
    const swings = byClub.get(shot.clubId);
    if (swings) swings.push(shot);
    else byClub.set(shot.clubId, [shot]);
  }
  const clubs: CourseTwinPlayClub[] = [];
  for (const [clubId, swings] of byClub) {
    const { clubType } = swings[0]!;
    const kinds = courseTwinVirtualShotKindOptions(remainingYd, lieSurface, clubType);
    if (!swings.some((shot) => kinds.includes(shot.kind))) continue;
    // A saved chip can be played as a chip, never used to estimate a full swing.
    const full = swings.filter((shot) => shot.kind === "full");
    clubs.push({
      clubId,
      clubType,
      carryMedianYd: median(full.map((shot) => shot.carryYd)),
      shotModel: {
        launchMeanDeg: mean(finiteNumbers(full.map((shot) => shot.launchAngleDeg))),
        spinMeanRpm: mean(finiteNumbers(full.map((shot) => shot.spinRateRpm))),
      },
    });
  }
  const gap = (club: CourseTwinPlayClub) =>
    club.carryMedianYd === null ? Infinity : Math.abs(club.carryMedianYd - remainingYd);
  return clubs.sort((a, b) => gap(a) - gap(b) || a.clubId.localeCompare(b.clubId));
}

/** Filter by date before deciding if a short shot needs a scaled full swing. */
export function courseTwinShotPool(
  shots: readonly CourseTwinRecordedShot[],
  clubId: string | undefined,
  kind: CourseTwinVirtualShotKind,
) {
  const clubShots = recentCourseTwinPlayShots(shots.filter((row) => row.clubId === clubId));
  const exact = clubShots.filter((row) => row.kind === kind);
  return exact.length || kind === "full" ? exact : clubShots.filter((row) => row.kind === "full");
}

export function drawCourseTwinShot(
  pool: readonly CourseTwinRecordedShot[],
  previousId?: string,
  random: () => number = Math.random,
) {
  // A round can stay open past the cutoff. Drop expired swings before repeat avoidance.
  const now = new Date();
  const recent = recentCourseTwinPlayShots(pool, now);
  const choices =
    recent.length > 1 && previousId ? recent.filter((row) => row.id !== previousId) : recent;
  if (!choices.length) return null;

  // Weight the draw, never the measurements. A 30-day-old swing gets half today's weight.
  const weights = choices.map(
    (row) => 2 ** ((Date.parse(row.shotAt) - now.getTime()) / PLAY_SHOT_HALF_LIFE_MS),
  );
  let target = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let index = 0; index < choices.length - 1; index++) {
    target -= weights[index];
    if (target < 0) return choices[index];
  }
  return choices[choices.length - 1];
}

export type CourseTwinVirtualShot = {
  clubId: string;
  shot: CourseTwinReplayShot;
  sampled: {
    carryYd: number;
    totalYd: number;
    sideYd: number;
    aimOffsetYd: number;
    aimDirectionDeg: number;
    ballSpeedMph: number | null;
    launchAngleDeg: number | null;
    clubSpeedMph: number | null;
    spinRateRpm: number | null;
    spinAxisDeg: number | null;
    recordedAt: string;
    recordedNumber: number | null;
    scaled: boolean;
    shotKind: CourseTwinVirtualShotKind;
    lieSurface: CourseTwinSurface;
    landingSurface: CourseTwinSurface | null;
  };
  provenance: "recorded-shot" | "scaled-shot";
};

export function courseTwinVirtualShotKind(
  remainingYd: number,
  lieSurface: CourseTwinSurface,
  clubType?: string | null,
): CourseTwinVirtualShotKind {
  const controlledWedgeRange = isScoringClub(clubType ?? "") && remainingYd <= 130;
  if (
    (remainingYd > 100 && !controlledWedgeRange) ||
    lieSurface === "green" ||
    lieSurface === "water" ||
    lieSurface === "out_of_bounds"
  ) {
    return "full";
  }
  if (lieSurface === "bunker" && remainingYd <= 60) return "bunker-splash";
  if (remainingYd <= 30) return "chip";
  if (remainingYd <= 60) return "pitch";
  return "half";
}

export function courseTwinVirtualShotKindOptions(
  remainingYd: number,
  lieSurface: CourseTwinSurface,
  clubType?: string | null,
): CourseTwinVirtualShotKind[] {
  if (lieSurface === "water" || lieSurface === "out_of_bounds") return [];
  // Use the same rounded distance the player sees on the HUD.
  if (Math.round(remainingYd) <= 100) {
    const options: CourseTwinVirtualShotKind[] = ["full", "half", "pitch", "chip"];
    if (lieSurface === "bunker") options.push("bunker-splash");
    return options;
  }
  return isScoringClub(clubType ?? "") && remainingYd <= 130 ? ["half", "full"] : ["full"];
}

export function courseTwinSelectedShotKind(
  remainingYd: number,
  lieSurface: CourseTwinSurface,
  clubType: string | undefined,
  choice?: CourseTwinVirtualShotKind | null,
) {
  return choice &&
    courseTwinVirtualShotKindOptions(remainingYd, lieSurface, clubType).includes(choice)
    ? choice
    : courseTwinVirtualShotKind(remainingYd, lieSurface, clubType);
}

export function courseTwinShotSelection(
  recordings: readonly CourseTwinRecordedShot[],
  club: Pick<CourseTwinPlayClub, "clubId" | "clubType"> | null | undefined,
  remainingYd: number,
  lieSurface: CourseTwinSurface,
  choice?: CourseTwinVirtualShotKind | null,
) {
  const suggested = courseTwinSelectedShotKind(remainingYd, lieSurface, club?.clubType, choice);
  const pool = courseTwinShotPool(recordings, club?.clubId, suggested);
  if (!choice && club && !pool.length) {
    // A short-game-only club might have a pitch but no chip or full swing.
    const kinds = courseTwinVirtualShotKindOptions(remainingYd, lieSurface, club.clubType);
    for (const kind of kinds) {
      if (kind === suggested) continue;
      const other = courseTwinShotPool(recordings, club.clubId, kind);
      if (other.length) return { kind, pool: other };
    }
  }
  // Just beyond 100 yd a wedge can offer Half and Full. If there is no
  // measured half swing, prefer the actual full swing until the player opts in.
  const preferFull =
    !choice && Math.round(remainingYd) > 100 && suggested === "half" && pool[0]?.kind === "full";
  return { kind: preferFull ? ("full" as const) : suggested, pool };
}

export function courseTwinVirtualClubOptions<T extends CourseTwinPlayClub>(
  clubs: T[],
  remainingYd: number,
  recordings: readonly CourseTwinRecordedShot[],
  lieSurface: CourseTwinSurface,
  choice?: CourseTwinVirtualShotKind | null,
) {
  // Check the selected shot type before giving wedges priority over other clubs.
  const playable = clubs.filter((club) => {
    const kind = courseTwinSelectedShotKind(remainingYd, lieSurface, club.clubType, choice);
    return courseTwinShotPool(recordings, club.clubId, kind).length > 0;
  });
  // Keep the shot-type controls available when only a different kind has data.
  if (!playable.length) return clubs;
  if (Math.round(remainingYd) > 100) {
    // Keep clubs with other shot types selectable but start with a playable club.
    return [...playable, ...clubs.filter((club) => !playable.includes(club))];
  }
  const shortestFirst = (left: T, right: T) =>
    (left.carryMedianYd ?? Infinity) - (right.carryMedianYd ?? Infinity);
  const scoringClubs = playable.filter((club) => isScoringClub(club.clubType)).sort(shortestFirst);
  if (scoringClubs.length > 0) return scoringClubs;
  return playable.sort(shortestFirst).slice(0, 2);
}

export function buildCourseTwinVirtualShot({
  recording,
  hole,
  start,
  club,
  aimOffsetYd,
  aimDirectionDeg = 0,
  shotNumber,
  lieSurface = "fairway",
  surfaceAt,
  requestedShotKind,
}: {
  recording: CourseTwinRecordedShot;
  hole: CourseTwinHole;
  start: CourseTwinPoint;
  club: CourseTwinPlayClub;
  aimOffsetYd: number;
  aimDirectionDeg?: number;
  shotNumber: number;
  lieSurface?: CourseTwinSurface;
  surfaceAt?: (x: number, z: number) => CourseTwinSurface;
  requestedShotKind?: CourseTwinVirtualShotKind;
}): CourseTwinVirtualShot {
  const remainingYd = horizontalDistanceYd(start, hole.green);
  const shotKind = courseTwinSelectedShotKind(
    remainingYd,
    lieSurface,
    club.clubType,
    requestedShotKind,
  );
  const effectiveAimOffsetYd =
    shotKind === "full"
      ? aimOffsetYd
      : shotKind === "half"
        ? clamp(aimOffsetYd, -8, 8)
        : clamp(aimOffsetYd, -4, 4);
  const effectiveAimDirectionDeg = clamp(
    aimDirectionDeg,
    -courseTwinAimLimitDeg(shotKind),
    courseTwinAimLimitDeg(shotKind),
  );
  if (
    recording.clubId !== club.clubId ||
    (recording.kind !== shotKind && recording.kind !== "full")
  ) {
    throw new Error("Choose a saved swing for this club and shot type.");
  }
  if (!courseTwinVirtualShotKindOptions(remainingYd, lieSurface, club.clubType).length) {
    throw new Error("Take relief before playing another shot.");
  }
  const direction = courseTwinAimDirection(start, hole.green, effectiveAimDirectionDeg);
  // A recorded chip or pitch is replayed as struck. Only an absent short
  // stroke may use a scaled full swing, explicitly labelled in the controls.
  const scaled =
    shotKind !== "full" && recording.kind !== shotKind
      ? scaleShortGameShot({ remainingYd, lieSurface, shotKind, club, recording })
      : null;
  const strike = scaled ?? recording;
  const { carryYd, ballSpeedMph, launchAngleDeg, spinRateRpm, spinAxisDeg, apexFt } = strike;
  const sideYd = strike.sideYd + effectiveAimOffsetYd;
  const carryEnd = shotEnd(start, direction, carryYd, sideYd);
  const landingSurface = surfaceAt?.(carryEnd[0], carryEnd[2]) ?? null;
  const totalYd = scaled
    ? shortGameTotalYd(scaled, landingSurface ?? "green")
    : (recording.totalYd ?? carryYd);
  const totalEnd = shotEnd(start, direction, totalYd, sideYd);
  const metric = (value: number | null, derived = false): CourseTwinEvidenceValue => ({
    value,
    provenance: value === null ? "unavailable" : scaled || derived ? "derived" : "measured",
  });
  // The recorded direction uses the monitor's target line. A scaled stroke
  // expresses it relative to the new carry chord, as expected by replay.
  const launchDirectionDeg =
    scaled && recording.launchDirectionDeg !== null
      ? (recording.launchDirectionDeg -
          (Math.atan2(recording.sideYd, recording.carryYd) * 180) / Math.PI) *
        scaled.shapeScale
      : recording.launchDirectionDeg;

  return {
    clubId: club.clubId,
    shot: {
      id: `virtual-${hole.holeNumber}-${shotNumber}-${club.clubId}`,
      holeNumber: hole.holeNumber,
      holeShotNumber: shotNumber,
      clubType: club.clubType,
      start,
      carryEnd,
      totalEnd,
      trajectory: [],
      metrics: {
        carryYd: metric(carryYd),
        totalYd: metric(scaled ? totalYd : recording.totalYd),
        sideCarryYd: metric(sideYd, effectiveAimOffsetYd !== 0),
        apexFt: metric(apexFt),
        ballSpeedMph: metric(ballSpeedMph),
        launchAngleDeg: metric(launchAngleDeg),
        launchDirectionDeg: metric(launchDirectionDeg),
        spinRate: metric(spinRateRpm),
        spinAxis: metric(spinAxisDeg),
      },
      placementProvenance: "derived",
      trajectoryProvenance: "reconstructed",
      rollProvenance: totalYd > carryYd ? "reconstructed" : "unavailable",
    },
    sampled: {
      carryYd,
      totalYd,
      sideYd,
      aimOffsetYd: effectiveAimOffsetYd,
      aimDirectionDeg: effectiveAimDirectionDeg,
      ballSpeedMph,
      launchAngleDeg,
      spinRateRpm,
      spinAxisDeg,
      clubSpeedMph: scaled ? null : recording.clubSpeedMph,
      recordedAt: recording.shotAt,
      recordedNumber: recording.shotNumber,
      scaled: Boolean(scaled),
      shotKind,
      lieSurface,
      landingSurface,
    },
    provenance: scaled ? "scaled-shot" : "recorded-shot",
  };
}

export function courseTwinAimLimitDeg(shotKind: CourseTwinVirtualShotKind) {
  if (shotKind === "full") return 35;
  if (shotKind === "half") return 28;
  return 20;
}

export function courseTwinAimDirection(
  start: CourseTwinPoint,
  target: CourseTwinPoint,
  aimDirectionDeg: number,
) {
  const direction = directionToTarget(start, target);
  const radians = (aimDirectionDeg * Math.PI) / 180;
  return {
    x: direction.x * Math.cos(radians) - direction.z * Math.sin(radians),
    z: direction.x * Math.sin(radians) + direction.z * Math.cos(radians),
  };
}

export function courseTwinAimDirectionDegToPoint(
  start: CourseTwinPoint,
  target: CourseTwinPoint,
  aimPoint: CourseTwinPoint,
  shotKind: CourseTwinVirtualShotKind,
) {
  const targetDirection = directionToTarget(start, target);
  const aimDirection = directionToTarget(start, aimPoint);
  return clamp(
    signedDirectionAngleDeg(targetDirection, aimDirection),
    -courseTwinAimLimitDeg(shotKind),
    courseTwinAimLimitDeg(shotKind),
  );
}

function scaleShortGameShot({
  remainingYd,
  lieSurface,
  shotKind,
  club,
  recording,
}: {
  remainingYd: number;
  lieSurface: CourseTwinSurface;
  shotKind: Exclude<CourseTwinVirtualShotKind, "full">;
  club: CourseTwinPlayClub;
  recording: CourseTwinRecordedShot;
}) {
  // Preserve this strike's relative distance error and lateral miss.
  const ratio = recording.carryYd / Math.max(1, club.carryMedianYd ?? recording.carryYd);
  const idealTotalYd = remainingYd * clamp(ratio, 0.65, 1.3);
  // Pick a landing spot for the stroke. A chip runs out for much of the
  // distance. A lofted pitch or splash typically releases just a few yards.
  // These are aim assumptions. The impact model determines the finish.
  const releaseYd =
    shotKind === "bunker-splash"
      ? 1.1
      : shotKind === "half"
        ? clamp(8 - idealTotalYd * 0.08, 2, 5)
        : shotKind === "pitch"
          ? clamp(6.1 - idealTotalYd * 0.075, 2.2, 4.6)
          : idealTotalYd * (lieSurface === "rough" || lieSurface === "trees" ? 0.49 : 0.52);
  const carryYd = Math.max(
    idealTotalYd * (shotKind === "chip" ? 0.4 : shotKind === "bunker-splash" ? 0.84 : 0.68),
    idealTotalYd - releaseYd,
  );
  const sideYd = (recording.sideYd * carryYd) / recording.carryYd;
  const shapeScale = shotKind === "half" ? 0.48 : 0.32;
  const launchOffset =
    recording.launchAngleDeg === null || club.shotModel.launchMeanDeg === null
      ? 0
      : recording.launchAngleDeg - club.shotModel.launchMeanDeg;
  const launchAngleDeg =
    shotKind === "bunker-splash"
      ? clamp(48 + launchOffset, 40, 56)
      : shotKind === "half"
        ? clamp(30 + launchOffset, 23, 38)
        : shotKind === "pitch"
          ? clamp(34 + launchOffset, 27, 42)
          : clamp(21 + launchOffset, 15, 28);
  // Estimate speed from carry and loft, with a small drag allowance.
  // Spin must fall with strike speed on delicate shots. A constant full
  // wedge spin on a five-yard bunker splash would zip back past the player.
  const speedMps = Math.sqrt(
    (carryYd * 0.9144 * 9.80665) / Math.sin((launchAngleDeg * Math.PI) / 90),
  );
  const ballSpeedMph = clamp((speedMps * (1 + carryYd * 0.0018)) / 0.44704, 9, 100);
  const spinScale = shotKind === "bunker-splash" ? 700 : shotKind === "pitch" ? 740 : 800;
  const normalSpin =
    shotKind === "chip"
      ? Math.min(3250, 1220 + carryYd * 116)
      : Math.min(7900, Math.sqrt(carryYd) * spinScale);
  const relativeSpin =
    recording.spinRateRpm !== null && club.shotModel.spinMeanRpm
      ? recording.spinRateRpm / club.shotModel.spinMeanRpm
      : 1;
  const spinRateRpm = Math.round(normalSpin * clamp(relativeSpin, 0.75, 1.25));
  const apexFt =
    shotKind === "bunker-splash"
      ? clamp(carryYd * 0.9, 7, 32)
      : shotKind === "half"
        ? clamp(carryYd * 0.55, 14, 48)
        : shotKind === "pitch"
          ? clamp(carryYd * 0.65, 6, 28)
          : clamp(carryYd * 0.34, 2.5, 11);

  return {
    carryYd,
    idealTotalYd,
    sideYd,
    ballSpeedMph,
    launchAngleDeg,
    spinRateRpm,
    shapeScale,
    spinAxisDeg:
      recording.spinAxisDeg === null ? null : clamp(recording.spinAxisDeg * shapeScale, -8, 8),
    apexFt,
  };
}

function shortGameTotalYd(
  sample: ReturnType<typeof scaleShortGameShot>,
  landingSurface: CourseTwinSurface,
) {
  const rolloutRetention: Record<CourseTwinSurface, number> = {
    green: 1,
    fairway: 0.86,
    tee: 0.8,
    rough: 0.36,
    trees: 0.24,
    bunker: 0.08,
    water: 0,
    out_of_bounds: 0,
  };
  return sample.carryYd + (sample.idealTotalYd - sample.carryYd) * rolloutRetention[landingSurface];
}

function horizontalDistanceYd(start: CourseTwinPoint, target: CourseTwinPoint) {
  return Math.hypot(target[0] - start[0], target[2] - start[2]) / 0.9144;
}

function isScoringClub(clubType: string) {
  const club = clubType.toLowerCase().replaceAll(/[\s_-]/g, "");
  return (
    club.includes("wedge") ||
    club.includes("pitching") ||
    club.includes("gap") ||
    club.includes("sand") ||
    club.includes("lob") ||
    ["pw", "gw", "aw", "sw", "lw"].includes(club)
  );
}

function directionToTarget(start: CourseTwinPoint, target: CourseTwinPoint) {
  const x = target[0] - start[0];
  const z = target[2] - start[2];
  const length = Math.hypot(x, z) || 1;
  return { x: x / length, z: z / length };
}

function signedDirectionAngleDeg(from: { x: number; z: number }, to: { x: number; z: number }) {
  return (Math.atan2(from.x * to.z - from.z * to.x, from.x * to.x + from.z * to.z) * 180) / Math.PI;
}

function shotEnd(
  start: CourseTwinPoint,
  direction: { x: number; z: number },
  distanceYd: number,
  sideYd: number,
): CourseTwinPoint {
  const distanceM = distanceYd * 0.9144;
  const sideM = sideYd * 0.9144;
  return [
    start[0] + direction.x * distanceM - direction.z * sideM,
    0,
    start[2] + direction.z * distanceM + direction.x * sideM,
  ];
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}
