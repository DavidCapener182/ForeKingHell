import { GoalWeek, type DayEvidence } from "@/app/goals/goal-week";
import Link from "next/link";
import { getGoalImprovementProjectData } from "@/lib/goal-improvement-project";
import { GoalProjectPanel } from "@/app/goals/goal-project-panel";
import { and, asc, desc, countDistinct, eq, gte, lte, inArray, or, sql } from "drizzle-orm";
import { GoalCreateDialog, GoalDeleteDialog, GoalEditSheet } from "@/app/goals/goal-form-panels";
import { SeasonPlanEditor } from "@/app/goals/season-plan-editor";
import { GoalEvidenceSheet } from "@/app/goals/goal-evidence-sheet";
import { AppEmptyState } from "@/components/app/app-empty-state";
import { ConnectedMetricBar } from "@/components/app/connected-metric-bar";
import { PageHeader, PageShell, StatusPill } from "@/components/premium";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getDb } from "@/db/client";
import { sessions, shots, practicePlans, practiceResults } from "@/db/schema";
import { requireCurrentUserId } from "@/lib/current-user";
import {
  getProductPreferences,
  goalProgress,
  goalTypeLabel,
  type SeasonGoal,
} from "@/lib/product-preferences";
export const dynamic = "force-dynamic";
export default async function GoalsPage() {
  const userId = await requireCurrentUserId();
  const [preferences, measured, plans, projectData] = await Promise.all([
    getProductPreferences(userId),
    getDb()
      .select({
        id: sessions.id,
        date: sessions.date,
        title: sessions.fileName,
        course: sessions.courseName,
        shots: countDistinct(shots.id),
        today: sql<string>`to_char(now() at time zone 'UTC','YYYY-MM-DD')`,
      })
      .from(sessions)
      .innerJoin(shots, and(eq(shots.sessionId, sessions.id), eq(shots.userId, userId)))
      .where(
        and(
          eq(sessions.userId, userId),
          gte(sessions.date, sql<Date>`now() - interval '7 days'`),
          lte(sessions.date, sql<Date>`now()`),
          shotEvidenceSqlPredicate(),
          sql`(
            (${shots.carryYd} > 0 and ${shots.carryYd} < 'Infinity'::double precision)
            or (${shots.totalYd} > 0 and ${shots.totalYd} < 'Infinity'::double precision)
            or (${shots.ballSpeedMph} > 0 and ${shots.ballSpeedMph} < 'Infinity'::double precision)
          )`,
        ),
      )
      .groupBy(sessions.id, sessions.date, sessions.fileName, sessions.courseName)
      .orderBy(desc(sessions.date)),
    getDb()
      .select({
        id: practicePlans.id,
        title: practicePlans.title,
        date: practicePlans.plannedAt,
        minutes: practicePlans.timeMinutes,
        missed: practiceResults.completionStatus,
      })
      .from(practicePlans)
      .leftJoin(
        practiceResults,
        and(
          eq(practiceResults.practicePlanId, practicePlans.id),
          eq(practiceResults.userId, userId),
        ),
      )
      .where(
        and(
          eq(practicePlans.userId, userId),
          gte(practicePlans.plannedAt, sql<Date>`now() - interval '7 days'`),
          or(eq(practicePlans.status, "planned"), eq(practiceResults.completionStatus, "missed")),
        ),
      )
      .orderBy(asc(practicePlans.plannedAt)),
    getGoalImprovementProjectData(userId),
  ]);
  const plan = preferences.seasonPlan;
  const today = measured[0]?.today ?? new Date().toISOString().slice(0, 10);
  const saved = plans.filter((p) => !p.missed);
  const next = saved.find((p) => p.date.toISOString().slice(0, 10) >= today) ?? saved.at(-1);
  const events: DayEvidence[] = [
    ...measured.map((row) => ({
      id: row.id,
      day: row.date.toISOString().slice(0, 10),
      kind: "measured" as const,
      title: row.course || row.title?.replace(/\.csv$/i, "") || "Session",
      shots: row.shots,
    })),
    ...plans
      .filter((p) => p.missed === "missed" || !p.missed)
      .map((p) => ({
        id: p.id,
        day: p.date.toISOString().slice(0, 10),
        kind: p.missed === "missed" ? ("missed" as const) : ("planned" as const),
        title: p.title,
      })),
  ];
  const rhythmMet = measured.length >= plan.weeklySessions;
  return (
    <PageShell>
      <div className="grid min-w-0 gap-5" data-goals-ui>
        <PageHeader
          mobileArtwork="links"
          title="Goals"
          description="Track your practice and season targets."
          actions={<GoalCreateDialog label="Add goal" />}
        />
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <GoalWeek today={today} events={events} target={plan.weeklySessions} />
          <section
            className="grid min-w-0 content-center gap-3 rounded-2xl border bg-card p-4 sm:p-5"
            aria-label="Next practice"
          >
            <p className="text-sm text-muted-foreground">Next practice</p>
            <h2 className="text-xl font-semibold leading-tight tracking-tight [overflow-wrap:anywhere]">
              {next?.title ?? plan.focus}
            </h2>
            <p className="text-sm leading-6 text-muted-foreground">
              {next
                ? `${next.date.toISOString().slice(0, 10) > today ? formatDate(next.date.toISOString().slice(0, 10)) : "Saved plan"} · ${next.minutes} min`
                : "Choose a practice block for your next visit."}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild className="min-h-11">
                <Link href={next ? "/practice?planId=" + next.id : "/practice"}>
                  {next ? "Open saved practice" : "Plan next practice"}
                </Link>
              </Button>
              <Button asChild variant="ghost" className="min-h-11">
                <Link
                  href={
                    rhythmMet
                      ? "/progress"
                      : "/practice/quick-range?focus=" + encodeURIComponent(plan.focus)
                  }
                >
                  {rhythmMet ? "Review weekly progress" : "Start focused practice"}
                </Link>
              </Button>
            </div>
          </section>
        </div>
        <section
          className="grid min-w-0 gap-3 rounded-2xl border bg-card p-4 sm:p-5"
          data-season-outcome-card
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Season outcome</p>
              <h2 className="mt-1 break-words text-xl font-semibold">{plan.outcome}</h2>
            </div>
            <StatusPill tone="slate">Saved plan</StatusPill>
          </div>
          <p className="text-sm leading-6 text-muted-foreground">
            {plan.focus} · {plan.successMeasure}
            {plan.targetDate && " · Target " + formatDate(plan.targetDate)}
          </p>
          <div className="flex flex-wrap items-start justify-between gap-2 [&>section]:w-full">
            <details className="min-w-0 flex-1 basis-48 text-sm">
              <summary className="min-h-11 cursor-pointer content-center font-medium">
                What counts towards this week
              </summary>
              <p className="leading-6 text-muted-foreground">
                Your target is {plan.weeklySessions} measured{" "}
                {plan.weeklySessions === 1 ? "session" : "sessions"} per week. A session counts once
                when it has eligible carry, total distance or ball speed readings within the last
                seven days. Plans and future activity do not count.
              </p>
            </details>
            <SeasonPlanEditor plan={plan} />
          </div>
        </section>
        <GoalProjectPanel data={projectData} />
        <section className="grid gap-3" aria-label="Measured targets">
          <h2 className="text-xl font-semibold">Numerical targets</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Current values are explicitly saved, matching the Goals tab in Progress. A source label
            alone does not prove an imported measurement.
          </p>
          {preferences.goals.length ? (
            <div className="grid min-w-0 gap-3 xl:grid-cols-2">
              {preferences.goals.map((goal) => (
                <GoalCard key={goal.id} goal={goal} />
              ))}
            </div>
          ) : (
            <AppEmptyState
              title="No numerical targets yet"
              description="Enter your starting value, current value and target. Saved values and verified evidence remain distinct."
              primaryAction={<GoalCreateDialog label="Add first goal" />}
            />
          )}
        </section>
      </div>
    </PageShell>
  );
}
function shotEvidenceSqlPredicate() {
  return and(
    inArray(shots.reviewStatus, ["included", "restored"]),
    or(
      eq(shots.reviewStatus, "restored"),
      and(
        eq(shots.reviewStatus, "included"),
        sql`lower(trim(coalesce(${shots.qualityTag}, ''))) not like 'exclude%'`,
        sql`lower(trim(coalesce(${shots.qualityTag}, ''))) not in ('exclude', 'excluded', 'delete', 'deleted', 'calibration', 'warm-up', 'warmup', 'warm_up', 'bad-data', 'bad_data', 'invalid', 'launch-monitor-error', 'misread', 'fat', 'mishit', 'thin', 'top')`,
        sql`lower(trim(coalesce(${shots.shotCategory}, ''))) not in ('warm-up', 'warmup', 'warm_up')`,
      ),
    ),
  );
}

function GoalCard({ goal }: { goal: SeasonGoal }) {
  const progress = goalProgress(goal);
  const movement = Math.round((goal.currentValue - goal.startingValue) * 10) / 10;
  const confidence = "Measurement verification not recorded";
  return (
    <Card className="shadow-sm" data-goal-target-card>
      <CardContent className="grid gap-4 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {goalTypeLabel(goal.type)} · {goal.club}
            </p>
            <h3 className="mt-1 break-words text-xl font-semibold">{goal.title}</h3>
          </div>
          <StatusPill tone={progress >= 100 ? "green" : progress > 0 ? "sky" : "amber"}>
            {progress}% saved-value progress
          </StatusPill>
        </div>
        <ConnectedMetricBar
          embedded
          label={`${goal.title} target values`}
          className="sm:grid-cols-3 xl:grid-cols-3"
          metrics={[
            { label: "Starting", value: `${goal.startingValue} ${goal.unit}` },
            { label: "Current", value: `${goal.currentValue} ${goal.unit}` },
            { label: "Target", value: `${goal.targetValue} ${goal.unit}` },
          ]}
        />
        <div>
          <Progress
            value={progress}
            aria-label={`${goal.title}: ${progress}% saved-value progress`}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {movement > 0 ? "+" : ""}
            {movement} {goal.unit} from baseline · {confidence} · {goal.evidenceSource}
          </p>
        </div>
        <div className="rounded-2xl bg-secondary/55 p-3 text-sm">
          <p className="font-semibold">Next action</p>
          <p className="mt-1 text-muted-foreground">{goal.nextAction}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {goal.targetDate ? `Target ${formatDate(goal.targetDate)}` : "No deadline set"}
          </p>
          <div className="flex flex-wrap gap-2">
            <GoalEvidenceSheet goal={goal} />
            <GoalEditSheet goal={goal} />
            <GoalDeleteDialog goal={goal} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00Z`));
}
