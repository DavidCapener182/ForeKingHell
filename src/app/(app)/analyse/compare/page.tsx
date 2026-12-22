import { StockSampleComparison } from "@/components/app/stock-sample-comparison";
import { comparisonReadiness } from "@/app/analyse/compare/comparison-readiness";
import { requirePlanUser } from "@/lib/require-plan-access";
import Link from "next/link";
import { ArrowLeft, Crosshair, Share2, Target, TriangleAlert } from "lucide-react";
import { and, desc, eq, sql } from "drizzle-orm";

import { ComparisonProvenancePanel } from "@/app/analyse/compare/comparison-provenance-panel";
import { SavedComparisons } from "@/app/analyse/compare/saved-comparisons";
import { SaveComparisonDialog } from "@/app/analyse/compare/save-comparison-dialog";
import { SessionComparisonStage } from "@/app/analyse/compare/session-comparison-stage";
import { SessionComparisonToolbar } from "@/app/analyse/compare/session-comparison-toolbar";
import { PageHeader, PageShell, StatusPill, type Tone } from "@/components/premium";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDb } from "@/db/client";
import { analysisSnapshots } from "@/db/schema";
import {
  buildComparisonProvenance,
  type ComparisonMetricProvenance,
} from "@/lib/comparison-provenance";
import {
  defaultCompareFilters,
  getCompareData,
  type CompareConditionMode,
  type CompareData,
  type CompareFilters,
  type CompareSampleSummary,
} from "@/lib/compare-data";
import { requireCurrentUserId } from "@/lib/current-user";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{
  sessionId?: string;
  baselineSessionId?: string;
  clubId?: string;
  condition?: string;
  period?: string;
  metric?: string;
  view?: string;
}>;

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
});

async function SessionComparePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const filters = filtersFromParams(params);
  const userId = await requireCurrentUserId();
  const [data, savedComparisons] = await Promise.all([
    getCompareData(filters),
    getDb()
      .select()
      .from(analysisSnapshots)
      .where(
        and(
          eq(analysisSnapshots.userId, userId),
          sql`${analysisSnapshots.chartStateJson}->>'view' = 'session_comparison'`,
        ),
      )
      .orderBy(desc(analysisSnapshots.capturedAt))
      .limit(12),
  ]);
  const provenance = buildComparisonProvenance(data);
  const confidence = provenance[0];
  const practiceQuery = new URLSearchParams();
  const practiceClub = data.clubs.find((club) => club.id === data.filters.clubId);
  if (practiceClub) practiceQuery.set("club", practiceClub.type.toLowerCase());
  if (
    data.filters.focus === "session" &&
    data.filters.condition === "same" &&
    data.focus.sessionBreakdown.length === 1
  ) {
    practiceQuery.set("sourceSessionId", data.focus.sessionBreakdown[0].id);
  }
  const practiceHref = `/practice${practiceQuery.size ? `?${practiceQuery}` : ""}`;
  const saveFilters = {
    focusSessionId: data.filters.sessionId,
    baselineSessionId: data.filters.baselineSessionId,
    clubId: data.filters.clubId,
    condition: data.filters.condition,
    period: params.period ?? "",
  };

  return (
    <PageShell>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="ghost" className="min-h-11 px-0">
          <Link href="/analyse" data-page-return prefetch={false}>
            <ArrowLeft className="size-4" />
            Analyse
          </Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/compare" prefetch={false}>
            Club and player compare
          </Link>
        </Button>
      </div>

      <PageHeader
        mobileArtwork="range"
        title="Compare sessions"
        description="Choose two sessions to compare carry, accuracy and the number of readings behind each change."
        actions={
          <SaveComparisonDialog
            filters={saveFilters}
            defaultName={`${data.focus.label} vs ${data.baseline.label}`}
          />
        }
      />

      <SessionComparisonToolbar
        key={JSON.stringify(saveFilters)}
        sessions={data.sessions}
        clubs={data.clubs}
        initial={{
          focusSessionId: data.filters.sessionId,
          baselineSessionId: data.filters.baselineSessionId,
          clubId: data.filters.clubId,
          condition: data.filters.condition,
        }}
        period={params.period === "month" ? "month" : "sessions"}
      />

      <section
        className="grid gap-3 border-l-4 border-l-primary bg-card px-4 py-4 shadow-sm ring-1 ring-foreground/10 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
        aria-labelledby="comparison-verdict"
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={comparisonVerdictTone(data, confidence?.confidence)}>
              {comparisonVerdictLabel(data, confidence?.confidence)}
            </StatusPill>
            <span className="text-xs font-medium text-muted-foreground">
              {data.focus.stockShots} focus vs {data.baseline.stockShots} baseline shots
            </span>
          </div>
          <h2
            id="comparison-verdict"
            className="mt-2 max-w-5xl text-xl font-semibold leading-snug tracking-tight sm:text-2xl"
          >
            {comparisonVerdict(data, confidence?.confidence)}
          </h2>
          <p className="mt-1 max-w-4xl text-sm leading-6 text-muted-foreground">
            {comparisonVerdictSummary(data, confidence?.caveat, confidence?.confidence)}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-xs font-medium text-muted-foreground">Overall confidence</p>
          <p className="mt-0.5 font-semibold">{confidence?.confidenceLabel ?? "No evidence"}</p>
        </div>
      </section>

      <StockSampleComparison focus={data.focus} baseline={data.baseline} />
      <SessionComparisonStage
        key={`${params.metric ?? ""}:${params.view ?? ""}`}
        initialMetric={params.metric}
        initialView={params.view}
        focus={data.focus}
        baseline={data.baseline}
        delta={data.delta}
        metrics={provenance.map((metric) => ({
          key: metric.key,
          label: metric.label,
          value: metric.value,
          unit: metric.unit,
          direction: metric.direction,
          confidence: metric.confidenceLabel,
        }))}
        confidenceLabel={confidence?.confidenceLabel ?? "No evidence"}
      />

      <section aria-labelledby="changed-metrics-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Exact comparison
            </p>
            <h2 id="changed-metrics-title" className="mt-0.5 text-2xl font-semibold">
              Change between samples
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <ComparisonProvenancePanel metrics={provenance} />
            <Button asChild variant="outline" size="sm">
              <Link href="/shots" prefetch={false}>
                <Crosshair className="size-4" />
                Inspect raw shots
              </Link>
            </Button>
          </div>
        </div>
        <div className="mt-3 grid gap-3 min-[64rem]:hidden">
          {provenance.map((metric) => (
            <article key={metric.key} className="grid gap-3 rounded-xl border bg-card p-4">
              <h3 className="font-semibold">{metric.label}</h3>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">Focus · {data.focus.stockShots} shots</dt>
                  <dd className="font-semibold">
                    {comparisonMetricValue(metric.key, data.focus, metric.unit)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Baseline · {data.baseline.stockShots} shots
                  </dt>
                  <dd className="font-semibold">
                    {comparisonMetricValue(metric.key, data.baseline, metric.unit)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Delta</dt>
                  <dd>{formatDelta(metric.value, metric.unit)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Interpretation</dt>
                  <dd>
                    {directionLabel(metric)} · {metric.confidenceLabel}
                  </dd>
                </div>
              </dl>
              <ComparisonProvenancePanel metrics={[metric]} />
            </article>
          ))}
        </div>
        <Card className="mt-3 hidden overflow-hidden py-0 shadow-sm min-[64rem]:block">
          <div
            role="region"
            aria-label="Comparison metric table"
            tabIndex={0}
            className="overflow-x-auto rounded-xl focus-aaa"
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Metric</TableHead>
                  <TableHead className="text-right">Focus</TableHead>
                  <TableHead className="text-right">Baseline</TableHead>
                  <TableHead className="text-right">Delta</TableHead>
                  <TableHead>Direction</TableHead>
                  <TableHead>Confidence</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {provenance.map((metric) => (
                  <TableRow key={metric.key}>
                    <TableCell className="font-semibold">{metric.label}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {comparisonMetricValue(metric.key, data.focus, metric.unit)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {comparisonMetricValue(metric.key, data.baseline, metric.unit)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatDelta(metric.value, metric.unit)}
                    </TableCell>
                    <TableCell>
                      <StatusPill tone={metricTone(metric)}>{directionLabel(metric)}</StatusPill>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {metric.confidenceLabel}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      </section>

      {data.focus.stockShots < 10 || data.baseline.stockShots < 10 ? (
        <Alert className="border-[var(--status-warning-border)] bg-[var(--status-warning-surface)]">
          <TriangleAlert className="size-4" aria-hidden />
          <AlertTitle>Early signal — collect more shots</AlertTitle>
          <AlertDescription>
            Use at least 10 comparable stock shots on each side before treating the result as a
            decision. Current samples: {data.focus.stockShots} and {data.baseline.stockShots}.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border/70 py-3">
        <p className="text-sm text-muted-foreground">
          Save this comparison, share it with your coach or plan your next practice.
        </p>
        <div className="flex w-full flex-wrap gap-2 max-sm:grid max-sm:[&>*]:min-h-11 sm:w-auto">
          <SaveComparisonDialog
            filters={saveFilters}
            defaultName={`${data.focus.label} vs ${data.baseline.label}`}
          />
          <Button asChild variant="outline">
            <Link href="/coach/reports?include=comparisons">
              <Share2 className="size-4" aria-hidden />
              Share with coach
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={practiceHref} prefetch={false}>
              <Target className="size-4" aria-hidden />
              Build practice plan
            </Link>
          </Button>
        </div>
      </div>

      <SavedComparisons
        rows={savedComparisons.map((snapshot) => {
          const filters = snapshot.filtersJson as Record<string, unknown>;
          const query = new URLSearchParams();
          for (const key of ["sessionId", "baselineSessionId", "clubId", "condition"])
            if (typeof filters[key] === "string") query.set(key, filters[key]);
          if (filters.focus === "last-30") query.set("period", "month");
          return {
            id: snapshot.id,
            name: snapshot.name,
            date: dateTimeFormatter.format(snapshot.capturedAt),
            summary: String(
              snapshot.summaryJson.summary ??
                snapshot.summaryJson.verdict ??
                "Saved evidence comparison",
            ),
            notes: snapshot.notes ?? "",
            href: `/analyse/compare?${query.toString()}`,
          };
        })}
      />
    </PageShell>
  );
}

function filtersFromParams(params: Awaited<SearchParams>): CompareFilters {
  const condition: CompareConditionMode =
    params.condition === "indoor-outdoor" || params.condition === "practice-round"
      ? params.condition
      : "same";
  const period = params.period === "month";
  return {
    ...defaultCompareFilters(),
    focus: period ? "last-30" : "session",
    baseline: period ? "previous-30" : "previous-session",
    sessionId: params.sessionId === "automatic" ? "" : (params.sessionId ?? ""),
    baselineSessionId:
      params.baselineSessionId === "automatic" ? "" : (params.baselineSessionId ?? ""),
    clubId: params.clubId === "all" ? "" : (params.clubId ?? ""),
    condition,
  };
}

function comparisonVerdict(data: CompareData, confidence?: string) {
  if (
    comparisonReadiness(data.focus.stockShots, data.baseline.stockShots, confidence) === "limited"
  )
    return "Early signal: inspect the measured differences before choosing a practice change.";
  const subject =
    data.clubs.find((club) => club.id === data.filters.clubId)?.label ?? "Focus sample";
  const rightMissDelta =
    data.focus.rightMissRate !== null && data.baseline.rightMissRate !== null
      ? data.focus.rightMissRate - data.baseline.rightMissRate
      : null;
  const useful = data.benefit.verdict === "Beneficial" || data.benefit.verdict === "Useful";

  if (data.focus.stockShots === 0 || data.baseline.stockShots === 0) {
    return "Choose two samples with trusted stock shots to produce a comparison verdict.";
  }
  if (!hasMeaningfulChange(data)) {
    return `${subject} shows no useful change against the baseline.`;
  }
  if (
    useful &&
    data.baseline.primaryMiss === "Right" &&
    rightMissDelta !== null &&
    rightMissDelta <= -5
  ) {
    return `${subject} improved mainly through ${formatAbs(rightMissDelta)} points fewer right misses.`;
  }
  if (useful && data.delta.coneDeltaYd !== null && data.delta.coneDeltaYd <= -4) {
    return `${subject} improved mainly through a ${formatAbs(data.delta.coneDeltaYd)} yd tighter shot cone.`;
  }
  if (useful && data.delta.offlineDeltaYd !== null && data.delta.offlineDeltaYd <= -2) {
    return `${subject} improved mainly through ${formatAbs(data.delta.offlineDeltaYd)} yd tighter average dispersion.`;
  }
  if (useful && data.delta.playableRateDelta !== null && data.delta.playableRateDelta >= 5) {
    return `${subject} improved mainly through ${formatAbs(data.delta.playableRateDelta)} points more playable shots.`;
  }
  if (data.delta.coneDeltaYd !== null && data.delta.coneDeltaYd >= 4) {
    return `${subject} regressed mainly through a ${formatAbs(data.delta.coneDeltaYd)} yd wider shot cone.`;
  }
  if (data.delta.offlineDeltaYd !== null && data.delta.offlineDeltaYd >= 2) {
    return `${subject} regressed mainly through ${formatAbs(data.delta.offlineDeltaYd)} yd wider average dispersion.`;
  }
  if (data.delta.bigMissRateDelta !== null && data.delta.bigMissRateDelta >= 4) {
    return `${subject} regressed mainly through ${formatAbs(data.delta.bigMissRateDelta)} points more big misses.`;
  }
  return `${subject} is mixed: no single control change is strong enough to lead the verdict.`;
}

function formatDelta(value: number | null, unit: string) {
  if (value === null) return "Not available";
  const rounded = Math.round(value * 10) / 10;
  return `${rounded > 0 ? "+" : ""}${rounded} ${unit === "points" ? "pts" : unit}`;
}

function comparisonMetricValue(
  key: ComparisonMetricProvenance["key"],
  sample: CompareSampleSummary,
  unit: ComparisonMetricProvenance["unit"],
) {
  const value =
    key === "carryDeltaYd"
      ? sample.carryMedianYd
      : key === "ballSpeedDeltaMph"
        ? sample.ballSpeedAverageMph
        : key === "launchDeltaDeg"
          ? sample.launchAverageDeg
          : key === "offlineDeltaYd"
            ? sample.absoluteOfflineAverageYd
            : key === "coneDeltaYd"
              ? sample.shotConeWidthYd
              : key === "playableRateDelta"
                ? sample.playableRate
                : sample.bigMissRate;
  if (value === null) return "Not available";
  return `${Math.round(value * 10) / 10} ${unit === "points" ? "%" : unit}`;
}

function directionLabel(metric: ComparisonMetricProvenance) {
  if (metric.direction === "unavailable") return "No data";
  if (metric.direction === "mixed") return "No useful change";
  if (metric.confidence === "early" || metric.confidence === "developing") return "Uncertain";
  return metric.direction === "better" ? "Improvement" : "Regression";
}

function metricTone(metric: ComparisonMetricProvenance): Tone {
  if (metric.direction === "unavailable" || metric.direction === "mixed") return "slate";
  if (metric.confidence === "early" || metric.confidence === "developing") return "amber";
  return metric.direction === "better" ? "green" : "pink";
}

function comparisonVerdictTone(
  data: CompareData,
  confidence?: ComparisonMetricProvenance["confidence"],
): Tone {
  const readiness = comparisonReadiness(
    data.focus.stockShots,
    data.baseline.stockShots,
    confidence,
  );
  if (readiness === "missing") return "slate";
  if (readiness === "limited") return "amber";
  if (!hasMeaningfulChange(data)) return "slate";
  if (data.benefit.verdict === "Beneficial" || data.benefit.verdict === "Useful") return "green";
  if (data.benefit.verdict === "Mixed") return "amber";
  return "pink";
}

function comparisonVerdictLabel(
  data: CompareData,
  confidence?: ComparisonMetricProvenance["confidence"],
) {
  const readiness = comparisonReadiness(
    data.focus.stockShots,
    data.baseline.stockShots,
    confidence,
  );
  if (readiness === "missing") return "Not enough evidence";
  if (readiness === "limited") return "Early signal";
  if (!hasMeaningfulChange(data)) return "No useful change";
  if (data.benefit.verdict === "Beneficial" || data.benefit.verdict === "Useful") {
    return "Improvement";
  }
  if (data.benefit.verdict === "Review") return "Regression";
  return "Mixed";
}

function comparisonVerdictSummary(data: CompareData, caveat?: string, confidence?: string) {
  const readiness = comparisonReadiness(
    data.focus.stockShots,
    data.baseline.stockShots,
    confidence,
  );
  if (readiness === "missing")
    return "Choose two samples with observed stock evidence. Missing measurements are not zero change.";
  if (readiness === "limited")
    return `These are descriptive differences between selected samples. More comparable evidence is needed before treating them as improvement.${caveat ? ` ${caveat}` : ""}`;
  const summary = hasMeaningfulChange(data)
    ? data.benefit.summary
    : "Measured deltas stay below the useful-change thresholds.";
  return caveat ? `${summary} ${caveat}` : summary;
}

function hasMeaningfulChange(data: CompareData) {
  const delta = data.delta;
  return (
    (delta.carryDeltaYd !== null && Math.abs(delta.carryDeltaYd) >= 2) ||
    (delta.ballSpeedDeltaMph !== null && Math.abs(delta.ballSpeedDeltaMph) >= 1) ||
    (delta.offlineDeltaYd !== null && Math.abs(delta.offlineDeltaYd) >= 2) ||
    (delta.coneDeltaYd !== null && Math.abs(delta.coneDeltaYd) >= 4) ||
    (delta.playableRateDelta !== null && Math.abs(delta.playableRateDelta) >= 5) ||
    (delta.bigMissRateDelta !== null && Math.abs(delta.bigMissRateDelta) >= 4)
  );
}

function formatAbs(value: number) {
  return Math.abs(Math.round(value * 10) / 10);
}

export default async function SubscriptionPage(props: Parameters<typeof SessionComparePage>[0]) {
  await requirePlanUser("advanced_analytics");
  return <SessionComparePage {...props} />;
}
