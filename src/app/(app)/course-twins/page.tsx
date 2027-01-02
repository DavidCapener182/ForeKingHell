import { getCourseVisits } from "@/lib/course-visit-data";
import Link from "next/link";
import { MapPinned } from "lucide-react";
import styles from "@/app/course-twins/course-twin-catalogue.module.css";
import { CourseTwinCatalogue } from "@/app/course-twins/course-twin-catalogue";
import { PageHeader, PageShell } from "@/components/premium";
import { Button } from "@/components/ui/button";
import { listAvailableCourseTwins } from "@/lib/course-twin-data";
import { requireCurrentUserId } from "@/lib/current-user";

export const dynamic = "force-dynamic";

export default async function CourseTwinCataloguePage() {
  const userId = await requireCurrentUserId();
  const available = await listAvailableCourseTwins(userId);
  const profiles = await getCourseVisits(
    userId,
    available.map((twin) => twin.courseId),
  );
  const twins = available.map((twin) => {
    const profile = profiles.get(twin.courseId);
    const visit = profile?.visit;
    const routing = profile?.routing;
    const revisit =
      visit?.revisit && (!twin.mappedHoles || visit.revisit.number <= twin.mappedHoles)
        ? { ...visit.revisit, context: visit.format }
        : null;
    return {
      ...twin,
      revisit,
      routing:
        routing && (!twin.mappedHoles || routing.holes === twin.mappedHoles) ? routing : null,
    };
  });
  return (
    <PageShell contentClassName="gap-3 sm:gap-4 lg:gap-5">
      <PageHeader
        title="Course Twin"
        className={styles.header}
        description="Grade B uses real terrain with approximate putting contours."
        actions={
          <Button asChild variant="outline">
            <Link href="/courses" prefetch={false}>
              <MapPinned className="size-4" aria-hidden />
              All courses
            </Link>
          </Button>
        }
      />
      <CourseTwinCatalogue twins={twins} />
    </PageShell>
  );
}
