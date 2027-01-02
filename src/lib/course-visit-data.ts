import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { holes, teeSets, sessions, rapsodoSyncSessions } from "@/db/schema";
import { isRoundHistorySession, roundSessionTypes } from "./round-sessions";
import { courseVisit, courseRouting } from "./course-visit";

/** Course IDs come from the user's visible catalogue. A single owner-scoped query reads scorecards. */
export async function getCourseVisits(userId: string, courseIds: string[]) {
  const db = getDb();
  const [tees, maps, rounds] = await Promise.all([
    db
      .select({ id: teeSets.id, courseId: teeSets.courseId, name: teeSets.name })
      .from(teeSets)
      .where(inArray(teeSets.courseId, courseIds))
      .orderBy(asc(teeSets.name)),
    db
      .select({
        courseId: holes.courseId,
        teeSetId: holes.teeSetId,
        holeNumber: holes.holeNumber,
        teeLat: holes.teeLat,
        teeLng: holes.teeLng,
        greenLat: holes.greenLat,
        greenLng: holes.greenLng,
        centerlineGeojson: holes.centerlineGeojson,
      })
      .from(holes)
      .where(inArray(holes.courseId, courseIds)),
    db
      .select({
        id: sessions.id,
        courseId: sessions.courseId,
        teeSetId: sessions.teeSetId,
        date: sessions.date,
        type: sessions.type,
        roundStatus: sessions.roundStatus,
        scorecardJson: sessions.scorecardJson,
        providerKind: rapsodoSyncSessions.providerKind,
        providerSessionMode: rapsodoSyncSessions.providerSessionMode,
      })
      .from(sessions)
      .leftJoin(
        rapsodoSyncSessions,
        and(
          eq(rapsodoSyncSessions.importedSessionId, sessions.id),
          eq(rapsodoSyncSessions.userId, userId),
        ),
      )
      .where(
        and(
          eq(sessions.userId, userId),
          inArray(sessions.courseId, courseIds),
          eq(sessions.roundStatus, "complete"),
          inArray(sessions.type, [...roundSessionTypes]),
        ),
      )
      .orderBy(desc(sessions.date), desc(sessions.id)),
  ]);
  const byTee = Map.groupBy(maps, (h) => h.teeSetId);
  const byCourse = Map.groupBy(tees, (t) => t.courseId);
  const byVenue = Map.groupBy(
    [...new Map(rounds.filter(isRoundHistorySession).map((r) => [r.id, r])).values()],
    (r) => r.courseId,
  );
  return new Map(
    courseIds.map((courseId) => {
      const sets = byCourse.get(courseId) ?? [];
      const history = byVenue.get(courseId) ?? [];
      const visit = courseVisit(history, sets);
      const rows = sets.map((t) => ({
        name: t.name,
        holes: (byTee.get(t.id) ?? []).filter((h) => h.courseId === courseId),
      }));
      const holeCount = new Set(rows.flatMap((r) => r.holes.map((h) => h.holeNumber))).size;
      const routing =
        rows
          .filter(
            (row) => row.holes.length === holeCount && (!visit?.tee || row.name === visit.tee),
          )
          .map((row) => courseRouting(row.holes, visit?.revisit?.number))
          .find(Boolean) ?? null;
      return [
        courseId,
        {
          visit,
          teeNames: sets.map((tee) => tee.name),
          routing,
          holeCount,
          roundCount: history.length,
          lastPlayedAt: history[0]?.date ?? null,
        },
      ] as const;
    }),
  );
}
