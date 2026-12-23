import { isShotEvidenceEligible, type ShotReviewStatus } from "@/lib/shot-review";

export const COURSE_TWIN_SHAPE_LOOKBACK_DAYS = 30;
export const COURSE_TWIN_SHAPE_SHOTS_PER_CLUB = 50;

const DAY_MS = 24 * 60 * 60 * 1_000;

/** Play uses three calendar months. The planning model has its own, shorter window. */
export function courseTwinPlayShotCutoff(now: Date) {
  const cutoff = new Date(now);
  // Day zero is the last day of the previous month. Clamp 31 May to 28/29 February.
  cutoff.setUTCMonth(now.getUTCMonth() - 3 + 1, 0);
  cutoff.setUTCDate(Math.min(now.getUTCDate(), cutoff.getUTCDate()));
  return cutoff;
}

type CourseTwinRecentShot = {
  clubId: string | null;
  qualityTag: string | null;
  reviewStatus?: ShotReviewStatus | null;
  shotAt: Date;
  shotCategory: string | null;
};

export function selectCourseTwinRecentShots<T extends CourseTwinRecentShot>(
  shots: T[],
  options: {
    now?: Date;
    lookbackDays?: number;
    maxPerClub?: number;
  } = {},
) {
  const now = options.now ?? new Date();
  const lookbackDays = options.lookbackDays ?? COURSE_TWIN_SHAPE_LOOKBACK_DAYS;
  const maxPerClub = options.maxPerClub ?? COURSE_TWIN_SHAPE_SHOTS_PER_CLUB;
  const cutoff = now.getTime() - lookbackDays * DAY_MS;
  const counts = new Map<string, number>();

  return [...shots]
    .sort((left, right) => right.shotAt.getTime() - left.shotAt.getTime())
    .filter((shot) => {
      if (!shot.clubId || shot.shotCategory?.toLowerCase() !== "full") return false;
      if (!isShotEvidenceEligible(shot)) return false;
      if (
        shot.reviewStatus !== "restored" &&
        shot.qualityTag?.trim().toLowerCase().startsWith("exclude")
      ) {
        return false;
      }
      const shotAt = shot.shotAt.getTime();
      if (!Number.isFinite(shotAt) || shotAt < cutoff || shotAt > now.getTime()) return false;
      const count = counts.get(shot.clubId) ?? 0;
      if (count >= maxPerClub) return false;
      counts.set(shot.clubId, count + 1);
      return true;
    });
}
