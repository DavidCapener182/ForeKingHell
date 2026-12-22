import type { CourseTwinManifest } from "./course-twin-contract";
import type { CourseTwinStrategyClub } from "./course-twin-strategy";
import type { MobilePlanIntent } from "./course-twin-mobile-plan";

/** Use the declared layout, since incomplete mapping can also leave nine visible holes. */
export function roundPlanHoleCount(manifest: Pick<CourseTwinManifest, "quality">) {
  return manifest.quality.expectedHoles === 9 ? 9 : 18;
}

export type RoundPlanHole = {
  holeNumber: number;
  intent: MobilePlanIntent;
  status: "ready" | "unavailable";
  clubId: string | null;
  clubType: string | null;
  carryMedianYd: number | null;
  confidence: CourseTwinStrategyClub["confidence"] | null;
  hazardChance: number | null;
  modelVersion: "dispersion-monte-carlo-v1";
  disclosure: string;
  reason: string | null;
};
