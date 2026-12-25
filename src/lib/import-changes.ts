import { formatCompanionClubType } from "@/lib/club-format";
import {
  MIN_PREVIOUS_SHOTS_FOR_VERDICT,
  MIN_TODAY_SHOTS_FOR_VERDICT,
} from "@/lib/today-practice-evidence";
import type { TodayPracticeData, TodayPracticeShot } from "@/lib/today-session-data";

const shotDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/London",
});

// Keep the original comparison window and project only the evidence shown on the receipt.
function series(shots: TodayPracticeShot[], clubType: string) {
  const rows = shots
    .filter((s) => s.clubType === clubType)
    .map((s) => ({
      id: s.id,
      sessionId: s.sessionId,
      number: s.shotNumber,
      date: shotDate.format(s.shotAt),
      carry: Number.isFinite(s.carryYd) ? s.carryYd : null,
      side: Number.isFinite(s.sideCarryYd) ? s.sideCarryYd : null,
    }));
  const lateral = rows.flatMap((row) => (row.side == null ? [] : [{ ...row, side: row.side }]));
  return {
    rows,
    carryCount: rows.filter((row) => row.carry != null).length,
    lateralCount: lateral.length,
    inside: lateral.filter((row) => Math.abs(row.side) <= 10).length,
    widest: lateral.reduce<(typeof lateral)[number] | null>(
      (best, row) => (!best || Math.abs(row.side) > Math.abs(best.side) ? row : best),
      null,
    ),
  };
}

export function importChanges(
  data: Pick<TodayPracticeData, "clubComparisons" | "comparisonShots" | "previousComparisonShots">,
) {
  const enough = (now: number, before: number) =>
    now >= MIN_TODAY_SHOTS_FOR_VERDICT && before >= MIN_PREVIOUS_SHOTS_FOR_VERDICT;
  return data.clubComparisons
    .map(({ clubType, today, previous, verdict, score, offlineDeltaYd, carryDeltaYd }) => {
      const current = series(data.comparisonShots, clubType);
      const earlier = series(data.previousComparisonShots ?? [], clubType);
      const lateral = verdict !== "new" && enough(current.lateralCount, earlier.lateralCount);
      const carry = verdict !== "new" && enough(current.carryCount, earlier.carryCount);
      return {
        clubType,
        label: formatCompanionClubType(clubType),
        score,
        verdict,
        current,
        earlier,
        miss:
          lateral && offlineDeltaYd !== null
            ? {
                now: today.offlineAverageYd,
                before: previous.offlineAverageYd,
                delta: offlineDeltaYd,
              }
            : null,
        carry:
          carry && carryDeltaYd !== null
            ? { now: today.carryAverageYd, before: previous.carryAverageYd, delta: carryDeltaYd }
            : null,
      };
    })
    .sort(
      (a, b) => Number(!!(b.miss || b.carry)) - Number(!!(a.miss || a.carry)) || b.score - a.score,
    );
}
export type ImportChange = ReturnType<typeof importChanges>[number];

export function describeImportChange(club: ImportChange) {
  const change = (label: string, metric: ImportChange["carry"]) =>
    metric &&
    (metric.delta === 0
      ? `${label} unchanged at ${metric.now} yd`
      : `${label} ${metric.before} to ${metric.now} yd`);
  return (
    [change("Average carry", club.carry), change("Average miss", club.miss)]
      .filter(Boolean)
      .join(" · ") || "More full shots are needed to compare this club."
  );
}
