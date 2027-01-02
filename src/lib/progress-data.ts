import {
  comparisonObservations,
  type ComparisonClub,
} from "@/app/progress/progress-comparison-data";
import { formatClubType } from "@/lib/club-format";
import { directionalMetricSql } from "@/lib/directional-confidence-sql";
import { and, asc, desc, eq, inArray } from "drizzle-orm";

import { clubs, sessions, shots } from "@/db/schema";
import { getDb } from "@/db/client";
import { clubSortValue, isTrackedClubType } from "@/lib/club-format";
import {
  calculateClubAnalytics,
  type BagClubAnalyticsContext,
  type ClubAnalyticsShot,
} from "@/lib/club-analytics";
import { requireCurrentUserId } from "@/lib/current-user";
import { isComparableScoredRound } from "@/lib/progress-readiness";
import type { ProgressClub } from "@/lib/progress-summary";
import { isShotEvidenceEligible, type ShotReviewStatus } from "@/lib/shot-review";
import { calculateStockYardage, selectStockYardageShots } from "@/lib/stock-yardage";
import { observeServerOperation } from "@/lib/server-observability";

export type StockPosition = { carry: number; side: number };

export type ProgressData = {
  clubs: Array<ProgressClub & { positions?: StockPosition[] }>;
  comparisons: ComparisonClub[];
};

export type ProgressScoringEvidence = {
  comparableRoundCount: number;
  latestComparableRoundAt: Date | null;
};

export async function getProgressData(
  userId?: string,
  options?: { includePositions?: boolean },
): Promise<ProgressData> {
  userId ??= await requireCurrentUserId();
  const db = getDb();

  return observeServerOperation(
    "db.progress_data",
    { "app.feature": "progress" },
    async (telemetry) => {
      const clubRows = await db
        .select({
          id: clubs.id,
          type: clubs.type,
          brand: clubs.brand,
          model: clubs.model,
        })
        .from(clubs)
        .where(and(eq(clubs.userId, userId), eq(clubs.active, true)))
        .orderBy(asc(clubs.type));

      if (clubRows.length === 0) {
        telemetry.setRowCount(0);
        telemetry.setResult("empty");
        return { clubs: [], comparisons: [] };
      }

      const clubIds = clubRows.map((club) => club.id);
      const shotRows = await db
        .select({
          id: shots.id,
          clubId: shots.clubId,
          clubType: shots.clubType,
          sessionId: shots.sessionId,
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
          attackAngleDeg: shots.attackAngleDeg,
          clubPathDeg: directionalMetricSql(shots.clubPathDeg),
          faceAngleDeg: directionalMetricSql(shots.faceAngleDeg),
          descentAngleDeg: shots.descentAngleDeg,
          smashFactor: shots.smashFactor,
          spinRate: shots.spinRate,
          spinAxis: shots.spinAxis,
          shotCategory: shots.shotCategory,
          qualityTag: shots.qualityTag,
          reviewStatus: shots.reviewStatus,
          clubDataEstType: shots.clubDataEstType,
          courseHoleNumber: shots.courseHoleNumber,
          sessionType: sessions.type,
        })
        .from(shots)
        .innerJoin(sessions, eq(shots.sessionId, sessions.id))
        .where(
          and(
            eq(shots.userId, userId),
            inArray(shots.clubId, clubIds),
            inArray(shots.reviewStatus, ["included", "restored"]),
          ),
        )
        .orderBy(desc(shots.shotAt), desc(shots.shotNumber));
      const evidenceShotRows = shotRows.filter(isShotEvidenceEligible);
      const trackedClubs = clubRows.filter((club) => isTrackedClubType(club.type));
      const shotsByClubId = new Map<string, typeof evidenceShotRows>();

      for (const shot of evidenceShotRows) {
        const group = shotsByClubId.get(shot.clubId) ?? [];
        group.push(shot);
        shotsByClubId.set(shot.clubId, group);
      }

      const bagContext: BagClubAnalyticsContext[] = trackedClubs
        .map((club) => {
          const clubShots = shotsByClubId.get(club.id) ?? [];
          const stock = calculateStockYardage(clubShots, 50, { clubType: club.type });

          return {
            clubId: club.id,
            clubType: club.type,
            stockCarryYd: stock.carryMedianYd,
            confidenceScore: stock.confidenceScore,
            sampleSize: stock.sampleSize,
          };
        })
        .sort((left, right) => clubSortValue(left.clubType) - clubSortValue(right.clubType));

      const progressClubs = trackedClubs
        .map((club) => {
          const analyticsShots = (shotsByClubId.get(club.id) ?? []).map((shot) =>
            toAnalyticsShot(shot, club.type),
          );

          return {
            clubId: club.id,
            clubType: club.type,
            brandModel: [club.brand, club.model].filter(Boolean).join(" ") || "Unspecified model",
            ...(options?.includePositions
              ? { positions: measuredPositions(analyticsShots, club.type) }
              : {}),
            analytics: calculateClubAnalytics({
              clubType: club.type,
              shots: analyticsShots,
              bagContext,
            }),
          };
        })
        .sort((left, right) => clubSortValue(left.clubType) - clubSortValue(right.clubType));
      telemetry.setRowCount(clubRows.length + evidenceShotRows.length);
      return {
        clubs: progressClubs,
        comparisons: trackedClubs.map((club) => ({
          clubId: club.id,
          name: [formatClubType(club.type), club.brand, club.model].filter(Boolean).join(" · "),
          observations: comparisonObservations(
            (shotsByClubId.get(club.id) ?? []).map((shot) => toAnalyticsShot(shot, club.type)),
            club.type,
          ),
        })),
      };
    },
  );
}

// Use the same 50-shot stock sample as calculateClubAnalytics. Carry-only
// results still inform distance, but have no measured position on either side.
function measuredPositions(shots: ClubAnalyticsShot[], clubType: string) {
  return selectStockYardageShots(shots, 50, { clubType }).filteredShots.flatMap(
    ({ carryYd, sideCarryYd }) =>
      carryYd !== null &&
      Number.isFinite(carryYd) &&
      sideCarryYd !== null &&
      Number.isFinite(sideCarryYd)
        ? [{ carry: carryYd, side: sideCarryYd }]
        : [],
  );
}

export async function getProgressScoringEvidence(
  userId?: string,
): Promise<ProgressScoringEvidence> {
  userId ??= await requireCurrentUserId();

  const roundRows = await getDb()
    .select({
      date: sessions.date,
      scorecardJson: sessions.scorecardJson,
    })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), eq(sessions.type, "real_round")))
    .orderBy(desc(sessions.date));
  const comparableRounds = roundRows.filter((round) =>
    isComparableScoredRound(round.scorecardJson),
  );

  return {
    comparableRoundCount: comparableRounds.length,
    latestComparableRoundAt: comparableRounds[0]?.date ?? null,
  };
}

type ProgressShotRow = {
  id: string;
  clubId: string;
  clubType: string;
  sessionId: string;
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
  attackAngleDeg: number | null;
  clubPathDeg: number | null;
  descentAngleDeg: number | null;
  smashFactor: number | null;
  spinRate: number | null;
  spinAxis: number | null;
  shotCategory: string | null;
  qualityTag: string | null;
  reviewStatus: ShotReviewStatus;
  clubDataEstType: string | null;
  courseHoleNumber: number | null;
  sessionType: string | null;
};

function toAnalyticsShot(shot: ProgressShotRow, clubType: string): ClubAnalyticsShot {
  return {
    ...shot,
    clubType,
    shotAt: shot.shotAt.toISOString(),
  };
}
