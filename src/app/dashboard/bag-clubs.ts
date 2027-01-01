import { clubSortValue, formatCompanionClubType, isTrackedClubType } from "@/lib/club-format";
import { normalizeClubType } from "@/lib/club-type";
import {
  calculateStockCarryTrend,
  selectStockYardageShots,
  type StockShot,
  type StockYardage,
} from "@/lib/stock-yardage";
import type { ShortGameTouchSummary } from "@/lib/short-game";

type Equipment = { id: string; type: string; brand: string | null; model: string | null };
type Measured = {
  id: string;
  isShortGameTouch: boolean;
  stock: StockYardage;
  touch: ShortGameTouchSummary;
};

export function dashboardBagClubs(
  equipment: Equipment[],
  measured: Measured[],
  shots: Map<string, StockShot[]>,
) {
  const indexed = new Map(measured.map((club) => [club.id, club]));
  return equipment
    .filter((club) => isTrackedClubType(club.type) || normalizeClubType(club.type) === "putter")
    .sort((a, b) => clubSortValue(a.type) - clubSortValue(b.type) || a.id.localeCompare(b.id))
    .map(({ id, type, brand, model }) => {
      const key = normalizeClubType(type);
      const kind =
        key === "driver"
          ? "driver"
          : key === "putter"
            ? "putter"
            : /^\dw$/.test(key)
              ? "wood"
              : /^(\dh|hybrid)$/.test(key)
                ? "hybrid"
                : "iron";
      const code =
        kind === "driver"
          ? "D"
          : kind === "putter"
            ? "PT"
            : key === "hybrid"
              ? "HY"
              : key.slice(0, 3).toUpperCase();
      const record = indexed.get(id);
      const touch = record?.isShortGameTouch ?? false;
      const data = kind === "putter" ? null : touch ? record?.touch : record?.stock;
      const sample = data?.sampleSize ?? 0;
      const stock = sample && !touch ? record?.stock : null;
      const recent = shots.get(id) ?? [];
      const trend = stock ? calculateStockCarryTrend(recent, 50, { clubType: type }) : null;
      const carries = stock
        ? selectStockYardageShots(recent, 12, { clubType: type })
            .cleanShots.flatMap((shot) => (shot.carryYd != null ? [shot.carryYd] : []))
            .reverse()
        : [];
      return {
        id,
        kind,
        code,
        label: formatCompanionClubType(key),
        model: [brand, model].filter(Boolean).join(" "),
        carry: data?.carryMedianYd ?? null,
        sample,
        touch,
        confidence: stock?.confidenceScore ?? null,
        quality: stock?.label ?? null,
        trend:
          trend?.deltaYd != null
            ? {
                delta: trend.deltaYd,
                latest: trend.latestSampleSize,
                previous: trend.previousSampleSize,
              }
            : null,
        carries,
      };
    });
}
export type BagClub = ReturnType<typeof dashboardBagClubs>[number];
