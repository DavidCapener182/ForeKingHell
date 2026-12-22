import { getActivePlanKeyForUser } from "@/lib/billing";
import { getProTrialEligibility } from "@/lib/billing-pro-trial";
import { planHasFeature } from "@/lib/plan-access";
import { CourseTwinRoundPlan } from "@/app/play/[courseId]/course-twin-round-plan";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import mobileStyles from "@/app/play/[courseId]/course-twin-mobile.module.css";
import { CourseTwinRuntime } from "@/app/play/[courseId]/course-twin-runtime";
import { Button } from "@/components/ui/button";
import { requireCurrentUserId } from "@/lib/current-user";
import { getCourseTwinManifest, getCourseTwinReplay } from "@/lib/course-twin-data";

export const dynamic = "force-dynamic";

export default async function CourseTwinPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{
    sessionId?: string;
    tournamentId?: string;
    roundNumber?: string;
    mode?: string;
    hole?: string;
  }>;
}) {
  const [{ courseId }, query, userId] = await Promise.all([
    params,
    searchParams,
    requireCurrentUserId(),
  ]);
  const manifest = await getCourseTwinManifest({ userId, courseId });
  if (!manifest) notFound();
  if (query.mode === "plan") {
    const plan = await getActivePlanKeyForUser(userId);
    const trial = await getProTrialEligibility(userId, plan);
    return (
      <CourseTwinRoundPlan
        manifest={manifest}
        initialHoleNumber={parseHoleNumber(query.hole)}
        pro={planHasFeature(plan, "course_twin_round_plan")}
        persistenceAvailable={trial.storageReady}
        trialEligible={trial.eligible && trial.configured}
      />
    );
  }
  const replay = await getCourseTwinReplay({
    userId,
    courseId,
    sessionId: query.sessionId,
    manifest,
  });

  return (
    <main
      id="main-content"
      data-course-twin-viewport
      className={`${mobileStyles.viewport} relative min-h-[calc(100dvh-3.5rem)] w-full overflow-x-hidden bg-[#07150e] xl:h-[calc(100dvh-3.5rem)] xl:min-h-0 xl:overflow-hidden [&:has([data-course-twin-low-power-fallback])]:h-auto [&:has([data-course-twin-low-power-fallback])]:overflow-visible`}
    >
      <Link
        href="/course-twins"
        prefetch={false}
        data-course-twin-exit
        className={mobileStyles.exitButton}
        aria-label="Exit Course Twin"
      >
        <ArrowLeft className="size-5" aria-hidden="true" />
        <span className="sr-only">Exit Course Twin</span>
      </Link>
      <div
        data-course-twin-desktop-nav
        className={`${mobileStyles.desktopNav} absolute bottom-4 left-4 z-30`}
      >
        <Button asChild variant="secondary" className="min-h-11 rounded-full shadow-lg">
          <Link href={`/courses/${courseId}/holes`} prefetch={false}>
            <ArrowLeft className="size-4" />
            Edit hole map
          </Link>
        </Button>
      </div>
      <CourseTwinRuntime
        manifest={manifest}
        replay={replay}
        tournamentId={query.tournamentId}
        tournamentRoundNumber={parseRoundNumber(query.roundNumber)}
        initialMode={
          query.mode === "strategy" || query.mode === "play"
            ? query.mode
            : query.mode === "replay" || query.sessionId
              ? replay
                ? "replay"
                : "strategy"
              : undefined
        }
        initialHoleNumber={parseHoleNumber(query.hole)}
      />
    </main>
  );
}

function parseRoundNumber(value: string | undefined) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 20 ? number : 1;
}

function parseHoleNumber(value: string | undefined) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 18 ? number : undefined;
}
