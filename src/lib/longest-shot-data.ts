import "server-only";
import { and, asc, desc, eq, inArray, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { directionalMetricSql } from "@/lib/directional-confidence-sql";
import { getMobileQuickBag } from "@/lib/mobile-quick-bag-data";
import {
  validRecordPair,
  type PersonalBestComparison,
  type RecordMetric,
  type RecordSwing,
} from "@/lib/personal-best-comparison";
import { clubs, sessions, shots } from "@/db/schema";
import { getDb } from "@/db/client";
import { clubAccent, clubSortValue, formatClubType, isTrackedClubType } from "@/lib/club-format";
import { requireCurrentUserId } from "@/lib/current-user";
import { excludedRecordQualityTags, excludedRecordShotCategories } from "@/lib/shot-records";
import type { LongestShot } from "@/app/bag/longest-shots-section";

export async function getLongestShots(metric: "carry" | "total" = "total") {
  const db = getDb();
  const userId = await requireCurrentUserId();
  const distanceExpression = metric === "carry" ? shots.carryYd : shots.totalYd;
  const trustedLifecycleEvidence = recordLifecycle();
  const shotSelection = {
    id: shots.id,
    clubId: shots.clubId,
    sessionId: shots.sessionId,
    sessionSource: sessions.source,
    sessionFileName: sessions.fileName,
    shotNumber: shots.shotNumber,
    shotAt: shots.shotAt,
    carryYd: shots.carryYd,
    totalYd: shots.totalYd,
    sideCarryYd: directionalMetricSql(shots.sideCarryYd),
    ballSpeedMph: shots.ballSpeedMph,
    clubSpeedMph: shots.clubSpeedMph,
    launchAngleDeg: shots.launchAngleDeg,
    launchDirectionDeg: directionalMetricSql(shots.launchDirectionDeg),
    apexFt: shots.apexFt,
    descentAngleDeg: shots.descentAngleDeg,
    spinRate: shots.spinRate,
    spinAxis: shots.spinAxis,
    qualityTag: shots.qualityTag,
    shotCategory: shots.shotCategory,
  };
  const [clubRows, rawRecordRows, trustedRecordRows] = await Promise.all([
    db
      .select({
        id: clubs.id,
        type: clubs.type,
        brand: clubs.brand,
        model: clubs.model,
      })
      .from(clubs)
      .where(and(eq(clubs.userId, userId), eq(clubs.active, true)))
      .orderBy(asc(clubs.type)),
    db
      .selectDistinctOn([shots.clubId], shotSelection)
      .from(shots)
      .innerJoin(sessions, eq(shots.sessionId, sessions.id))
      .where(
        and(eq(shots.userId, userId), eq(sessions.userId, userId), sql`${distanceExpression} > 0`),
      )
      .orderBy(shots.clubId, desc(distanceExpression), desc(shots.shotAt)),
    db
      .selectDistinctOn([shots.clubId], shotSelection)
      .from(shots)
      .innerJoin(sessions, eq(shots.sessionId, sessions.id))
      .where(
        and(
          eq(shots.userId, userId),
          eq(sessions.userId, userId),
          sql`${distanceExpression} > 0`,
          trustedLifecycleEvidence,
        ),
      )
      .orderBy(
        shots.clubId,
        desc(distanceExpression),
        asc(shots.shotAt),
        asc(shots.shotNumber),
        asc(shots.id),
      ),
  ]);

  const rawRecordByClubId = new Map(rawRecordRows.map((shot) => [shot.clubId, shot]));
  const trustedRecordByClubId = new Map(trustedRecordRows.map((shot) => [shot.clubId, shot]));

  return clubRows
    .filter((club) => isTrackedClubType(club.type))
    .map((club) => {
      const rawRecord = rawRecordByClubId.get(club.id) ?? null;
      const trustedRecord = trustedRecordByClubId.get(club.id) ?? null;
      const longestShot = trustedRecord ?? rawRecord;

      if (!longestShot) {
        return null;
      }

      const brandModel = [club.brand, club.model].filter(Boolean).join(" ") || "Unspecified model";

      return toLongestShot({
        shot: longestShot,
        clubId: club.id,
        clubType: club.type,
        brandModel,
        accent: clubAccent(club.type),
        recordTrust: trustedRecord ? "trusted" : "raw",
        rawMaximumYd: rawRecord
          ? metric === "carry"
            ? rawRecord.carryYd
            : rawRecord.totalYd
          : null,
      });
    })
    .filter((shot): shot is LongestShot => shot !== null)
    .sort((left, right) => clubSortValue(left.clubType) - clubSortValue(right.clubType));
}

function recordLifecycle() {
  const excludedQualityValues = sql.join(
    excludedRecordQualityTags.map((tag) => sql`${tag}`),
    sql`, `,
  );
  const excludedCategoryValues = sql.join(
    excludedRecordShotCategories.map((category) => sql`${category}`),
    sql`, `,
  );
  const category = sql`lower(trim(coalesce(${shots.shotCategory}, '')))`;
  const quality = sql`lower(trim(coalesce(${shots.qualityTag}, '')))`;
  // Mirror recordEligibility for both sides of a PB. A restored warm-up is eligible,
  // but restoring a chip or putt does not turn it into a full shot.
  const warmUps = sql.join(
    ["warm-up", "warmup", "warm_up"].map((v) => sql`${v}`),
    sql`, `,
  );
  return and(
    sql`lower(trim(coalesce(${sessions.source}, ''))) not in ('', 'manual', 'manual_edit')`,
    or(
      and(
        eq(shots.reviewStatus, "restored"),
        or(sql`${category} not in (${excludedCategoryValues})`, sql`${category} in (${warmUps})`),
      ),
      and(
        eq(shots.reviewStatus, "included"),
        sql`${quality} not like 'exclude%'`,
        sql`${quality} not in (${excludedQualityValues})`,
        sql`${category} not in (${excludedCategoryValues})`,
      ),
    ),
  );
}

type LongestShotRow = {
  id: string;
  clubId: string;
  sessionId: string;
  sessionSource: string;
  sessionFileName: string | null;
  shotNumber: number | null;
  shotAt: Date;
  carryYd: number | null;
  totalYd: number | null;
  sideCarryYd: number | null;
  ballSpeedMph: number | null;
  clubSpeedMph: number | null;
  launchAngleDeg: number | null;
  launchDirectionDeg: number | null;
  apexFt: number | null;
  descentAngleDeg: number | null;
  spinRate: number | null;
  spinAxis: number | null;
  qualityTag: string | null;
  shotCategory: string | null;
};

function toLongestShot({
  shot,
  clubId,
  clubType,
  brandModel,
  accent,
  recordTrust,
  rawMaximumYd,
}: {
  shot: LongestShotRow;
  clubId: string;
  clubType: string;
  brandModel: string;
  accent: string;
  recordTrust: "trusted" | "raw";
  rawMaximumYd: number | null;
}): LongestShot {
  return {
    id: shot.id,
    clubId,
    clubType,
    brandModel,
    accent,
    sessionId: shot.sessionId,
    sessionSource: shot.sessionSource,
    sessionFileName: shot.sessionFileName,
    qualityTag: shot.qualityTag,
    shotCategory: shot.shotCategory,
    recordTrust,
    rawMaximumYd,
    shotNumber: shot.shotNumber,
    shotAt: shot.shotAt.toISOString(),
    carryYd: shot.carryYd,
    totalYd: shot.totalYd,
    sideCarryYd: shot.sideCarryYd,
    ballSpeedMph: shot.ballSpeedMph,
    clubSpeedMph: shot.clubSpeedMph,
    launchAngleDeg: shot.launchAngleDeg,
    launchDirectionDeg: shot.launchDirectionDeg,
    apexFt: shot.apexFt,
    descentAngleDeg: shot.descentAngleDeg,
    spinRate: shot.spinRate,
    spinAxis: shot.spinAxis,
  };
}

type Candidate = Pick<
  LongestShot,
  | "id"
  | "sessionId"
  | "clubId"
  | "clubType"
  | "shotNumber"
  | "carryYd"
  | "totalYd"
  | "sideCarryYd"
  | "apexFt"
> & { shotAt: Date | string };

function recordSwing(shot: Candidate): RecordSwing {
  return {
    id: shot.id,
    sessionId: shot.sessionId,
    shotAt: new Date(shot.shotAt).toISOString(),
    clubLabel: formatClubType(shot.clubType),
    shotNumber: shot.shotNumber,
    carryYd: shot.carryYd,
    totalYd: shot.totalYd,
    sideCarryYd: shot.sideCarryYd,
    apexFt: shot.apexFt,
  };
}

async function previousRecords(userId: string, ids: string[], metric: RecordMetric) {
  if (!ids.length) return new Map<string, RecordSwing>();
  const record = alias(shots, "record_swing");
  const distance = metric === "carry" ? shots.carryYd : shots.totalYd;
  // Only the best earlier shot counts. A longer runner-up hit later is not the old PB.
  // Shot numbers break timestamp ties within an upload, never across unrelated uploads.
  const earlier = await getDb()
    .selectDistinctOn([record.id], {
      recordId: record.id,
      id: shots.id,
      clubId: shots.clubId,
      clubType: shots.clubType,
      sessionId: shots.sessionId,
      shotAt: shots.shotAt,
      shotNumber: shots.shotNumber,
      carryYd: shots.carryYd,
      totalYd: shots.totalYd,
      sideCarryYd: directionalMetricSql(shots.sideCarryYd),
      apexFt: shots.apexFt,
    })
    .from(shots)
    .innerJoin(record, and(eq(record.clubId, shots.clubId), eq(record.userId, userId)))
    .innerJoin(sessions, eq(shots.sessionId, sessions.id))
    .innerJoin(clubs, eq(shots.clubId, clubs.id))
    .where(
      and(
        inArray(record.id, ids),
        eq(shots.userId, userId),
        eq(sessions.userId, userId),
        eq(clubs.userId, userId),
        or(
          lt(shots.shotAt, record.shotAt),
          and(
            eq(shots.sessionId, record.sessionId),
            eq(shots.shotAt, record.shotAt),
            lt(shots.shotNumber, record.shotNumber),
          ),
        ),
        sql`${distance} > 0`,
        recordLifecycle(),
      ),
    )
    .orderBy(record.id, desc(distance), asc(shots.shotAt), asc(shots.shotNumber), asc(shots.id));
  return new Map(earlier.map((shot) => [shot.recordId, recordSwing(shot)]));
}

export async function getPersonalBestComparisons(
  candidates: {
    shot: Candidate;
    metric: RecordMetric;
    unlock?: Record<string, unknown> | null;
  }[],
): Promise<PersonalBestComparison[]> {
  if (!candidates.length) return [];
  const userId = await requireCurrentUserId();
  const ids = (metric: RecordMetric) =>
    candidates.filter((c) => c.metric === metric).map((c) => c.shot.id);
  const [carry, total, bag] = await Promise.all([
    previousRecords(userId, ids("carry"), "carry"),
    previousRecords(userId, ids("total"), "total"),
    getMobileQuickBag(),
  ]);
  return candidates.flatMap(({ shot, metric, unlock }) => {
    const previous = (metric === "carry" ? carry : total).get(shot.id);
    if (!previous) return [];
    const current = recordSwing(shot);
    if (!validRecordPair(current, previous, metric, unlock)) return [];
    const club = bag.find((c) => c.id === shot.clubId);
    const stock =
      club?.evidenceKind === "full" && club.sampleSize > 0 && club.trustedCarryYd != null
        ? { carryYd: club.trustedCarryYd, count: club.sampleSize }
        : null;
    return [{ current, previous, metric, clubId: shot.clubId, stock }];
  });
}
