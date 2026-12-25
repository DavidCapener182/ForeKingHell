import type { QuickBagClub } from "@/app/quick-bag/quick-bag-client";
import { formatClubType } from "@/lib/club-format";
import { normalizeClubType } from "@/lib/club-type";
import { mobileBagRows } from "@/lib/mobile-bag-rows";
import { yardsToDisplay, type DistanceUnitPreference } from "@/lib/units";

export const MIN_TARGET_YD = 40;
export const MAX_TARGET_YD = 650;

export function plannerTarget(value: unknown) {
  if (typeof value !== "string" || !/^\d{1,3}(?:\.\d{1,2})?$/.test(value)) return null;
  const yards = Number(value);
  return yards >= MIN_TARGET_YD && yards <= MAX_TARGET_YD ? yards : null;
}

export function buildTargetLadder(clubs: QuickBagClub[], unit: DistanceUnitPreference) {
  // Controls and labels use the same whole units so a displayed boundary is always inclusive.
  const distance = (yards: number | null) =>
    yards !== null && Number.isFinite(yards) && yards > 0
      ? Math.round(yardsToDisplay(yards, unit))
      : null;
  const rows = mobileBagRows(clubs).flatMap((club) => {
    const carry = distance(club.trustedCarryYd);
    if (!carry || club.evidenceKind === "touch" || !(club.sampleSize > 0)) return [];
    const a = distance(club.lowYd);
    const b = distance(club.highYd);
    const range =
      a !== null && b !== null && club.sampleSize >= 2
        ? { low: Math.min(a, b), high: Math.max(a, b) }
        : null;
    return [
      {
        id: club.id,
        label: club.label,
        shortLabel: formatClubType(normalizeClubType(club.clubType ?? club.label)),
        equipment: club.equipmentLabel,
        sample: club.sampleSize,
        confidence: club.confidence,
        carry,
        play: distance(club.playNumberYd),
        range,
      },
    ];
  });
  if (!rows.length) return null;
  const min = Math.max(
    1,
    Math.floor(Math.min(...rows.map((r) => Math.min(r.carry, r.range?.low ?? r.carry))) / 5) * 5 -
      5,
  );
  const max =
    Math.ceil(Math.max(...rows.map((r) => Math.max(r.carry, r.range?.high ?? r.carry))) / 5) * 5 +
    5;
  const start = Math.round(yardsToDisplay(150, unit));
  return {
    rows,
    min,
    max,
    initial: start >= min && start <= max ? start : rows[Math.floor(rows.length / 2)]!.carry,
  };
}

type LadderRow = NonNullable<ReturnType<typeof buildTargetLadder>>["rows"][number];

export function matchStockCarries(rows: LadderRow[], target: number) {
  const matches = rows.map((row) => ({
    ...row,
    gap: row.carry - target,
    inside: !!row.range && row.range.low <= target && target <= row.range.high,
  }));
  const closest = matches.reduce((best, row) => {
    const order =
      Math.abs(row.gap) - Math.abs(best.gap) ||
      best.confidence - row.confidence ||
      best.sample - row.sample;
    return order < 0 ? row : best;
  });
  return { matches, closest, inRange: matches.filter((row) => row.inside) };
}
