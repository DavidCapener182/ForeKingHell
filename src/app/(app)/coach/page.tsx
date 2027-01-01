import { randomUUID } from "node:crypto";
import { CoachToolsMenu } from "@/app/coach/coach-tools-menu";
import { CoachPracticeDraftForm } from "@/app/coach/practice-draft-form";
import { coachPracticeFingerprint } from "@/lib/coach-practice-handoff";
import { DriverDevelopmentPanel } from "@/components/analysis/driver-development-panel";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  Brain,
  CalendarDays,
  ChevronRight,
  CircleDotDashed,
  Crosshair,
  Database,
  Gauge,
  ShieldCheck,
  Target,
  Upload,
} from "lucide-react";

import { CoachSourceRecords } from "@/app/coach/coach-source-records";
import { CoachDrillAutoSync } from "@/app/coach/coach-drill-auto-sync";
import { LazyCoachDataChatPanel } from "@/app/coach/lazy-coach-data-chat-panel";
import { AppEmptyState } from "@/components/app/app-empty-state";
import { UrlTabs } from "@/components/untitled-ui/url-tabs";
import { progressRecommendation } from "@/app/progress/progress-recommendation";
import { PageHeader, PageShell, StatusPill } from "@/components/premium";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

import { getAiFeatureEntitlement } from "@/lib/ai/usage";
import { planAllowsAiFeature } from "@/lib/ai/features";
import {
  buildCoachDrillChallenges,
  buildCoachSummary,
  type CoachClubCard,
  type CoachSummary,
} from "@/lib/coach";
import { getCoachDrillAwardStatuses } from "@/lib/coach-drill-awards";
import {
  getCoachEvidenceBrowserData,
  type CoachEvidenceBrowserData,
} from "@/lib/coach-evidence-browser";
import { requireCurrentUserId } from "@/lib/current-user";
import { getProgressData, type StockPosition } from "@/lib/progress-data";
import type { ProgressSignal } from "@/lib/progress-summary";

export const dynamic = "force-dynamic";

type DiagnosisSample = {
  carrySpreadYd: number | null;
  carryConsistencyScore: number;
  positions: StockPosition[];
};

type CoachSearchParams = Promise<{
  tab?: string | string[];
  source?: string;
  evidencePage?: string;
}>;
type CoachTab = "diagnosis" | "evidence" | "ask";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export default async function CoachPage({ searchParams }: { searchParams: CoachSearchParams }) {
  const params = await searchParams;
  const userId = await requireCurrentUserId();
  const [data, evidence, dataChatEntitlement] = await Promise.all([
    getProgressData(userId, { includePositions: true }),
    getCoachEvidenceBrowserData(userId),
    getAiFeatureEntitlement(userId, "data_chat"),
  ]);
  const coach = buildCoachSummary(data.clubs);
  const priority = progressRecommendation(coach.summary);
  const topClub =
    coach.clubCards.find((card) => card.clubId === priority?.clubId) ??
    coach.clubCards.find((card) => card.sampleSize >= 3) ??
    coach.clubCards[0] ??
    null;
  const secondaryClub =
    coach.clubCards.find((card) => card.clubId !== topClub?.clubId && card.sampleSize >= 3) ??
    coach.clubCards.find((card) => card.clubId !== topClub?.clubId) ??
    null;
  const topClubData = data.clubs.find((club) => club.clubId === topClub?.clubId) ?? null;
  const drillChallenges = buildCoachDrillChallenges(coach);
  const drillStatuses = await getCoachDrillAwardStatuses(drillChallenges);
  const shouldSyncDrillAwards = Object.values(drillStatuses).some(
    (status) =>
      (status.completed && !status.completedAwarded) || (status.won && !status.wonAwarded),
  );
  const activeTab = parseCoachTab(params.tab);
  const canUseDataChat = planAllowsAiFeature(dataChatEntitlement.planKey, "data_chat");

  return (
    <PageShell>
      <CoachDrillAutoSync enabled={shouldSyncDrillAwards} />
      <DesktopCoachWorkspace
        accountId={userId}
        sourceRecords={
          <CoachSourceRecords userId={userId} source={params.source} page={params.evidencePage} />
        }
        coach={coach}
        topClub={topClub}
        secondaryClub={secondaryClub}
        topClubAnalytics={
          topClubData
            ? {
                positions: topClubData.positions ?? [],
                carrySpreadYd: topClubData.analytics.distance.carrySpreadYd,
                carryConsistencyScore: topClubData.analytics.consistency.carryConsistencyScore,
              }
            : null
        }
        evidence={evidence}
        activeTab={activeTab}
        canUseDataChat={canUseDataChat}
        monthlyRemaining={dataChatEntitlement.monthlyRemaining}
      />
      <DriverDevelopmentPanel compact />
    </PageShell>
  );
}

async function DesktopCoachWorkspace({
  accountId,
  sourceRecords,
  coach,
  topClub,
  secondaryClub,
  topClubAnalytics,
  evidence,
  activeTab,
  canUseDataChat,
  monthlyRemaining,
}: {
  accountId: string;
  sourceRecords: ReactNode;
  coach: CoachSummary;
  topClub: CoachClubCard | null;
  secondaryClub: CoachClubCard | null;
  topClubAnalytics: DiagnosisSample | null;
  evidence: CoachEvidenceBrowserData;
  activeTab: CoachTab;
  canUseDataChat: boolean;
  monthlyRemaining: number;
}) {
  return (
    <>
      <PageHeader
        mobileArtwork="review"
        title="Coach"
        description={topClub ? undefined : "Build a measured baseline for your next practice."}
        actions={
          <>
            {!topClub && (
              <Button asChild>
                <Link href="/import">Import a session</Link>
              </Button>
            )}
            <CoachToolsMenu />
          </>
        }
      />
      <UrlTabs
        label="Coach sections"
        defaultTabKey={activeTab}
        tabs={[
          {
            id: "diagnosis",
            label: "Diagnosis",
            content: (
              <div className="grid min-w-0 gap-4">
                {topClub ? (
                  <CoachDiagnosis
                    coach={coach}
                    topClub={topClub}
                    secondaryClub={secondaryClub}
                    topClubAnalytics={topClubAnalytics}
                    latestRound={evidence.latestRound}
                  />
                ) : (
                  <CoachEmptyState />
                )}
                <details className="rounded-lg border p-4">
                  <summary className="min-h-11 cursor-pointer">
                    Contributing causes and confidence
                  </summary>
                  <DiagnosisRail coach={coach} topClub={topClub} />
                </details>
              </div>
            ),
          },
          {
            id: "evidence",
            label: "Evidence",
            content: (
              <div className="grid gap-4">
                <CoachEvidenceBrowser coach={coach} evidence={evidence} />
                {sourceRecords}
                <EvidenceRail coach={coach} evidence={evidence} />
              </div>
            ),
          },
          {
            id: "ask",
            label: "Ask your data",
            content: (
              <CoachAsk
                accountId={accountId}
                canUseDataChat={canUseDataChat}
                monthlyRemaining={monthlyRemaining}
              />
            ),
          },
        ]}
      />
    </>
  );
}

function CoachDiagnosis({
  coach,
  topClub,
  secondaryClub,
  topClubAnalytics,
  latestRound,
}: {
  coach: CoachSummary;
  topClub: CoachClubCard;
  secondaryClub: CoachClubCard | null;
  topClubAnalytics: DiagnosisSample | null;
  latestRound: CoachEvidenceBrowserData["latestRound"];
}) {
  const improving = improvingSignal(coach);

  return (
    <div className="grid gap-5" data-coach-diagnosis-workspace>
      <section
        className="overflow-hidden rounded-xl border bg-card shadow-sm"
        data-primary-diagnosis
      >
        <div className="grid items-stretch lg:grid-cols-[1.25fr_1fr]">
          <div className="flex min-w-0 flex-col">
            <div className="grid gap-1 px-4 pt-4 sm:px-5 sm:pt-5">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                <strong className="font-semibold text-[var(--status-success-foreground)]">
                  {topClub.clubName}
                </strong>{" "}
                · {coachEvidenceConfidence(topClub)} · {topClub.sampleSize} clean shots
              </p>
              <h2 className="text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-3xl">
                <span className="sr-only">Current evidence and practice priority · </span>
                {topClub.issueLabel}
              </h2>
            </div>
            <DiagnosisRead label="What I see" icon={<CircleDotDashed className="size-4" />}>
              {topClub.reason}
            </DiagnosisRead>
            <div className="mt-auto border-t bg-[var(--status-success-surface)]">
              <DiagnosisRead label="Next action" icon={<Crosshair className="size-4" />}>
                <div className="grid gap-2">
                  <p className="font-medium">{topClub.drill}</p>
                  <CoachPracticeAction coach={coach} card={topClub} />
                </div>
              </DiagnosisRead>
            </div>
          </div>
          <DispersionVisual card={topClub} positions={topClubAnalytics?.positions ?? []} />
        </div>
      </section>

      <section aria-labelledby="supporting-evidence-heading">
        <div className="mb-3 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Supporting evidence
            </p>
            <h2 id="supporting-evidence-heading" className="mt-1 text-xl font-semibold">
              Why this drill?
            </h2>
          </div>
          <Link
            href="/coach?tab=evidence"
            className="text-sm font-semibold text-primary hover:underline"
          >
            Browse evidence
          </Link>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <div className="grid content-start rounded-xl border bg-card md:col-span-2 md:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
            <DiagnosisRead label="Why it matters" icon={<Target className="size-4" />}>
              {whyItMatters(topClub)}
            </DiagnosisRead>
            <DiagnosisRead label="Confidence" icon={<Gauge className="size-4" />}>
              <strong>{topClub.trustIndex}%</strong> · {confidenceDetail(topClub)}
            </DiagnosisRead>
          </div>
          <CarryConsistencyVisual
            stockCarryYd={topClub.stockCarryYd}
            carrySpreadYd={topClubAnalytics?.carrySpreadYd ?? null}
            score={topClubAnalytics?.carryConsistencyScore ?? topClub.trustIndex}
          />
          <RoundResultVisual latestRound={latestRound} />
        </div>
      </section>

      <section
        className="overflow-hidden rounded-xl border bg-card"
        aria-label="Coaching priorities"
      >
        <div className="border-b px-5 py-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Coaching priorities
          </p>
          <h2 className="mt-1 text-xl font-semibold">What to work on next</h2>
        </div>
        <CoachingPriority
          index={1}
          title={`${topClub.clubName} · ${topClub.issueLabel}`}
          detail={topClub.drill}
          href={progressRecommendation(coach.summary)?.href ?? practiceHref("confidence", topClub)}
          linkLabel="Build focused practice"
        />
        <CoachingPriority
          index={2}
          title={
            secondaryClub
              ? `${secondaryClub.clubName} · ${secondaryClub.issueLabel}`
              : "Build the next reliable signal"
          }
          detail={
            secondaryClub?.reason ?? "Add another comparable session before widening the plan."
          }
          href={practiceHref("confidence", secondaryClub)}
          action={
            secondaryClub ? <CoachPracticeAction coach={coach} card={secondaryClub} /> : undefined
          }
        />
        <CoachingPriority
          index={3}
          title={improving.title}
          detail={improving.detail}
          href={practiceHref("scoring")}
        />
      </section>
    </div>
  );
}

function DiagnosisRead({
  label,
  icon,
  children,
}: {
  label: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="px-4 py-3 sm:px-5 sm:py-4">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-2 text-sm leading-relaxed text-foreground">{children}</div>
    </div>
  );
}

function DispersionVisual({
  card,
  positions,
}: {
  card: CoachClubCard;
  positions: StockPosition[];
}) {
  const carries = positions.map((p) => p.carry);
  const left = positions.filter((p) => p.side < 0).length;
  const right = positions.filter((p) => p.side > 0).length;
  const centre = positions.length - left - right;
  const baseline =
    card.stockCarryYd ?? (positions.length ? (Math.min(...carries) + Math.max(...carries)) / 2 : 0);
  // One yard has the same length along both axes. Extend the plot for every
  // measured miss instead of clamping outliers into the centre.
  const radius =
    Math.ceil(
      Math.max(
        5,
        ...positions.map((p) => Math.max(Math.abs(p.carry - baseline), Math.abs(p.side) * 0.64)),
      ) / 5,
    ) * 5;
  const scale = 72 / radius;
  return (
    <figure
      className="flex min-w-0 flex-col justify-center gap-2 border-t bg-muted/25 p-5 lg:border-t-0 lg:border-l"
      data-coach-pattern
    >
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <strong className="text-sm font-semibold">{card.clubName} · Shot pattern</strong>
        <span className="text-xs text-muted-foreground">
          {positions.length} of {card.sampleSize} with positions
        </span>
      </figcaption>
      {positions.length ? (
        <>
          <svg
            viewBox="0 0 320 202"
            className="mx-auto w-full max-w-[27rem] tabular-nums"
            role="img"
            aria-label={`${positions.length} measured positions. ${left} left, ${centre} on line and ${right} right. Carry ${Math.round(Math.min(...carries))} to ${Math.round(Math.max(...carries))} yards.`}
          >
            <rect
              x="38"
              y="8"
              width="278"
              height="164"
              rx="12"
              fill="var(--status-success-surface)"
            />
            <g fill="none" stroke="currentColor" strokeOpacity=".14">
              <circle cx="177" cy="90" r="36" />
              <circle cx="177" cy="90" r="72" />
              <path d="M177 8V172 M38 90H316" strokeOpacity=".48" strokeDasharray="4 4" />
              <path d="M38 18H316 M38 162H316" />
            </g>
            <g fill="var(--muted-foreground)" fontSize="11">
              {[radius, 0, -radius].map((offset) => (
                <text key={offset} x="32" y={94 - offset * scale} textAnchor="end">
                  {Math.round(baseline + offset)}
                </text>
              ))}
              <text x="38" y="192">
                Left
              </text>
              <text x="177" y="192" textAnchor="middle">
                Target line
              </text>
              <text x="316" y="192" textAnchor="end">
                Right
              </text>
            </g>
            {positions
              .map((p, index) => (
                <circle
                  key={index}
                  cx={177 + p.side * scale}
                  cy={90 - (p.carry - baseline) * scale}
                  r={index === 0 ? 5.5 : 4.2}
                  stroke="var(--card)"
                  strokeWidth="1.25"
                  fill={index === 0 ? "var(--chart-4)" : "var(--chart-1)"}
                  fillOpacity={index === 0 ? 1 : 0.82}
                  data-measured-shot
                >
                  <title>{`${p.carry} yd carry · ${Math.abs(p.side)} yd ${p.side < 0 ? "left" : p.side > 0 ? "right" : "on line"}`}</title>
                </circle>
              ))
              .reverse()}
          </svg>
          <p className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
            <span>Carry in yards · {radius} yd outer ring</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-chart-4" />
              Latest plotted shot
            </span>
          </p>
          <p className="mt-1 text-sm font-semibold tabular-nums">
            {left} left · {centre} on line · {right} right
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Import shots with both measured carry and lateral distance to see your pattern.
        </p>
      )}
      <Link
        className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
        href={`/bag/${card.clubId}`}
      >
        Inspect measured club evidence
      </Link>
    </figure>
  );
}

function CarryConsistencyVisual({
  stockCarryYd,
  carrySpreadYd,
  score,
}: {
  stockCarryYd: number | null;
  carrySpreadYd: number | null;
  score: number;
}) {
  const normalizedScore = Math.max(0, Math.min(100, score));
  const windowWidth = Math.max(16, 72 - normalizedScore * 0.48);

  return (
    <EvidenceVisual
      label="Carry consistency"
      value={stockCarryYd === null ? "Needs data" : `${stockCarryYd} yd stock`}
    >
      <div className="flex h-36 flex-col justify-center">
        <div className="relative h-3 rounded-full bg-muted">
          <div
            className="absolute top-0 h-3 rounded-full bg-primary/25 ring-1 ring-primary/45"
            style={{ left: `${50 - windowWidth / 2}%`, width: `${windowWidth}%` }}
          />
          <div className="absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-4 ring-card" />
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>Variable</span>
          <strong className="text-sm text-foreground">{Math.round(normalizedScore)} / 100</strong>
          <span>Repeatable</span>
        </div>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        {carrySpreadYd === null
          ? "Add comparable carry records"
          : `${Math.round(carrySpreadYd)} yd measured carry spread`}
      </p>
    </EvidenceVisual>
  );
}

function RoundResultVisual({
  latestRound,
}: {
  latestRound: CoachEvidenceBrowserData["latestRound"];
}) {
  const scoreToPar =
    latestRound && latestRound.totalScore !== null && latestRound.totalPar !== null
      ? latestRound.totalScore - latestRound.totalPar
      : null;

  return (
    <EvidenceVisual
      label="Round result"
      value={
        latestRound && latestRound.totalScore !== null
          ? `${latestRound.totalScore} ${formatScoreToPar(scoreToPar)}`
          : "No scored round"
      }
    >
      <div className="flex h-36 items-center gap-4">
        <div className="grid size-24 shrink-0 place-items-center rounded-full border-[10px] border-primary/15 text-center">
          <span>
            <strong className="block text-3xl tracking-tight">
              {latestRound?.totalScore ?? "–"}
            </strong>
            <span className="text-xs text-muted-foreground">
              {latestRound?.totalPar ? `par ${latestRound.totalPar}` : "score"}
            </span>
          </span>
        </div>
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold">
            {latestRound?.label ?? "Round evidence waiting"}
          </p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {latestRound
              ? `${latestRound.holes} holes · ${dateFormatter.format(latestRound.date)}`
              : "Add a completed scorecard to connect practice with scoring."}
          </p>
        </div>
      </div>
      <Link
        href={latestRound ? `/rounds/${latestRound.id}` : "/rounds"}
        prefetch={false}
        className="text-xs font-semibold text-primary hover:underline"
      >
        Open round evidence
      </Link>
    </EvidenceVisual>
  );
}

function EvidenceVisual({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <Card className="gap-0 py-0 shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {label}
          </p>
          <Badge variant="outline">{value}</Badge>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function CoachPracticeAction({ coach, card }: { coach: CoachSummary; card: CoachClubCard }) {
  const drill = buildCoachDrillChallenges({ ...coach, clubCards: [card] })[0];
  if (!drill) return null;
  return (
    <div className="grid min-w-0 gap-2">
      <p className="text-sm leading-5">
        <strong>Target ·</strong> {drill.target} {drill.winCondition}
      </p>
      <CoachPracticeDraftForm
        clubId={card.clubId}
        fingerprint={coachPracticeFingerprint(card, drill)}
        creationId={randomUUID()}
      />
    </div>
  );
}

function CoachingPriority({
  index,
  title,
  detail,
  href,
  linkLabel,
  action,
}: {
  index: number;
  linkLabel?: string;
  title: string;
  detail: string;
  href?: string;
  action?: ReactNode;
}) {
  const className =
    "group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-3 border-b px-5 py-4 last:border-b-0 hover:bg-muted/35";
  const content = (
    <>
      <span className="grid size-7 place-items-center rounded-full bg-muted text-xs font-semibold text-foreground">
        {index}
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-foreground">{title}</span>
        <span className="mt-1 block text-sm leading-5 text-muted-foreground">{detail}</span>
      </span>
      {action ?? (
        <ChevronRight className="mt-1 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      )}
    </>
  );
  return action ? (
    <div className="grid gap-3 border-b px-5 py-4 last:border-b-0">{content}</div>
  ) : (
    <Link
      href={href!}
      prefetch={false}
      className={className}
      aria-label={linkLabel ? title + " · " + linkLabel : undefined}
    >
      {content}
    </Link>
  );
}

function CoachEvidenceBrowser({
  coach,
  evidence,
}: {
  coach: CoachSummary;
  evidence: CoachEvidenceBrowserData;
}) {
  const latestRound = evidence.latestRound;

  return (
    <section className="grid gap-5" data-coach-evidence-browser>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Evidence browser
        </p>
        <h2 className="mt-4 text-4xl font-semibold tracking-[-0.03em]">See the supporting shots</h2>
        <p className="mt-2 max-w-3xl text-base leading-7 text-muted-foreground">
          Move from the diagnosis to the measured sessions, clubs, rounds and source records behind
          it.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <EvidenceBrowserRow
          icon={<CalendarDays className="size-5" />}
          label="Sessions"
          value={`${evidence.sessionCount} recorded`}
          detail={
            evidence.latestSessionAt
              ? `Latest ${dateFormatter.format(evidence.latestSessionAt)}`
              : "No session evidence yet"
          }
          href="/sessions"
        />
        <EvidenceBrowserRow
          icon={<Crosshair className="size-5" />}
          label="Clubs"
          value={`${coach.summary.totals.clubs} tracked`}
          detail={`${coach.summary.totals.trackedCleanShots.toLocaleString("en-GB")} clean shots in the coach model`}
          href="/bag"
        />
        <EvidenceBrowserRow
          icon={<Target className="size-5" />}
          label="Rounds"
          value={`${evidence.roundCount} recorded`}
          detail={
            latestRound
              ? `${latestRound.label} · ${latestRound.totalScore ?? "scorecard incomplete"}`
              : "No round result available"
          }
          href="/rounds"
        />
        <EvidenceBrowserRow
          icon={<Gauge className="size-5" />}
          label="Confidence"
          value={`${coach.summary.totals.averageTrust}% bag trust`}
          detail="Sample size, consistency and playable outcomes determine confidence"
          href="/coach/diagnosis"
        />
        <EvidenceBrowserRow
          icon={<Database className="size-5" />}
          label="Source records"
          value={`${evidence.sourceRecordCount.toLocaleString("en-GB")} shots`}
          detail={sourceSummary(evidence.sources)}
          href="/shots"
        />
      </div>
    </section>
  );
}

function EvidenceBrowserRow({
  icon,
  label,
  value,
  detail,
  href,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="group grid gap-3 border-b p-5 last:border-b-0 hover:bg-muted/35 sm:grid-cols-[2.5rem_minmax(10rem,0.7fr)_minmax(12rem,1fr)_auto] sm:items-center"
    >
      <span className="grid size-10 place-items-center rounded-lg bg-muted text-foreground">
        {icon}
      </span>
      <span>
        <span className="block text-sm font-semibold text-foreground">{label}</span>
        <span className="mt-1 block text-xl font-semibold tracking-tight text-foreground">
          {value}
        </span>
      </span>
      <span className="text-sm leading-6 text-muted-foreground">{detail}</span>
      <ChevronRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

function CoachAsk({
  accountId,
  canUseDataChat,
  monthlyRemaining,
}: {
  accountId: string;
  canUseDataChat: boolean;
  monthlyRemaining: number;
}) {
  return (
    <section data-coach-ask-workspace aria-labelledby="coach-data-chat-heading">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <StatusPill tone={canUseDataChat ? "green" : "amber"}>Data Chat</StatusPill>
          <h2
            id="coach-data-chat-heading"
            className="mt-4 text-3xl font-semibold tracking-[-0.025em]"
          >
            Ask your data
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Continue the coaching conversation without leaving this workspace.
          </p>
        </div>
        <span className="text-xs font-medium text-muted-foreground">
          {monthlyRemaining.toLocaleString("en-GB")} credits remaining
        </span>
      </div>
      {canUseDataChat ? (
        <LazyCoachDataChatPanel accountId={accountId} monthlyRemaining={monthlyRemaining} />
      ) : (
        <Alert className="border-[var(--status-warning-border)] bg-[var(--status-warning-surface)]">
          <ShieldCheck className="size-4" />
          <AlertTitle>Data Chat is included with Pro AI access</AlertTitle>
          <AlertDescription className="mt-2">
            The deterministic diagnosis remains available. Upgrade to ask cited questions directly
            inside Coach.
          </AlertDescription>
          <Button asChild className="mt-4" size="sm">
            <Link href="/billing">View plans</Link>
          </Button>
        </Alert>
      )}
    </section>
  );
}

function DiagnosisRail({ coach, topClub }: { coach: CoachSummary; topClub: CoachClubCard | null }) {
  return (
    <RailPanel eyebrow="Coach's read" title={topClub ? topClub.clubName : "Baseline needed"}>
      <RailMetric label="Main signal" value={topClub?.issueLabel ?? "Not enough data"} />
      <RailMetric label="Confidence" value={topClub ? `${topClub.trustIndex}%` : "Low"} />
      <RailMetric label="Bag trust" value={`${coach.summary.totals.averageTrust}%`} />
      <div className="border-t pt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Coaching principle
        </p>
        <p className="mt-2 text-sm leading-6 text-foreground/80">
          Change one priority at a time, then retest it with comparable measured shots.
        </p>
      </div>
    </RailPanel>
  );
}

function EvidenceRail({
  coach,
  evidence,
}: {
  coach: CoachSummary;
  evidence: CoachEvidenceBrowserData;
}) {
  return (
    <RailPanel eyebrow="Coverage" title="Evidence quality">
      <RailMetric label="Sessions" value={evidence.sessionCount.toLocaleString("en-GB")} />
      <RailMetric label="Clubs" value={coach.summary.totals.clubs.toLocaleString("en-GB")} />
      <RailMetric label="Rounds" value={evidence.roundCount.toLocaleString("en-GB")} />
      <RailMetric label="Source shots" value={evidence.sourceRecordCount.toLocaleString("en-GB")} />
      <p className="border-t pt-4 text-xs leading-5 text-muted-foreground">
        Confidence is reported separately from the diagnosis. Missing evidence remains missing
        rather than being estimated.
      </p>
    </RailPanel>
  );
}

function RailPanel({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-4" data-coach-context-rail>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {eyebrow}
        </p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function RailMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b pb-3 last:border-b-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <strong className="text-sm text-foreground">{value}</strong>
    </div>
  );
}

function CoachEmptyState() {
  return (
    <AppEmptyState
      icon={<Brain className="size-5" />}
      title="Diagnosis is waiting for measured data"
      description="Import a comparable launch-monitor session to establish one reliable coaching priority."
      primaryAction={
        <Button asChild>
          <Link href="/import" prefetch={false}>
            <Upload className="size-4" />
            Import data
          </Link>
        </Button>
      }
    />
  );
}

function parseCoachTab(value: string | string[] | undefined): CoachTab {
  const tab = Array.isArray(value) ? value[0] : value;
  return tab === "evidence" || tab === "ask" ? tab : "diagnosis";
}

function practiceHref(
  intent: "latest_weakness" | "confidence" | "scoring",
  club?: CoachClubCard | null,
) {
  return `/practice?time=30&intent=${intent}&energy=normal&session=range&balls=50${club ? `&club=${encodeURIComponent(club.clubType.toLowerCase().replace(/[^a-z0-9]/g, ""))}` : ""}`;
}

function whyItMatters(card: CoachClubCard) {
  if (card.issue === "direction")
    return "Wide start lines turn ordinary swings into recovery shots and make targets feel smaller.";
  if (card.issue === "distance")
    return "An unreliable carry window makes club selection harder and brings more hazards into play.";
  if (card.issue === "strike")
    return "Unstable contact changes both distance and shape, so the miss is difficult to plan around.";
  if (card.issue === "launch")
    return "An inconsistent flight window changes stopping power and makes the same yardage play differently.";
  if (card.issue === "delivery")
    return "A wider delivery window creates two-way misses and removes a dependable stock shape.";
  return "The sample is too light for a responsible technical change. Build evidence before changing the swing.";
}

function confidenceDetail(card: CoachClubCard) {
  if (card.trustIndex >= 70 && card.sampleSize >= 12)
    return "Strong enough to guide the next focused block.";
  if (card.trustIndex >= 50 && card.sampleSize >= 5)
    return "Useful direction, with another comparable session needed to confirm it.";
  return "Treat this as an early signal and retest before making a major change.";
}

function coachEvidenceConfidence(card: CoachClubCard) {
  if (card.trustIndex >= 70 && card.sampleSize >= 12) return "High confidence";
  if (card.trustIndex >= 50 && card.sampleSize >= 5) return "Developing confidence";
  return "Early signal";
}

function improvingSignal(coach: CoachSummary) {
  const improving = coach.trainingImpact.find((impact) => impact.status === "better");
  if (improving) return { title: `${improving.clubName} is moving`, detail: improving.detail };

  const signal: ProgressSignal | undefined = coach.signals[0];
  if (signal) return { title: signal.label, detail: signal.detail };

  return {
    title: "The baseline is becoming clearer",
    detail:
      "No confirmed improvement yet. Keep the next session comparable so progress can be measured honestly.",
  };
}

function sourceSummary(sources: CoachEvidenceBrowserData["sources"]) {
  if (sources.length === 0) return "No imported source records";
  return sources
    .slice(0, 3)
    .map((source) => `${source.source} · ${source.sessionCount}`)
    .join("  /  ");
}

function formatScoreToPar(scoreToPar: number | null) {
  if (scoreToPar === null) return "";
  if (scoreToPar === 0) return "(E)";
  return `(${scoreToPar > 0 ? "+" : ""}${scoreToPar})`;
}
