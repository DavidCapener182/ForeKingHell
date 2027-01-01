import type { ShotPatternPoint } from "./shot-pattern-chart-data";
import { formatStoredYards, type DistanceUnitPreference } from "./units";

type Landing = Pick<ShotPatternPoint, "carryYd" | "sideCarryYd" | "trusted" | "alignmentFlagged">;
const valid = (p: Landing): p is Landing & { carryYd: number; sideCarryYd: number } =>
  p.trusted &&
  !p.alignmentFlagged &&
  p.carryYd !== null &&
  p.carryYd >= 0 &&
  Number.isFinite(p.carryYd) &&
  p.sideCarryYd !== null &&
  Number.isFinite(p.sideCarryYd);

// All cards on the page use one scale. Grow it for long or wide shots rather
// than pinning an outlier to the edge or making each session look equally tight.
export function sessionLandingMaps(groups: Map<string, Landing[]>, units: DistanceUnitPreference) {
  let carry = 300,
    side = 40;
  for (const entries of groups.values())
    for (const p of entries)
      if (valid(p)) {
        carry = Math.max(carry, Math.ceil(p.carryYd / 25) * 25);
        side = Math.max(side, Math.ceil(Math.abs(p.sideCarryYd) / 10) * 10);
      }
  const corridor = 10;
  const charts = new Map<string, SessionLandingMap>();
  for (const [id, entries] of groups) {
    let count = 0,
      inside = 0;
    const cells = new Map<number, Cell>();
    for (const p of entries) {
      if (!valid(p)) continue;
      count++;
      const near = Math.abs(p.sideCarryYd) <= corridor;
      if (near) inside++;
      const x = 15 + Math.round((15 * p.sideCarryYd) / side);
      const y = 16 - Math.round((16 * p.carryYd) / carry);
      const key = (x * 17 + y) * 2 + Number(near);
      const cell = cells.get(key);
      if (cell) cell.count++;
      else cells.set(key, { x, y, near, count: 1 });
    }
    if (count)
      charts.set(id, {
        cells: [...cells.values()],
        inside,
        count,
        band: (60 * corridor) / side,
        target: formatStoredYards(corridor, units),
        height: formatStoredYards(carry, units),
        width: formatStoredYards(side, units),
      });
  }
  return charts;
}

type Cell = { x: number; y: number; near: boolean; count: number };
export type SessionLandingMap = {
  cells: Cell[];
  inside: number;
  count: number;
  band: number;
  target: string;
  height: string;
  width: string;
};
