import Link from "next/link";
import { InteractiveBag } from "@/app/dashboard/interactive-bag";
import { DashboardSpotlight } from "@/app/dashboard/dashboard-spotlight";
import { todayPlanAction } from "@/lib/mobile-today-briefing";
import { getTodayRound } from "@/lib/today-round-data";
import { TodayRoundView } from "../today/today-round-view";
import { DashboardSections } from "@/app/dashboard/dashboard-sections";
import styles from "@/app/dashboard/dashboard.module.css";
import { and, countDistinct, eq, or } from "drizzle-orm";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { getDb } from "@/db/client";
import { courses, holes, teeSets } from "@/db/schema";
import { DriverDevelopmentPanel } from "@/components/analysis/driver-development-panel";
import { FacePathClubSelector } from "@/app/dashboard/face-path-club-selector";
import { AppEmptyState } from "@/components/app/app-empty-state";
import { StatusTimeline, type StatusTimelineItem } from "@/components/app/status-timeline";
import { Button } from "@/components/ui/button";
import { PageHeader, PageShell, StatusPill } from "@/components/premium";
import { getDashboardData } from "@/app/dashboard/dashboard-data";
import {
  formatDate,
  formatHandicapTrend,
  formatScoreVsPar,
  integerFormatter,
  numberFormatter,
} from "@/app/dashboard/dashboard-formatters";
import { requireCurrentUserId } from "@/lib/current-user";
import { getCurrentPracticePlanSummary } from "@/lib/practice-planner";
import { formatHandicapValue } from "@/lib/round-handicap";
import { getSpeedCoachCardData } from "@/lib/speed-training-data";
import type { SpeedDevelopmentSummary } from "@/lib/speed-development";
import { TodayClubTrendsPanel } from "@/components/app/today-club-trends-panel";

export const dynamic = "force-dynamic";

function DashboardUnavailable() {
  return (
    <PageShell>
      <PageHeader
        title="Dashboard"
        description="Your saved golf overview is temporarily unavailable."
      />
      <AppEmptyState
        title="We couldn’t load your evidence"
        description="Try again shortly. Your saved sessions have not been changed."
        primaryAction={
          <Button asChild>
            <Link href="/dashboard">Try again</Link>
          </Button>
        }
        secondaryAction={
          <Button asChild variant="outline">
            <Link href="/today">Open Today</Link>
          </Button>
        }
      />
    </PageShell>
  );
}

async function dashboardCourseEvidence(userId: string) {
  // Same visible-course permission and measured hole/tee conditions used by Play.
  return getDb()
    .select({
      id: courses.id,
      name: courses.name,
      holes: countDistinct(holes.holeNumber),
      tees: countDistinct(teeSets.id),
    })
    .from(courses)
    .leftJoin(holes, eq(holes.courseId, courses.id))
    .leftJoin(teeSets, eq(teeSets.courseId, courses.id))
    .where(or(eq(courses.visibility, "shared"), and(eq(courses.createdByUserId, userId))))
    .groupBy(courses.id, courses.name);
}

export default async function DashboardPage() {
  if (!process.env.DATABASE_URL?.trim()) return <DashboardUnavailable />;
  const userId = await requireCurrentUserId();
  const [data, currentPlan, speed, courseRows, latestActivityRound] = await Promise.all([
    getDashboardData(),
    getCurrentPracticePlanSummary(userId),
    getSpeedCoachCardData(userId),
    dashboardCourseEvidence(userId),
    getTodayRound(userId),
  ]);
  const latest = data.recentSessions[0] ?? null;
  const focus = data.coachPreview;
  const clubType = data.bagPreview.find((club) => club.id === focus?.clubId)?.type;
  const practiceQuery = new URLSearchParams({ source: "dashboard", time: "15" });
  if (clubType) practiceQuery.set("club", clubType);
  const practiceHref = currentPlan
    ? `/practice?planId=${currentPlan.id}`
    : `/practice?${practiceQuery}`;
  const hasEvidence = data.stats.shotCount > 0;
  const planAction = todayPlanAction(currentPlan);
  const actionHref = latestActivityRound
    ? `/rounds/${latestActivityRound.session.id}`
    : hasEvidence
      ? (planAction?.href ?? practiceHref)
      : "/import";
  const actionLabel = latestActivityRound
    ? "Review latest round"
    : hasEvidence
      ? currentPlan
        ? (planAction?.label ?? "Open saved practice")
        : "Build focused practice"
      : "Import first session";
  const readyCourses = courseRows.filter((course) => course.holes > 0 && course.tees > 0);
  const course =
    readyCourses.find((course) => course.id === data.latestRound?.courseId) ?? readyCourses[0];
  const trustedCount = data.bagSummary.trustedClubCount;
  const metrics = [
    {
      pin: "shots",
      label: "Saved shots",
      value: integerFormatter.format(data.stats.shotCount),
      detail: `Across ${integerFormatter.format(data.stats.sessionCount)} ${data.stats.sessionCount === 1 ? "session" : "sessions"}`,
      href: "/shots",
    },
    {
      pin: "clubs",
      label: "Bag trust",
      value: `${trustedCount} / ${data.bagSummary.mappedClubCount}`,
      detail: "Trusted / mapped clubs",
      href: "/bag",
    },
    {
      pin: "sessions",
      label: "Session history",
      value: integerFormatter.format(data.stats.sessionCount),
      detail: latest
        ? `Latest · ${integerFormatter.format(latest.shotCount)} ${latest.shotCount === 1 ? "shot" : "shots"}`
        : "No saved sessions",
      href: "/sessions",
    },
    {
      pin: "handicap",
      label: "Scoring handicap",
      value:
        data.stats.combinedHandicap.value == null
          ? "—"
          : formatHandicapValue(data.stats.combinedHandicap.value),
      detail: data.stats.combinedHandicap.sampleSize
        ? formatHandicapTrend(data.stats.combinedHandicap)
        : "No eligible scores",
      href: "/handicap",
    },
  ].filter((metric) =>
    data.dashboardPins.includes(metric.pin as (typeof data.dashboardPins)[number]),
  );
  const work: StatusTimelineItem[] = [];
  if (currentPlan)
    work.push({
      id: `plan-${currentPlan.id}`,
      title: currentPlan.title,
      description: `${currentPlan.timeMinutes} minutes · ${currentPlan.focusClubs.join(", ") || "Full bag"}`,
      status: currentPlan.status.replaceAll("_", " "),
      kind: "practice",
      href: practiceHref,
    });
  if (latest)
    work.push({
      id: latest.id,
      title: "Latest saved session",
      timestamp: formatDate(latest.date),
      description: `${integerFormatter.format(latest.shotCount)} measured ${latest.shotCount === 1 ? "shot" : "shots"}`,
      kind: "import",
      href: `/sessions/${latest.id}`,
    });
  if (data.latestRound)
    work.push({
      id: `round-${data.latestRound.id}`,
      title: data.latestRound.courseName ?? data.latestRound.fileName ?? "Latest round",
      timestamp: formatDate(data.latestRound.date),
      description:
        data.latestRound.totalScore !== null && data.latestRound.totalPar !== null
          ? `${data.latestRound.totalScore} strokes · ${formatScoreVsPar(data.latestRound.totalScore, data.latestRound.totalPar)}`
          : "Scoring evidence needs review",
      status: "Round",
      kind: "round",
      href: `/rounds/${data.latestRound.id}`,
    });
  return (
    <PageShell>
      <div className={styles.dashboard} data-dashboard-ui>
        <PageHeader
          title="Dashboard"
          description={
            latest
              ? `Last session · ${formatDate(latest.date)}`
              : "Your practice, bag and scoring history"
          }
        />
        <DashboardSections />
        {metrics.length > 0 && (
          <dl data-pinned-stats className={styles.metrics}>
            {metrics.map((metric) => (
              <div key={metric.pin}>
                <dt>
                  <Link href={metric.href} className="focus-visible:outline-ring">
                    {metric.label}
                    <ArrowUpRight size={16} aria-hidden />
                    <span className="sr-only">
                      {" · "}
                      {metric.pin === "clubs"
                        ? "Open bag"
                        : metric.pin === "sessions"
                          ? "Browse sessions"
                          : metric.pin === "handicap"
                            ? "See scoring history"
                            : "Browse shots"}
                    </span>
                  </Link>
                </dt>
                <dd>{metric.value}</dd>
                <dd>{metric.detail}</dd>
              </div>
            ))}
          </dl>
        )}
        <DashboardSpotlight
          round={Boolean(latestActivityRound)}
          label={
            latestActivityRound
              ? "Latest round"
              : currentPlan
                ? "Your practice plan"
                : "Practice focus"
          }
          title={
            latestActivityRound
              ? (data.latestRound?.courseName ?? "Review your latest round")
              : (currentPlan?.title ??
                (focus
                  ? `${focus.clubName} · ${focus.issueLabel}`
                  : "Build your first club distances"))
          }
          detail={
            latestActivityRound
              ? "Open your scorecard to review each hole."
              : currentPlan
                ? [
                    `${currentPlan.timeMinutes} minutes`,
                    currentPlan.focusClubs.length
                      ? `${currentPlan.focusClubs.length} ${currentPlan.focusClubs.length === 1 ? "club" : "clubs"}`
                      : "Full bag",
                    currentPlan.status === "match_found"
                      ? "Ready to review"
                      : currentPlan.status.replaceAll("_", " "),
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : (focus?.reason ??
                  "Import your launch-monitor shots to see how far each club carries.")
          }
          href={actionHref}
          action={actionLabel}
          clubs={data.carryLadder.slice(0, 5)}
          units={data.bagUnits}
        />
        <InteractiveBag clubs={data.bagClubs} units={data.bagUnits} />
        <TodayClubTrendsPanel mode="dashboard" />
        {latestActivityRound ? <TodayRoundView round={latestActivityRound} /> : null}
        {latestActivityRound ? (
          <div id="today-practice-progress" className="scroll-mt-24 border-t border-border pt-5">
            <h2 className="text-xl font-semibold">Practice & progress</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Your saved plan and wider golf overview.
            </p>
          </div>
        ) : null}
        <section id="practice" aria-label="Recommended practice">
          {!hasEvidence ? (
            <AppEmptyState
              className="gap-3 rounded-2xl border-border bg-card p-4 shadow-none sm:p-5"
              title="Start with a session"
              description="Upload a CSV or connect Rapsodo, confirm clubs and review data quality. Sharing remains optional."
              primaryAction={
                <Button asChild className="min-h-11">
                  <Link href="/import">Import first session</Link>
                </Button>
              }
              secondaryAction={
                currentPlan ? (
                  <Button asChild variant="outline" className="min-h-11">
                    <Link href={practiceHref}>Open saved practice</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className={styles.panel}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2>
                  {currentPlan?.title ??
                    (focus
                      ? `${focus.clubName} · ${focus.issueLabel}`
                      : "Build your first useful baseline")}
                </h2>
                <StatusPill tone={focus ? "green" : "slate"}>
                  {currentPlan
                    ? currentPlan.status.replaceAll("_", " ")
                    : focus
                      ? `${focus.sampleSize} stock shots`
                      : "No practice priority yet"}
                </StatusPill>
              </div>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {currentPlan
                  ? `${currentPlan.timeMinutes} minutes · ${currentPlan.focusClubs.join(", ") || "Full bag"}`
                  : focus && !latestActivityRound
                    ? focus.drill
                    : (focus?.reason ??
                      "Import a session, confirm the clubs and review its quality before choosing a measured target.")}
              </p>
              {focus && !currentPlan ? (
                <p className="mt-2 text-sm leading-6">
                  {latestActivityRound && `${focus.drill} `}Allow 15 minutes. Import the result to
                  compare this club’s shots.
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <Button asChild className="min-h-11">
                  <Link href={planAction?.href ?? practiceHref}>
                    {currentPlan
                      ? (planAction?.label ?? "Open saved practice")
                      : "Build focused practice"}
                  </Link>
                </Button>
                {focus ? (
                  <Link
                    className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline"
                    href={`/bag/${focus.clubId}/analytics`}
                  >
                    Review supporting club evidence
                  </Link>
                ) : null}
              </div>
            </div>
          )}
        </section>

        <section
          id="driver-speed"
          tabIndex={-1}
          className={styles.panel}
          aria-label="Driver and speed evidence"
        >
          <DashboardSpeedDevelopmentCard development={speed.development} />
          <details className={styles.disclosure}>
            <summary>
              Latest Driver session and confidence
              <ChevronDown size={16} aria-hidden />
            </summary>
            <DriverDevelopmentPanel compact />
          </details>
        </section>
        <section id="delivery" tabIndex={-1} className={styles.panel}>
          <h2>Club delivery</h2>
          <FacePathClubSelector pathTrend={data.pathTrend} />
        </section>
        <div className={styles.followUp}>
          <section id="readiness" tabIndex={-1} className={styles.panel}>
            <h2>Round readiness</h2>
            <ul className="mt-3 divide-y">
              {[
                {
                  label: "Mapped course and tees",
                  value: course
                    ? `${course.name} · ${course.holes} mapped ${course.holes === 1 ? "hole" : "holes"} · ${course.tees} tee ${course.tees === 1 ? "set" : "sets"}`
                    : "No accessible course with mapped holes and tees",
                  href: course ? `/play?courseId=${course.id}` : "/courses",
                  action: course ? "Choose course and tees" : "Find or map a course",
                },
                {
                  label: "Trusted bag",
                  value: `${trustedCount} / ${data.bagSummary.mappedClubCount} mapped clubs have trusted stock evidence`,
                  href: "/bag",
                  action: trustedCount ? "Review bag gaps" : "Build stock distances",
                },
                {
                  label: "Recent evidence",
                  value: latest
                    ? `${formatDate(latest.date)} · ${latest.shotCount} shots`
                    : "No saved session yet",
                  href: latest ? `/sessions/${latest.id}` : "/import",
                  action: latest ? "Review latest session" : "Import a session",
                },
              ].map((item) => (
                <li key={item.label} className={styles.readinessRow}>
                  <div className="min-w-0">
                    <h3 className="font-medium">{item.label}</h3>
                    <p className="mt-1 break-words text-sm leading-6 text-muted-foreground">
                      {item.value}
                    </p>
                  </div>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline"
                  >
                    {item.action}
                  </Link>
                </li>
              ))}
            </ul>
            <Button asChild className="mt-3 min-h-11">
              <Link href={course ? `/play?courseId=${course.id}` : "/play"}>
                Prepare a round
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </Button>
          </section>
          <section id="current-work" tabIndex={-1} className={styles.panel}>
            <h2 className="mb-4">Current work</h2>
            <StatusTimeline
              className="[&_[data-timeline-kind]>a]:mr-0"
              items={work}
              empty={
                <p className="text-sm text-muted-foreground">
                  No saved work yet. Your sessions, plans and rounds will appear here.
                </p>
              }
            />
          </section>
        </div>
      </div>
    </PageShell>
  );
}
function DashboardSpeedDevelopmentCard({ development }: { development: SpeedDevelopmentSummary }) {
  const nextIngredient =
    development.project.ingredients.find((ingredient) => ingredient.status === "needs_work") ??
    development.project.ingredients.find((ingredient) => ingredient.status === "unmeasured") ??
    null;
  const nextLevel = development.ladder.nextLevelMph;
  const speedIngredient = development.project.ingredients.find(
    (ingredient) => ingredient.key === "speed",
  );
  const ballSpeedIngredient = development.project.ingredients.find(
    (ingredient) => ingredient.key === "ball_speed",
  );
  const currentCarry = development.project.currentBestCarryYd;
  const carryGap = development.project.gapYd;
  const nextRecommendedDate = development.readiness.nextRecommendedDateIso
    ? new Date(development.readiness.nextRecommendedDateIso)
    : null;

  return (
    <div data-dashboard-speed-development>
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-80">
          <div className="flex flex-wrap items-center gap-2">
            <h2>{development.project.label}</h2>
            <StatusPill tone={development.readiness.tone}>{development.readiness.label}</StatusPill>
          </div>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {development.project.coachMessage}
          </p>
        </div>
        <Button asChild variant="outline" className="min-h-11 shadow-none">
          <Link href="/speed" prefetch={false}>
            Open Speed Centre
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </header>
      <div className="mt-4">
        <dl className={styles.readouts}>
          {development.funnel.map((stage) => (
            <div key={stage.key}>
              <dt className="text-sm text-muted-foreground">{stage.label}</dt>
              <dd data-missing={stage.valueMph === null || undefined}>
                {stage.valueMph === null
                  ? "Unmeasured"
                  : `${numberFormatter.format(stage.valueMph)} mph`}
              </dd>
              <dd className="mt-1 text-xs leading-5 text-muted-foreground">
                {stage.sampleSize} {stage.sampleSize === 1 ? "reading" : "readings"} ·{" "}
                {stage.source}
              </dd>
            </div>
          ))}
        </dl>
        <p className="my-3 text-xs leading-5 text-muted-foreground">
          No-ball ceiling, transfer, playing speed and course evidence remain separate. Summary as
          of {formatDate(new Date(development.generatedAtIso))}.
        </p>
        <details className={styles.disclosure}>
          <summary>
            Targets and training readiness
            <ChevronDown size={16} aria-hidden />
          </summary>
          <dl className={styles.readouts}>
            <SpeedDevelopmentReadout
              label="Project carry"
              value={
                currentCarry === null
                  ? "Needs evidence"
                  : `${numberFormatter.format(currentCarry)} yd`
              }
              detail={
                currentCarry === null
                  ? `Add measured driver carry to track the ${development.project.targetCarryYd} yd target.`
                  : carryGap !== null && carryGap > 0
                    ? `${numberFormatter.format(carryGap)} yd to ${development.project.targetCarryYd} yd.`
                    : `${development.project.targetCarryYd} yd target reached in the current evidence.`
              }
            />
            <SpeedDevelopmentReadout
              label="Next physical target"
              value={
                nextLevel !== null
                  ? `${nextLevel} mph`
                  : speedIngredient
                    ? speedIngredient.target
                    : "Maintain gains"
              }
              detail={
                nextLevel !== null
                  ? "Hold the level across three qualifying speed sessions."
                  : speedIngredient
                    ? `Playing speed: ${speedIngredient.current}.`
                    : "Driver speed target needs measured evidence."
              }
            />
            <SpeedDevelopmentReadout
              label="Next performance target"
              value={ballSpeedIngredient?.target ?? nextIngredient?.target ?? "Maintain gains"}
              detail={
                ballSpeedIngredient
                  ? `Ball speed: ${ballSpeedIngredient.current}.`
                  : nextIngredient
                    ? `${nextIngredient.label}: ${nextIngredient.current}.`
                    : "Every currently measured Project ingredient is on track."
              }
            />
            <SpeedDevelopmentReadout
              label="Speed readiness"
              value={`${development.readiness.score}/100`}
              detail={`${development.readiness.recommendation}${
                nextRecommendedDate && Number.isFinite(nextRecommendedDate.getTime())
                  ? ` Next recommended ${formatDate(nextRecommendedDate)}.`
                  : ""
              }`}
            />
          </dl>
        </details>
      </div>
    </div>
  );
}

function SpeedDevelopmentReadout({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
      <dd>{detail}</dd>
    </div>
  );
}
