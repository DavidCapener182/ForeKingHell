import "server-only";
import { getCourseTwinManifest } from "@/lib/course-twin-data";

/** Optional imagery must not turn a storage outage into an unavailable Play briefing. */
export async function getOptionalPlayManifest(userId: string, courseId: string) {
  try {
    return await getCourseTwinManifest({ userId, courseId });
  } catch {
    return null;
  }
}
