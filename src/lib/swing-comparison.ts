import type { ShotPatternPoint } from "@/lib/shot-pattern-chart-data";
import {
  feetToDisplay,
  formatStoredApexFeet,
  distanceUnitLabel,
  yardsToDisplay,
  type DistanceUnitPreference,
} from "@/lib/units";

export type ComparisonSwing = Pick<
  ShotPatternPoint,
  | "id"
  | "clubLabel"
  | "shotNumber"
  | "carryYd"
  | "sideCarryYd"
  | "apexFt"
  | "alignmentFlagged"
  | "totalYd"
>;

function usable(value: number | null) {
  return value !== null && Number.isFinite(value) && value >= 0 ? value : null;
}

export function swingMeasures(shot: ComparisonSwing) {
  const carry = usable(shot.carryYd);
  const side =
    !shot.alignmentFlagged && Number.isFinite(shot.sideCarryYd) ? shot.sideCarryYd : null;
  const apex = usable(shot.apexFt);
  return {
    carry,
    side,
    apex,
    landing: carry !== null && side !== null ? { carry, side } : null,
    flight: carry !== null && carry > 0 && apex !== null ? { carry, apex } : null,
  };
}

// Keep both views on fixed axes while moving through the filtered swings.
export function swingAxes(shots: readonly ComparisonSwing[]) {
  let minCarry = Infinity;
  let maxCarry = 0;
  let side = 20;
  let apex = 10;
  for (const shot of shots) {
    const point = swingMeasures(shot);
    if (point.landing) {
      minCarry = Math.min(minCarry, point.landing.carry);
      side = Math.max(side, Math.abs(point.landing.side));
    }
    if (point.flight) apex = Math.max(apex, point.flight.apex);
    if (point.carry !== null) maxCarry = Math.max(maxCarry, point.carry);
  }
  const high = Math.max(10, Math.ceil((maxCarry + 2) / 5) * 5);
  const low =
    minCarry === Infinity
      ? 0
      : Math.max(0, Math.min(high - 15, Math.floor((minCarry - 2) / 5) * 5));
  return { high, low, side: Math.ceil(side / 5) * 5, apex };
}

export function swingDifference(
  current: ComparisonSwing,
  reference: ComparisonSwing,
  unit: DistanceUnitPreference = "yards",
  view: "flight" | "landing" = "landing",
) {
  const a = swingMeasures(current);
  const b = swingMeasures(reference);
  const difference = (delta: number) => Math.round(yardsToDisplay(delta, unit) * 10) / 10;
  const label = distanceUnitLabel(unit);
  const parts: string[] = [];
  if (a.carry !== null && b.carry !== null) {
    const carry = difference(a.carry - b.carry);
    parts.push(
      carry === 0
        ? "Same carry"
        : `${Math.abs(carry)} ${label} ${carry > 0 ? "more" : "less"} carry`,
    );
  }
  if (view === "flight" && a.flight && b.flight) {
    const height = a.flight.apex - b.flight.apex;
    parts.push(
      Math.abs(feetToDisplay(height, unit)) < 0.05
        ? "Same apex"
        : formatStoredApexFeet(Math.abs(height), unit) + (height > 0 ? " higher" : " lower"),
    );
  }
  if (view === "landing" && a.side !== null && b.side !== null) {
    const miss = difference(Math.abs(a.side) - Math.abs(b.side));
    parts.push(
      miss === 0
        ? "Same distance from the line"
        : `${Math.abs(miss)} ${label} ${miss < 0 ? "closer to" : "farther from"} the line`,
    );
  }
  return parts.join(" · ");
}
