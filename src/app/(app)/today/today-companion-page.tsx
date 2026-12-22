import { ShotSummary } from "./shot-summary";
import styles from "./today-companion.module.css";
import { isRoundSessionType } from "@/lib/round-sessions";
import { TodayPanelNav } from "@/components/app/today-panel-nav";
import { selectedTodayPanel, todayPanelHref } from "@/lib/today-panels";
import { TodayClubTrendsPanel } from "@/components/app/today-club-trends-panel";
import { currentBagClubs } from "@/lib/club-format";
import { getTodayRound } from "@/lib/today-round-data";
import { TodayRoundView } from "./today-round-view";
import { TodayHydrationBoundary } from "@/components/app/today-hydration-boundary";
import { TodayProgressReport } from "@/components/app/today-progress-report";
import { buildTodayProgress } from "@/lib/today-progress";
import { getTodayProgressHistory } from "@/lib/today-progress-data";
import { TodayWorkspaceTabs } from "@/app/today/today-workspace-tabs";
import { TodayDataQuality } from "@/app/today/today-data-quality";
import { getTodayShotDetailRows } from "@/lib/today-shot-detail-data";
import { Button } from "@/components/ui/button";
import { DriverDevelopmentPanel } from "@/components/analysis/driver-development-panel";
import { MobileTodayActivities } from "@/components/app/mobile-today-activities";
import { MobileTodayChangeDetail } from "@/components/app/mobile-today-change";
import { MobileTodayPracticeReview } from "@/components/app/mobile-today-review";
import { buildTodayHighlights, practiceFlight } from "@/lib/today-highlights";
import { BestShotsEntry } from "@/components/app/best-shots-entry";
import { buildMobileTodayReview, practiceDateKey } from "@/lib/mobile-today-review";
import { ClubProgressPanel } from "@/app/today/progress-visuals";
import { buildMobileTodayChange } from "@/lib/mobile-today-briefing";
import { formatCompanionClubType } from "@/lib/club-format";
import { Flag, Upload, Activity, Trophy, Target } from "lucide-react";
import { MobileTodayGreeting } from "@/components/app/mobile-today-greeting";
import { MobileHomeOverview } from "@/components/app/mobile-home-overview";
import { MobileSection } from "@/components/app/mobile-screen";
import { MobileGroupedList, MobileListRow } from "@/components/app/mobile-primitives";
import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { ArrowUpRight, ChevronRight, ShieldAlert } from "lucide-react";

import { LazyMobileShotPatternCharts as MobileShotPatternCharts } from "@/components/app/lazy-mobile-shot-pattern-charts";
import { TodayPrimaryAnswer } from "@/components/app/today-primary-answer";
import { MobileAppShell, MobileTopBar } from "@/components/app/mobile-app-shell";
import { PageShell } from "@/components/app/page-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getDb } from "@/db/client";
import { sessions, clubs } from "@/db/schema";
import { requireCurrentUserId } from "@/lib/current-user";
import { getCurrentPracticePlanSummary, getPracticePlannerContext } from "@/lib/practice-planner";
import { buildShotPatternPoints } from "@/lib/shot-pattern-chart-data";
import { buildTodayRecommendation, resolveTodayPrimaryState } from "@/lib/today-primary-state";
import { getTodayActivity } from "@/lib/today-activity-data";
import { getTodayPracticeData } from "@/lib/today-session-data";

export default async function TodayCompanionPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!process.env.DATABASE_URL?.trim()) {
    return (
      <PageShell>
        <MobileAppShell>
          <MobileTopBar title="Today" />
          <Alert>
            <AlertTitle>Today is temporarily unavailable</AlertTitle>
            <AlertDescription>
              Your saved evidence could not be loaded. Try again shortly.
            </AlertDescription>
          </Alert>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link href="/today">Try Today again</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/offline">Open saved golf</Link>
            </Button>
          </div>
        </MobileAppShell>
        <TodayHydrationBoundary />
      </PageShell>
    );
  }

  const userId = await requireCurrentUserId();
  const now = new Date();
  const params = (await searchParams) ?? {};
  const panel = selectedTodayPanel(params);
  const dateParam = Array.isArray(params?.date) ? params.date[0] : params?.date;
  const sessionParam = Array.isArray(params?.session) ? params.session[0] : params?.session;
  const clubParam = Array.isArray(params?.club) ? params.club[0] : params?.club;
  const selectedDate = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : undefined;
  const [context, currentPlan, activeRound, recent, latestRound, latestData] = await Promise.all([
    getPracticePlannerContext(userId, { compactTraining: true, includeSpeed: false }),
    getCurrentPracticePlanSummary(userId),
    getInProgressRound(userId),
    panel === "home" ? getTodayActivity(userId) : [],
    panel === "home" ? getTodayRound(userId, params) : null,
    getTodayPracticeData({
      date: selectedDate,
      sessionId: sessionParam && sessionParam !== "all" ? sessionParam : undefined,
      club: clubParam,
      scope: sessionParam && sessionParam !== "all" ? "session" : "day",
      practiceOnly: false,
      includeClubProgress: panel === "patterns",
    }).catch(() => null),
  ]);
  const recommendation = buildTodayRecommendation(context);
  const latestShots = latestData?.rawShots ?? [];
  const roundOnly =
    latestShots.length > 0 && latestShots.every((shot) => isRoundSessionType(shot.sessionType));
  const confidenceWarning = context.bag.issues.find(
    (issue) => !issue.startsWith("Bag trust is building"),
  );
  const recommendationState = resolveTodayPrimaryState({
    currentPlan: null,
    activeRound: null,
    recommendation,
    latestData: null,
  });
  const reviewContext = selectedDate
    ? "selected"
    : latestData && latestData.dateKey !== practiceDateKey(now)
      ? "latest"
      : "today";
  const evidenceDate = latestData
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Europe/London",
      }).format(new Date(`${latestData.dateKey}T12:00:00Z`))
    : undefined;
  const review = buildMobileTodayReview(
    latestData,
    now,
    selectedDate ?? latestData?.dateKey,
    reviewContext,
  );
  const nextPracticeState =
    recommendation.confidence === "Low"
      ? {
          ...recommendationState,
          href: `/practice?intent=confidence&club=${encodeURIComponent(recommendation.clubType ?? "")}&time=${recommendation.minutes}&source=today`,
        }
      : recommendationState;
  const nextAction = resolveTodayPrimaryState({
    currentPlan,
    activeRound,
    recommendation,
    latestData: null,
  });
  const mainState = review
    ? { ...review.state, href: todayPanelHref(params, "analysis") + "#today-practice-review" }
    : nextAction.status === "Low"
      ? nextPracticeState
      : nextAction;
  // The full evidence panel and the review share one projection of the same rows.
  const trustedShotIds = new Set(latestData?.comparisonShots.map((shot) => shot.id));
  function project(shots: typeof latestShots) {
    return buildShotPatternPoints(
      shots.map((shot) => ({ ...shot, clubLabel: formatCompanionClubType(shot.clubType) })),
      { trustedShotIds },
    );
  }
  const evidencePatternPoints = panel === "trends" ? [] : project(latestShots);
  const reviewPatternPoints = review ? evidencePatternPoints : [];
  const patternPoints =
    panel === "home" && !review ? project(latestData?.comparisonShots ?? []) : [];

  const change = buildMobileTodayChange(latestData);
  const needsShotDetails = panel === "patterns" || panel === "analysis";
  const [shotDetails, clubOptions, progressHistory] = await Promise.all([
    needsShotDetails && latestShots.length
      ? getTodayShotDetailRows({ userId, shotIds: latestShots.map((shot) => shot.id) })
      : Promise.resolve([]),
    !needsShotDetails
      ? []
      : getDb()
          .select({
            value: clubs.id,
            type: clubs.type,
            brand: clubs.brand,
            model: clubs.model,
            active: clubs.active,
          })
          .from(clubs)
          .where(eq(clubs.userId, userId)),
    panel === "trends" && latestData?.rawShots.length
      ? getTodayProgressHistory({ beforeDateKey: latestData.dateKey }).catch(() => null)
      : Promise.resolve([]),
  ]);
  const progress =
    panel === "trends" && latestData?.rawShots.length
      ? buildTodayProgress({
          dateKey: latestData.dateKey,
          rawShots: latestData.rawShots,
          previousDays: progressHistory ?? [],
          scope: "day",
        })
      : null;
  const correctionClubs = currentBagClubs(clubOptions).map((club) => ({
    value: club.value,
    label: [formatCompanionClubType(club.type), club.brand, club.model].filter(Boolean).join(" "),
  }));
  return (
    <PageShell>
      <MobileAppShell className="gap-6" data-today-companion>
        <TodayPanelNav params={params} selected={panel} companion />
        {panel !== "home" || (review && nextAction.action !== "Continue round") ? (
          <h1 className="sr-only" data-mobile-route-label>
            Home
          </h1>
        ) : (
          <>
            <MobileTodayGreeting initialNow={now.toISOString()} />
            <Button asChild variant="outline" className="min-h-11 w-fit">
              <Link href="/practice" data-next-practice>
                Next practice <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            </Button>
          </>
        )}
        {panel === "home" ? (
          <>
            {activeRound ? (
              <Link
                className="inline-flex min-h-11 items-center text-sm font-medium underline"
                href={`/rounds/${activeRound.id}`}
              >
                Continue round · {activeRound.courseName ?? "Round in progress"}
              </Link>
            ) : null}
            {latestRound ? <TodayRoundView round={latestRound} /> : null}
            {latestRound ? (
              <div
                id="today-practice-progress"
                className="scroll-mt-24 border-t border-border pt-5"
              >
                <h2 className="text-xl font-semibold">Practice & progress</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {latestData?.rawShots.length
                    ? `${roundOnly ? "Saved round shots" : "Your latest measured practice"} · ${latestData.dateLabel}`
                    : "No measured practice recorded yet."}
                </p>
              </div>
            ) : null}
            {!latestData ? (
              <Alert>
                <AlertTitle>Today’s review couldn’t load</AlertTitle>
                <AlertDescription>
                  Reload Today to try again, or{" "}
                  <Link href="/sessions">open your saved sessions</Link>.
                </AlertDescription>
              </Alert>
            ) : null}
            <TodayPrimaryAnswer
              flight={practiceFlight(latestData)}
              reviewContext={reviewContext}
              compact={Boolean(review)}
              accountId={userId}
              serverState={mainState}
              evidenceDate={evidenceDate}
              evidenceContent={
                <div className="grid gap-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Evidence used
                  </p>
                  <ul className="grid gap-2 text-sm leading-5 text-foreground">
                    <li>
                      {selectedDate
                        ? "Selected measured practice day"
                        : "Latest measured practice day"}{" "}
                      · {latestData?.dateLabel ?? context.latestPractice.dateLabel}
                    </li>
                    <li>
                      {latestShots.length} measured shots across{" "}
                      {uploadLabel(latestData?.sessions.length ?? 0)}
                    </li>
                    <li>
                      Comparisons use trusted full shots; chips, recovery shots and excluded
                      readings are left out.
                    </li>
                    <li>Training load · {context.trainingLoad.statusLabel}</li>
                  </ul>
                  {!review && patternPoints.length ? (
                    <MobileShotPatternCharts
                      points={patternPoints}
                      preferredClub={recommendation.clubType}
                      compact
                    />
                  ) : null}
                  <p className="text-xs leading-5 text-muted-foreground">
                    {review
                      ? "Open any session for its full review, or explore this practice’s club comparisons and shot patterns below."
                      : "Recommendations use measured golf evidence. Completing a practice activity manually does not count as measured success."}
                  </p>
                </div>
              }
              facts={
                review
                  ? [{ label: "Evidence", value: review.summary }]
                  : [
                      { label: "Session", value: `${recommendation.minutes} min` },
                      {
                        label: "Club",
                        value: recommendation.clubType
                          ? formatCompanionClubType(recommendation.clubType)
                          : recommendation.clubLabel,
                      },
                      {
                        label: "Evidence",
                        value: compactEvidenceLabel(recommendation.evidenceLabel),
                      },
                    ]
              }
            />

            {review && nextAction.action !== "Continue round" ? (
              <Link href={nextAction.href} className={styles.next}>
                <span>
                  <Target aria-hidden size={21} />
                </span>
                <span>
                  <small>Next practice</small>
                  <strong>{nextAction.title.replace(/^Practise /, "")}</strong>
                </span>
                <ChevronRight aria-hidden size={20} />
              </Link>
            ) : null}
          </>
        ) : null}
        {panel === "trends" ? (
          <>
            <TodayClubTrendsPanel
              selectedShots={
                clubParam && clubParam !== "all"
                  ? latestShots.filter(
                      (s) =>
                        s.clubType === clubParam.trim().toLowerCase() || s.clubId === clubParam,
                    )
                  : latestShots
              }
            />
            <details className="rounded-2xl border p-4">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                {roundOnly
                  ? "Saved shots · daily overview"
                  : "Practice-day overview · daily aggregate"}
              </summary>
              <MobileHomeOverview
                shotCount={latestShots.length}
                sessionCount={latestData?.sessions.length ?? 0}
                dateLabel={latestData?.dateLabel ?? null}
                focusLabel={currentPlan?.title ?? recommendation.clubLabel ?? null}
                progressHeadline={progress?.headline ?? null}
                progressSummary={progress?.summary ?? null}
                best={
                  progress?.practice.longest
                    ? `${progress.practice.longest.club}: ${Math.round(progress.practice.longest.value)} yd longest carry`
                    : null
                }
                needsWork={progress?.setbacks[0]?.text ?? null}
                improved={progress?.improvements[0]?.text ?? null}
                recentDays={(progress?.recentTrend.days ?? []).map((day) => ({
                  dateKey: day.dateKey,
                  shotCount: day.shotCount,
                }))}
              />
            </details>
            {progress ? (
              <details className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                  Practice-day comparison · {latestData?.dateLabel ?? "Latest evidence"}
                </summary>
                <div className="pt-3">
                  <TodayProgressReport report={progress} historyError={progressHistory === null} />
                </div>
              </details>
            ) : null}
          </>
        ) : null}
        {panel === "home" ? (
          <ShotSummary
            points={evidencePatternPoints}
            href={todayPanelHref(params, "patterns") + "&chart=dispersion"}
          />
        ) : null}
        {panel === "patterns" ? (
          <section id="today-shot-patterns" className="grid scroll-mt-20 gap-3">
            <div className={styles.flightHeading}>
              <h2>Dispersion &amp; ball flight</h2>
              {evidenceDate && latestShots.length ? <span>{evidenceDate}</span> : null}
            </div>
            {evidencePatternPoints.length ? (
              <MobileShotPatternCharts
                points={evidencePatternPoints}
                key={params.chart === "dispersion" ? "dispersion" : "flight"}
                chartFirst
                startWithDispersion={params.chart === "dispersion"}
                defaultToAllClubs
                defaultToAllShots
                details={shotDetails}
                correctionClubs={correctionClubs}
              />
            ) : (
              <p>No measured shot coordinates in this selection.</p>
            )}
            {latestData?.clubProgress?.length ? (
              <details className="rounded-2xl bg-card px-4 py-2">
                <summary className="min-h-11 cursor-pointer content-center font-semibold">
                  Club comparison and history
                </summary>
                <ClubProgressPanel
                  clubs={(latestData?.clubProgress ?? []).map((progress) => ({
                    id: progress.clubType,
                    label: formatCompanionClubType(progress.clubType),
                    comparison: progress.form,
                    configuration: progress.configuration,
                  }))}
                />
              </details>
            ) : null}
            <BestShotsEntry />
          </section>
        ) : null}
        {panel === "analysis" ? (
          <TodayWorkspaceTabs
            panels={{
              overview: (
                <div className="grid gap-5">
                  {" "}
                  {review ? (
                    <MobileTodayPracticeReview
                      review={review}
                      pattern={
                        reviewPatternPoints.length ? (
                          <MobileShotPatternCharts
                            key={reviewPatternPoints.map((point) => point.id).join(",")}
                            points={reviewPatternPoints}
                            defaultToAllClubs
                            defaultToAllShots
                            details={shotDetails}
                            correctionClubs={correctionClubs}
                          />
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            No measured coordinates are available for a shot pattern. Your session
                            reviews remain available above.
                          </p>
                        )
                      }
                    />
                  ) : null}
                  {buildTodayHighlights(latestData).map((item) => (
                    <MobileListRow
                      key={item.id}
                      label={item.label}
                      detail={item.value}
                      href={item.href}
                    />
                  ))}
                  <BestShotsEntry />
                  {latestShots.some((shot) => shot.clubType === "driver") ? (
                    <details className="rounded-xl border border-border bg-card p-3">
                      <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">
                        Driver development · {latestData?.dateLabel}
                      </summary>
                      <DriverDevelopmentPanel date={latestData?.dateKey} variant="signal" />
                    </details>
                  ) : null}
                </div>
              ),
              practice: (
                <div className="grid gap-5">
                  {" "}
                  <MobileTodayActivities
                    accountId={userId}
                    plan={
                      currentPlan
                        ? {
                            id: currentPlan.id,
                            title: currentPlan.title,
                            status: currentPlan.status,
                          }
                        : null
                    }
                    round={
                      activeRound
                        ? { id: activeRound.id, courseName: activeRound.courseName }
                        : null
                    }
                  />
                  {change && !review ? (
                    <MobileSection
                      title="What changed"
                      action={
                        <Link
                          href="/progress"
                          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary"
                        >
                          All progress
                        </Link>
                      }
                    >
                      <MobileTodayChangeDetail change={change} />
                    </MobileSection>
                  ) : null}
                  {review ? (
                    <MobileSection title="For your next practice">
                      <MobileGroupedList>
                        <MobileListRow
                          label={
                            recommendation.confidence === "Low"
                              ? recommendation.clubType
                                ? `${formatCompanionClubType(recommendation.clubType)} baseline`
                                : "Build your baseline"
                              : recommendation.title
                          }
                          detail={`${recommendation.minutes} minutes · ${compactEvidenceLabel(recommendation.evidenceLabel)} · ${recommendation.confidence.toLowerCase()} confidence`}
                          href={nextPracticeState.href}
                          icon={Target}
                        />
                      </MobileGroupedList>
                    </MobileSection>
                  ) : null}
                  {!review ? (
                    <Button asChild className="min-h-12">
                      <Link href={nextPracticeState.href}>{nextPracticeState.action}</Link>
                    </Button>
                  ) : null}
                </div>
              ),
              evidence: (
                <div className="grid gap-4">
                  <h2 className="text-lg font-semibold">
                    Shot evidence · {latestData?.dateLabel ?? "No measured session"}
                  </h2>
                  <TodayDataQuality shots={latestShots} compact />
                  {evidencePatternPoints.length ? (
                    <MobileShotPatternCharts
                      points={evidencePatternPoints}
                      defaultToAllClubs
                      defaultToAllShots
                      details={shotDetails}
                      correctionClubs={correctionClubs}
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No measured coordinates are available. Saved session evidence remains
                      accessible below.
                    </p>
                  )}
                  <MobileGroupedList label="Source sessions">
                    {latestData?.sessions.map((session) => (
                      <MobileListRow
                        key={session.id}
                        label={session.label}
                        detail={`${session.type} · ${session.shotCount} shots`}
                        href={`/sessions/${session.id}`}
                      />
                    ))}
                  </MobileGroupedList>
                </div>
              ),
              "data-quality": (
                <div className="grid gap-4">
                  <TodayDataQuality shots={latestShots} />
                  <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-card p-4">
                    {[
                      ["Saved rows", latestData?.dataCleaning.importedShotCount],
                      ["Clean analysis", latestData?.dataCleaning.cleanShotCount],
                      ["Excluded from analysis", latestData?.dataCleaning.excludedShotCount],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="mt-1 font-semibold">{value ?? "Unavailable"}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-sm text-muted-foreground">
                    Excluded rows remain saved. Keep, restore or change a club from the selected
                    shot’s review.
                  </p>
                  <Button asChild variant="outline" className="min-h-11">
                    <Link
                      href={`/shots${latestData?.sessions[0]?.id ? `?sessionId=${encodeURIComponent(latestData.sessions[0].id)}` : ""}`}
                    >
                      Open saved shot rows
                    </Link>
                  </Button>
                </div>
              ),
            }}
          />
        ) : null}
        {panel !== "home" && (
          <Link href="/practice" className={styles.plannerLink}>
            Next practice <ArrowUpRight size={17} aria-hidden />
          </Link>
        )}
        {panel === "home" && recent.length ? (
          <MobileSection title="Recent">
            <MobileGroupedList>
              {recent.slice(0, 3).map((item) => (
                <MobileListRow
                  key={item.id}
                  label={item.title}
                  icon={
                    item.kind === "round"
                      ? Flag
                      : item.kind === "import"
                        ? Upload
                        : item.kind === "goal"
                          ? Target
                          : ["achievement", "personal-best"].includes(item.kind)
                            ? Trophy
                            : Activity
                  }
                  detail={`${item.detail} · ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(item.date)}`}
                  href={item.href}
                />
              ))}
            </MobileGroupedList>
          </MobileSection>
        ) : null}

        {panel === "home" && confidenceWarning ? (
          <Alert>
            <ShieldAlert aria-hidden />
            <AlertTitle>{confidenceWarningTitle(confidenceWarning)}</AlertTitle>
            <AlertDescription>
              {confidenceWarning}. <Link href="/quick-bag">Review Quick Bag.</Link>
            </AlertDescription>
          </Alert>
        ) : null}
      </MobileAppShell>
      <TodayHydrationBoundary />
    </PageShell>
  );
}

function confidenceWarningTitle(issue: string) {
  if (issue.endsWith(" needs more data")) {
    return issue.replace(/ needs more data$/, " needs more evidence");
  }
  if (issue.endsWith(" lowest trust")) {
    return issue.replace(/ lowest trust$/, " confidence is low");
  }
  if (issue.endsWith(" volatile")) {
    return issue.replace(/ volatile$/, " numbers are volatile");
  }
  return issue;
}

async function getInProgressRound(userId: string) {
  return (
    (
      await getDb()
        .select({ id: sessions.id, courseName: sessions.courseName })
        .from(sessions)
        .where(
          and(
            eq(sessions.userId, userId),
            inArray(sessions.type, ["round", "real_round", "simulator", "simulated_course"]),
            inArray(sessions.roundStatus, ["in_progress", "active"]),
          ),
        )
        .orderBy(desc(sessions.date))
        .limit(1)
    )[0] ?? null
  );
}

function uploadLabel(count: number) {
  return `${count} upload${count === 1 ? "" : "s"}`;
}

function compactEvidenceLabel(label: string) {
  return label.replace(/ measured shots?$/i, (match) =>
    match.endsWith("shots") ? " trusted shots" : " trusted shot",
  );
}
