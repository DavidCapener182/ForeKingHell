import { normalizeClubType } from "./club-type";
import { formatCompanionClubType } from "./club-format";
import { formatStoredYards, type DistanceUnitPreference } from "./units";
import type { getStrokesGainedHistory } from "./strokes-gained-history";

type Event = Awaited<ReturnType<typeof getStrokesGainedHistory>>["events"][number];
const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function position(lie: string | null, yards: number | null, units: DistanceUnitPreference) {
  if (lie === "holed") return "Holed";
  const place = lie ? lie[0].toUpperCase() + lie.slice(1).replaceAll("_", " ") : "";
  const distance =
    yards != null && Number.isFinite(yards) && yards >= 0 ? formatStoredYards(yards, units) : "";
  return [distance, place].filter(Boolean).join(" · ") || "Position pending";
}

// This breakdown is scoped to the selected category and filtered page. Keep
// rounds separate even when the dates and course names match.
export function strokesByHole(events: Event[], units: DistanceUnitPreference) {
  const groups = new Map<string, Map<number, Event[]>>();
  let unmapped = 0;
  for (const row of events) {
    if (!row.holeNumber || row.holeNumber < 1) {
      unmapped++;
      continue;
    }
    const round = groups.get(row.sessionId) ?? new Map<number, Event[]>();
    const list = round.get(row.holeNumber) ?? [];
    list.push(row);
    round.set(row.holeNumber, list);
    groups.set(row.sessionId, round);
  }
  const rounds = Array.from(groups, ([id, group]) => {
    const holes = Array.from(group, ([number, rows]) => {
      const measured = rows.flatMap((r) =>
        r.strokesGained != null && Number.isFinite(r.strokesGained) ? [r.strokesGained] : [],
      );
      const total = measured.length
        ? Number(measured.reduce((sum, v) => sum + v, 0).toFixed(2))
        : null;
      return {
        number,
        total,
        pending: rows.length - measured.length,
        shots: rows
          .sort(
            (a, b) =>
              (a.strokeNumber ?? Infinity) - (b.strokeNumber ?? Infinity) ||
              a.createdAt.getTime() - b.createdAt.getTime(),
          )
          .map((r) => ({
            id: r.id,
            stroke: r.strokeNumber,
            club: r.clubType ? formatCompanionClubType(normalizeClubType(r.clubType)) : null,
            gain: Number.isFinite(r.strokesGained) ? r.strokesGained : null,
            penalties: r.penaltyStrokes,
            from: position(r.startLie, r.startDistanceYd, units),
            to: position(r.endLie, r.endDistanceYd, units),
          })),
      };
    }).sort((a, b) => a.number - b.number);
    const row = group.get(holes[0].number)![0];
    const measured = holes.filter((h) => h.total !== null);
    const first = [...measured].sort((a, b) => a.total! - b.total!);
    const focus = (first[0]?.total ?? 0) < 0 ? first[0] : (first.at(-1) ?? holes[0]);
    return {
      id,
      when: row.sessionDate.getTime(),
      label: (row.courseName || "Recorded session") + " · " + date.format(row.sessionDate),
      holes,
      focus: focus.number,
      pending: holes.reduce((n, h) => n + h.pending, 0),
      measured: holes.reduce((n, h) => n + h.shots.length - h.pending, 0),
    };
  }).sort((a, b) => b.when - a.when);
  return { rounds, unmapped };
}
export type HoleBreakdown = ReturnType<typeof strokesByHole>;
