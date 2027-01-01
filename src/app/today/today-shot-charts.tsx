"use client";

import { lazy, Suspense, useId, useMemo, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { PinnedSwing, SwingNavigator, useSwingPin } from "@/components/app/swing-comparison";
import { UntitledSelect } from "@/components/untitled-ui/form-controls";
import { ShotTimeFilter, allShotTimes, withinShotTime } from "@/components/visuals/shot-time-range";
import { CoursePlotBackdrop } from "@/components/visuals/course-plot-backdrop";
import { LandingContours } from "@/components/visuals/landing-contours";
import { Check, Eye } from "lucide-react";

import type { TodayChartShot } from "@/app/today/today-shot-types";
import {
  ClubProgressOverview,
  ProgressVisuals,
  clubProgressLabel,
} from "@/app/today/progress-visuals";
import type { ClubProgressComparison } from "@/lib/club-progress-comparison";

import {
  ChartAccessibleFallback,
  type ChartFallbackColumn,
  type ChartFallbackRow,
} from "@/components/app/chart-accessible-fallback";
import { ChartSurface } from "@/components/app/chart-surface";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  buildDispersionCorridorBuckets,
  type DispersionCorridorBucket,
  type DispersionCorridorTone,
} from "@/lib/dispersion-corridor";
import { buildDispersionScale, carryAxisMax, type DispersionScale } from "@/lib/dispersion-scale";
import { buildShotShapeTrace, type ShotShapeTrace } from "@/lib/shot-shape-trace";
import { cn } from "@/lib/utils";

const TodaySelectedShotRail = lazy(() =>
  import("@/app/today/today-selected-shot-rail").then((module) => ({
    default: module.TodaySelectedShotRail,
  })),
);

export type { TodayChartShot } from "@/app/today/today-shot-types";

type ClubChartGroup = {
  clubType: string;
  clubLabel: string;
  color: string;
  shotCount: number;
};

export type TodayChartClubStatus = {
  clubType: string;
  comparison: ClubProgressComparison;
  configuration?: ClubProgressComparison;
  importedCount: number;
};

type ChartPoint = TodayChartShot & {
  color: string;
};

type TrajectoryView = "averages" | "shots";
type DispersionLayout = "portrait" | "landscape";

type AverageTrajectory = {
  clubType: string;
  clubLabel: string;
  color: string;
  shotCount: number;
  carryYd: number;
  apexFt: number;
};

type AverageDispersion = {
  clubType: string;
  clubLabel: string;
  color: string;
  sideYd: number;
  carryYd: number;
};

const dispersionWidth = 460;
const dispersionHeight = 580;
const chartWidth = 820;
const chartHeight = 430;
const padding = {
  top: 22,
  right: 36,
  bottom: 46,
  left: 54,
};
const dispersionPadding = { ...padding, top: 42 };
const plotWidth = chartWidth - padding.left - padding.right;
const plotHeight = chartHeight - padding.top - padding.bottom;

const clubColors: Record<string, string> = {
  driver: "#2563eb",
  "3w": "#9333ea",
  "5w": "#c026d3",
  "7w": "#e11d48",
  "3h": "#0891b2",
  "4h": "#0f766e",
  "5h": "#0d9488",
  "4i": "#16a34a",
  "5i": "#65a30d",
  "6i": "#ca8a04",
  "7i": "#f97316",
  "8i": "#dc2626",
  "9i": "#be123c",
  pw: "#7c3aed",
  gw: "#4f46e5",
  aw: "#0284c7",
  sw: "#059669",
  lw: "#64748b",
};

const fallbackColors = [
  "#2563eb",
  "#c026d3",
  "#16a34a",
  "#f97316",
  "#0891b2",
  "#dc2626",
  "#7c3aed",
  "#65a30d",
  "#be123c",
  "#0f766e",
];

const numberFormatter = new Intl.NumberFormat("en-GB", {
  maximumFractionDigits: 1,
});

const dispersionChartColumns: ChartFallbackColumn[] = [
  { key: "club", label: "Club" },
  { key: "shot", label: "Shot" },
  { key: "carry", label: "Carry" },
  { key: "side", label: "Left/right" },
  { key: "start", label: "Start line" },
  { key: "curve", label: "Estimated curve from start line" },
  { key: "total", label: "Total" },
];

const trajectoryChartColumns: ChartFallbackColumn[] = [
  { key: "club", label: "Club" },
  { key: "shot", label: "Shot" },
  { key: "carry", label: "Carry" },
  { key: "apex", label: "Apex" },
  { key: "ballSpeed", label: "Ball speed" },
];

export function TodayShotCharts({
  shots,
  clubStatuses = [],
  patternInsight = "Compare the reported landing with the illustrative side view for the same shot.",
  variant = "default",
  importedCount = shots.length,
  eligibleCount = shots.length,
  correctionClubs = [],
}: {
  shots: TodayChartShot[];
  clubStatuses?: TodayChartClubStatus[];
  patternInsight?: string;
  variant?: "default" | "editorial";
  importedCount?: number;
  eligibleCount?: number;
  correctionClubs?: Array<{ value: string; label: string }>;
}) {
  const clubGroups = useMemo(() => buildClubGroups(shots), [shots]);
  const [timeRange, setTimeRange] = useState(allShotTimes);
  const [course, setCourse] = useState(true);
  const [corridor, setCorridor] = useState(10);
  const baseScale = useMemo(() => buildDispersionScale(shots.filter(hasDispersionData)), [shots]);
  const dispersionScale = {
    ...baseScale,
    targetSideYd: corridor,
    maxCarryYd: Math.max(
      baseScale.maxCarryYd,
      carryAxisMax(max(shots.filter(hasTrajectoryData).map((s) => s.carryYd!))),
    ),
  };
  const apexScale = niceTrajectoryMax(max(shots.filter(hasTrajectoryData).map((s) => s.apexFt!)));
  const statusByClub = useMemo(
    () => new Map(clubStatuses.map((status) => [status.clubType, status] as const)),
    [clubStatuses],
  );
  const [selectedClub, setSelectedClub] = useState("all");
  const [selectedShotId, setSelectedShotId] = useState<string | null>(null);
  const [trajectoryView, setTrajectoryView] = useState<TrajectoryView>("shots");
  function inspectShot(id: string) {
    setSelectedShotId(id);
    setTrajectoryView("shots");
  }
  const [showOutliers, setShowOutliers] = useState(true);
  const visibleShots = useMemo(() => {
    const selected = shots.filter(
      (shot) =>
        withinShotTime(shot.shotAt, timeRange) &&
        (selectedClub === "all" || shot.clubType === selectedClub),
    );
    const outlierIds = dispersionOutlierIds(selected);
    return selected
      .filter((shot) => showOutliers || !outlierIds.has(shot.id))
      .map((shot) => ({
        ...shot,
        color: colorForClub(shot.clubType),
      }));
  }, [selectedClub, shots, showOutliers, timeRange]);
  const { pinned, setPinId } = useSwingPin(visibleShots);
  const progressClubs = clubGroups.flatMap((club) => {
    const status = statusByClub.get(club.clubType);
    return status
      ? [{ id: club.clubType, label: club.clubLabel, comparison: status.comparison }]
      : [];
  });
  const activeProgress = progressClubs.find((club) => club.id === selectedClub) ?? progressClubs[0];
  const progressStatus = activeProgress ? statusByClub.get(activeProgress.id) : undefined;
  const selectClub = (clubType: string) => {
    setSelectedClub(clubType);
    setSelectedShotId(null);
  };
  const selectedShot = visibleShots.find((shot) => shot.id === selectedShotId) ?? null;
  const comparing = Boolean(selectedShot && pinned && selectedShot.id !== pinned.id);
  if (selectedShotId && !selectedShot) setSelectedShotId(null);
  const longestTotalShot = visibleShots.reduce<ChartPoint | null>((best, shot) => {
    return isNumber(shot.totalYd) && shot.totalYd > (best?.totalYd ?? 0) ? shot : best;
  }, null);
  const visibleClubCount =
    selectedClub === "all" ? clubGroups.length : visibleShots.length > 0 ? 1 : 0;
  const dispersionSummary = buildDispersionChartSummary(visibleShots, corridor);
  const trajectorySummary = buildTrajectoryChartSummary(visibleShots, trajectoryView);
  const dispersionRows = buildDispersionChartRows(visibleShots);
  const trajectoryRows = buildTrajectoryChartRows(visibleShots);

  return (
    <Card
      size="sm"
      className={cn(
        "premium-card today-shot-pattern-card",
        variant === "editorial" && "gap-4 rounded-[1.25rem] py-5 shadow-none ring-foreground/8",
      )}
    >
      <CardHeader className="pb-0">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle>Shot patterns</CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {longestTotalShot ? (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0"
                onClick={() => inspectShot(longestTotalShot.id)}
              >
                Longest total · {formatNullable(longestTotalShot.totalYd)}
              </Button>
            ) : null}
            <span>
              {importedCount} imported · {eligibleCount} review-eligible · {visibleShots.length} in
              view / {visibleClubCount} clubs
            </span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="@container/today-charts space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <ToggleGroup
            type="single"
            aria-label="Plot background"
            variant="outline"
            value={course ? "course" : "analysis"}
            onValueChange={(v) => v && setCourse(v === "course")}
          >
            <ToggleGroupItem value="course">Course</ToggleGroupItem>
            <ToggleGroupItem value="analysis">Analysis</ToggleGroupItem>
          </ToggleGroup>
          <label className="text-sm">
            Target ±{" "}
            <input
              aria-label="Target corridor half-width in yards"
              className="w-16 rounded border bg-background p-1"
              type="number"
              min="1"
              max={baseScale.maxSideYd}
              value={corridor}
              onChange={(e) => {
                const n = e.target.valueAsNumber;
                if (n > 0 && n <= baseScale.maxSideYd) setCorridor(n);
              }}
            />{" "}
            yd
          </label>
        </div>
        {activeProgress && progressStatus ? (
          <>
            <ClubProgressOverview
              clubs={progressClubs}
              activeClub={activeProgress.id}
              onSelect={selectClub}
            />
            <ProgressVisuals
              key={activeProgress.id}
              clubLabel={activeProgress.label}
              comparison={progressStatus.comparison}
              configuration={progressStatus.configuration}
              plotShotCount={
                visibleShots.filter((shot) => shot.clubType === activeProgress.id).length
              }
              plotContext={`${progressStatus.importedCount} imported in selected scope; ${shots.filter((shot) => shot.clubType === activeProgress.id).length} available before chart filters${showOutliers ? "" : "; chart outliers hidden"}${timeRange.from || timeRange.to ? "; time filter applied" : ""}`}
            />
          </>
        ) : null}
        <details className="rounded-lg border border-border">
          <summary className="min-h-11 cursor-pointer px-3 py-2.5 text-sm font-semibold">
            Chart controls ·{" "}
            {selectedClub === "all"
              ? "All clubs"
              : (clubGroups.find((group) => group.clubType === selectedClub)?.clubLabel ??
                selectedClub)}{" "}
            · {trajectoryView === "shots" ? "Individual shots" : "Club averages"}
          </summary>
          <div className="space-y-4 border-t border-border p-3">
            {shots.some((s) => s.shotAt) && (
              <ShotTimeFilter range={timeRange} onChange={setTimeRange} />
            )}
            <Alert className="border-[var(--status-success-border)] bg-[var(--status-success-surface)] text-[var(--status-success-foreground)] [&_[data-slot=alert-description]]:text-[var(--status-success-foreground)]">
              <Check className="size-4" aria-hidden />
              <AlertDescription className="font-medium">{patternInsight}</AlertDescription>
            </Alert>

            <ToggleGroup
              type="single"
              value={selectedClub}
              onValueChange={(value) => {
                if (!value) return;
                selectClub(value);
              }}
              variant="outline"
              aria-label="Shot chart club filters"
              className="-mx-1 w-auto justify-start overflow-x-auto px-1 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
            >
              <ToggleGroupItem
                value="all"
                className="min-h-9 shrink-0 gap-2 rounded-lg px-3 text-sm font-semibold"
              >
                {selectedClub === "all" ? <Check className="size-3.5" /> : null}
                All clubs
                <span
                  className={cn(
                    "text-xs",
                    selectedClub === "all" ? "text-primary-foreground/75" : "text-muted-foreground",
                  )}
                >
                  {shots.length}
                </span>
              </ToggleGroupItem>
              {clubGroups.map((club) => {
                const selected = selectedClub === club.clubType;
                const status = statusByClub.get(club.clubType);

                return (
                  <ToggleGroupItem
                    key={club.clubType}
                    value={club.clubType}
                    className="min-h-9 shrink-0 gap-2 rounded-lg px-3 text-sm font-semibold"
                  >
                    {selected ? <Check className="size-3.5" /> : null}
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: club.color }}
                      aria-hidden
                    />
                    <span>{club.clubLabel}</span>
                    <span
                      className={cn(
                        "text-xs",
                        selected ? "text-primary-foreground/75" : "text-muted-foreground",
                      )}
                    >
                      {club.shotCount}
                    </span>
                    {status ? (
                      <span
                        title={status.comparison.description}
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                          selected
                            ? "bg-primary-foreground/15 text-primary-foreground"
                            : statusPillClass(status.comparison.direction),
                        )}
                      >
                        {clubProgressLabel(status.comparison)}
                      </span>
                    ) : null}
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>

            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium text-muted-foreground">Trajectory</span>
              <ToggleGroup
                type="single"
                value={trajectoryView}
                onValueChange={(value) => value && setTrajectoryView(value as TrajectoryView)}
                variant="outline"
                size="sm"
                spacing={0}
                aria-label="Trajectory detail"
              >
                <ToggleGroupItem value="averages">Club averages</ToggleGroupItem>
                <ToggleGroupItem value="shots">
                  <Eye className="size-3.5" />
                  Individual shots
                </ToggleGroupItem>
              </ToggleGroup>
              {selectedClub !== "all" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedClub("all");
                    setSelectedShotId(null);
                  }}
                >
                  Show all clubs
                </Button>
              ) : null}
              <Button
                type="button"
                aria-pressed={showOutliers}
                variant={showOutliers ? "secondary" : "outline"}
                size="sm"
                onClick={() => {
                  setShowOutliers((value) => !value);
                  setSelectedShotId(null);
                }}
              >
                {showOutliers ? "Hide outliers" : "Show outliers"}
              </Button>
            </div>

            <UntitledSelect
              label="Inspect a shot"
              name="today-selected-shot"
              value={selectedShot?.id ?? ""}
              onValueChange={inspectShot}
              options={[
                { value: "", label: "Choose a measured shot" },
                ...visibleShots.map((shot) => ({
                  value: shot.id,
                  label: `${shot.clubLabel} · Shot ${shot.shotNumber ?? "unavailable"} · ${shot.carryYd === null ? "carry unavailable" : `${numberFormatter.format(shot.carryYd)} yd carry`}`,
                })),
              ]}
              description="The charts use carry distance. Select a shot to see its carry and total."
            />
          </div>
        </details>
        {pinned && !selectedShot && <PinnedSwing shot={pinned} onClear={() => setPinId(null)} />}
        <div
          data-today-chart-layout
          className={cn(
            "grid items-start gap-4 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]",
            selectedShot &&
              (comparing
                ? "@min-[64rem]/today-charts:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)_minmax(22rem,34%)]"
                : "@min-[64rem]/today-charts:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_16rem]"),
          )}
        >
          <ChartPanel
            title="Dispersion"
            className="h-auto"
            detail="Recorded carry and lateral finish. The illustrated hole is decorative."
            sampleSize={dispersionRows.length}
            empty={!visibleShots.some(hasDispersionData)}
            footer={<DispersionPanelFooter shots={visibleShots} scale={dispersionScale} />}
            fallback={
              <ChartAccessibleFallback
                title="Today dispersion"
                summary={dispersionSummary}
                columns={dispersionChartColumns}
                rows={dispersionRows}
              />
            }
            chartClassName="min-h-0 overflow-hidden"
          >
            <SharedShotPatternVisual
              course={course}
              shots={visibleShots}
              dispersionScale={dispersionScale}
              dispersionLayout="portrait"
              mode="dispersion"
              selectedShotId={selectedShotId}
              pinnedShotId={pinned?.id}
              onSelectShot={inspectShot}
            />
          </ChartPanel>
          <ChartPanel
            title="Ball flight · Trajectory"
            className="h-auto"
            detail={
              trajectoryView === "averages"
                ? "Illustrative arcs from club-average carry and apex."
                : "Illustrative arcs from reported carry and apex. Select a flight to inspect the original shot."
            }
            sampleSize={trajectoryRows.length}
            empty={!visibleShots.some(hasTrajectoryData)}
            footer={<TrajectoryInsightCards shots={visibleShots} apexLimit={apexScale} />}
            fallback={
              <ChartAccessibleFallback
                title="Today trajectory"
                summary={trajectorySummary}
                columns={trajectoryChartColumns}
                rows={trajectoryRows}
              />
            }
            chartClassName="max-h-[520px] overflow-hidden [&_svg]:max-h-[500px]"
          >
            <SharedShotPatternVisual
              course={course}
              shots={visibleShots}
              dispersionScale={dispersionScale}
              apexScale={apexScale}
              mode="trajectory"
              trajectoryView={trajectoryView}
              selectedShotId={selectedShotId}
              pinnedShotId={pinned?.id}
              onSelectShot={inspectShot}
            />
          </ChartPanel>
          {selectedShot ? (
            <Suspense fallback={null}>
              <TodaySelectedShotRail
                comparing={comparing}
                comparison={
                  <SwingNavigator
                    shots={visibleShots}
                    current={selectedShot}
                    pinned={pinned}
                    setPinId={setPinId}
                    onSelect={(shot) => inspectShot(shot.id)}
                  />
                }
                shot={selectedShot}
                correctionClubs={correctionClubs}
                onClose={() => setSelectedShotId(null)}
              />
            </Suspense>
          ) : null}
        </div>
        {visibleShots.some((s) => s.alignmentFlagged) && (
          <p className="text-xs">
            Alignment review ·{" "}
            {visibleShots
              .filter((s) => s.alignmentFlagged)
              .map((s) => s.clubLabel + " #" + (s.shotNumber ?? s.id))
              .join(", ")}
            . Lateral comparisons omit these shots.
          </p>
        )}
        <ClubLegend clubs={clubGroups} />
      </CardContent>
    </Card>
  );
}

export function SharedShotPatternVisual({
  shots,
  dispersionScale,
  course = true,
  apexScale,
  dispersionLayout = "landscape",
  mode,
  trajectoryView = "shots",
  selectedShotId = null,
  pinnedShotId,
  onSelectShot,
}: {
  shots: Array<
    Omit<TodayChartShot, "totalYd" | "launchDirectionDeg" | "ballSpeedMph"> &
      Partial<Pick<TodayChartShot, "totalYd" | "launchDirectionDeg" | "ballSpeedMph">>
  >;
  mode: "dispersion" | "trajectory";
  dispersionScale?: DispersionScale;
  course?: boolean;
  apexScale?: number;
  dispersionLayout?: DispersionLayout;
  trajectoryView?: TrajectoryView;
  selectedShotId?: string | null;
  pinnedShotId?: string;
  onSelectShot?: (shotId: string) => void;
}) {
  const chartPoints = shots.map((shot) => ({
    ...shot,
    totalYd: shot.totalYd ?? null,
    launchDirectionDeg: shot.launchDirectionDeg ?? null,
    ballSpeedMph: shot.ballSpeedMph ?? null,
    color: colorForClub(shot.clubType),
  }));

  return mode === "dispersion" ? (
    <DispersionChart
      shots={chartPoints}
      scale={dispersionScale ?? buildDispersionScale(chartPoints)}
      course={course}
      layout={dispersionLayout}
      selectedShotId={selectedShotId}
      pinnedShotId={pinnedShotId}
      onSelectShot={onSelectShot}
    />
  ) : (
    <TrajectoryChart
      shots={chartPoints}
      course={course}
      carryLimit={dispersionScale?.maxCarryYd}
      apexLimit={apexScale}
      view={trajectoryView}
      selectedShotId={selectedShotId}
      pinnedShotId={pinnedShotId}
      onSelectShot={onSelectShot}
    />
  );
}

function ChartPanel({
  title,
  detail,
  sampleSize,
  empty,
  footer,
  fallback,
  className,
  chartClassName,
  children,
}: {
  title: string;
  detail: string;
  sampleSize: number;
  empty: boolean;
  footer?: ReactNode;
  fallback?: ReactNode;
  className?: string;
  chartClassName?: string;
  children: ReactNode;
}) {
  return (
    <ChartSurface
      title={title}
      description={detail}
      metadata={`${sampleSize} plotted shot${sampleSize === 1 ? "" : "s"} · current review filter`}
      className={className}
      chartClassName={chartClassName}
      emptyState={
        empty ? (
          <div className="grid min-h-32 flex-1 place-items-center rounded-xl border border-dashed bg-muted/35 px-3 text-sm text-muted-foreground">
            No chartable shots for the visible clubs.
          </div>
        ) : undefined
      }
      footer={empty ? undefined : footer}
      dataTable={empty ? undefined : fallback}
    >
      {children}
    </ChartSurface>
  );
}

function buildDispersionChartSummary(shots: ChartPoint[], corridor: number) {
  const points = shots.filter(hasDispersionData);

  if (points.length === 0) {
    return "No dispersion chart data is available for the visible club filter.";
  }

  const averageCarry = meanNumber(points.map((shot) => shot.carryYd));
  const averageSide = meanNumber(points.map((shot) => shot.sideCarryYd));
  const shapeModel = buildTopDownShapeModel(points);
  const bestMarker = bestTargetCorridorShot(points, corridor);
  const worstShot = worstDispersionShot(points);

  return `${points.length} plotted shot${points.length === 1 ? "" : "s"}. ${
    shapeModel.estimatedCount
  } launch-direction trace${shapeModel.estimatedCount === 1 ? "" : "s"} visible. Average carry is ${formatNullable(
    averageCarry,
  )}; signed bias is ${formatSigned(averageSide)}. Mean absolute miss is ${formatNullable(meanNumber(points.map((p) => Math.abs(p.sideCarryYd!))))}. ${
    bestMarker
      ? `${bestMarker.label}: ${compactShotLabel(bestMarker.shot)}.`
      : "No target-corridor shot is available."
  } ${
    worstShot
      ? `Largest visible miss: ${compactShotLabel(worstShot)} at ${formatSigned(
          worstShot.sideCarryYd,
        )}.`
      : ""
  }`;
}

function buildTrajectoryChartSummary(shots: ChartPoint[], view: TrajectoryView) {
  const points = shots.filter(hasTrajectoryData);

  if (points.length === 0) {
    return "No trajectory chart data is available for the visible club filter.";
  }

  const apexes = points.map((shot) => shot.apexFt).filter(isNumber);
  const averageApex = meanNumber(apexes);
  const highestApex = max(apexes);
  const longest = [...points]
    .filter((shot) => isNumber(shot.carryYd) || isNumber(shot.totalYd))
    .sort((left, right) => (right.carryYd ?? 0) - (left.carryYd ?? 0))[0];
  const modeLabel = view === "averages" ? "club-average" : "individual-shot";

  return `${points.length} ${modeLabel} trajectory point${points.length === 1 ? "" : "s"}. Average apex is ${formatFeet(
    averageApex,
  )}; highest apex is ${formatFeet(highestApex)}. ${
    longest
      ? `Longest visible flight: ${compactShotLabel(longest)} at ${formatNullable(
          longest.carryYd ?? null,
        )}.`
      : "No carry distance is available."
  }`;
}

function buildDispersionChartRows(shots: ChartPoint[]): ChartFallbackRow[] {
  return shots.filter(hasDispersionData).map((shot) => ({
    _key: shot.id,
    club: shot.clubLabel,
    shot: shot.shotNumber ? `#${shot.shotNumber}` : "-",
    carry: formatNullable(shot.carryYd),
    side: formatSigned(shot.sideCarryYd),
    start: formatDegrees(shot.launchDirectionDeg),
    curve: formatShotCurve(shot),
    total: formatNullable(shot.totalYd),
  }));
}

function buildTrajectoryChartRows(shots: ChartPoint[]): ChartFallbackRow[] {
  return shots.filter(hasTrajectoryData).map((shot) => ({
    _key: shot.id,
    club: shot.clubLabel,
    shot: shot.shotNumber ? `#${shot.shotNumber}` : "-",
    carry: formatNullable(shot.carryYd ?? null),
    apex: formatFeet(shot.apexFt),
    ballSpeed: isNumber(shot.ballSpeedMph)
      ? `${numberFormatter.format(shot.ballSpeedMph)} mph`
      : "-",
  }));
}

function DispersionPanelFooter({ shots, scale }: { shots: ChartPoint[]; scale: DispersionScale }) {
  const points = shots.filter(hasDispersionData);
  const { maxSideYd: maxSide, maxCarryYd: maxCarry, targetSideYd: targetSide } = scale;
  const buckets = buildDispersionCorridorBuckets(
    points.map((shot) => shot.sideCarryYd),
    {
      maxSideYd: maxSide,
      targetSideYd: targetSide,
    },
  );
  const bestMarkerLabel = bestTargetCorridorShot(points, targetSide)?.label ?? "Best in corridor";

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Locked scale: ±{maxSide} yd left/right · {maxCarry} yd carry. Target ±{targetSide} yd.
      </p>
      <p className="text-xs text-muted-foreground">
        {points.length} landings in distribution statistics. The 50% and 80% contours use a single
        club with at least four non-collinear landings.
      </p>
      <DispersionCorridorStats buckets={buckets} />
      <DispersionMarkerLegend bestMarkerLabel={bestMarkerLabel} />
    </div>
  );
}

function DispersionCorridorStats({ buckets }: { buckets: DispersionCorridorBucket[] }) {
  if (buckets.length === 0) {
    return null;
  }

  const total = buckets[0]?.total ?? 0;

  return (
    <div className="@container rounded-lg border border-border bg-card p-2">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <p className="font-semibold text-foreground">Corridor split</p>
        <p className="text-[11px] text-muted-foreground">{total} plotted shots</p>
      </div>
      <div className="grid grid-cols-1 gap-1.5 @min-[24rem]:grid-cols-5">
        {buckets.map((bucket) => (
          <div
            key={bucket.id}
            aria-label={`${bucket.label}: ${formatPercent(bucket.percent)} of shots, ${formatCorridorRange(bucket)}`}
            className={cn(
              "min-w-0 rounded-md px-2 py-1.5 text-xs",
              corridorBucketClass(bucket.tone),
            )}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
              <span className="font-medium">{shortCorridorLabel(bucket)}</span>
              <span className="shrink-0 text-sm font-semibold">
                {formatPercent(bucket.percent)}
              </span>
            </div>
            <p
              className={cn(
                "mt-0.5 text-[10px] font-medium leading-3",
                corridorRangeClass(bucket.tone),
              )}
            >
              {formatCorridorRange(bucket)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function DispersionMarkerLegend({ bestMarkerLabel }: { bestMarkerLabel: string }) {
  return (
    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2 py-1">
        <span className="h-2 w-5 rounded-full border-2 border-primary bg-primary/10" aria-hidden />
        50% ellipse
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2 py-1">
        <span
          className="h-2 w-5 rounded-full border border-dashed border-chart-2 bg-chart-2/10"
          aria-hidden
        />
        80% ellipse
      </span>
      <MarkerLegendItem marker="M" label="Median landing" tone="slate" />
      <MarkerLegendItem marker="2" label="Worst miss" tone="pink" />
      <MarkerLegendItem marker="3" label={bestMarkerLabel} tone="green" />
    </div>
  );
}

function MarkerLegendItem({
  marker,
  label,
  tone,
}: {
  marker: string;
  label: string;
  tone: "green" | "pink" | "slate";
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2 py-1">
      <span
        className={cn(
          "grid size-4 place-items-center rounded-full text-[10px] font-bold text-white",
          tone === "green" ? "bg-primary" : tone === "pink" ? "bg-destructive" : "bg-foreground",
        )}
      >
        {marker}
      </span>
      {label}
    </span>
  );
}

function TrajectoryInsightCards({ shots, apexLimit }: { shots: ChartPoint[]; apexLimit: number }) {
  const points = shots.filter(hasTrajectoryData);
  const apexes = points.map((shot) => shot.apexFt).filter(isNumber);
  if (points.length === 0) return null;
  const byClub = averageTrajectoryPoints(points);
  const longest = points.reduce((best, shot) => (shot.carryYd > best.carryYd ? shot : best));
  const penetrating = points.reduce((best, shot) =>
    shot.apexFt < best.apexFt || (shot.apexFt === best.apexFt && shot.carryYd > best.carryYd)
      ? shot
      : best,
  );

  return (
    <div className="grid grid-cols-2 gap-2 text-xs">
      <TrajectoryInsight label="Avg apex" value={formatFeet(meanNumber(apexes))} />
      <TrajectoryInsight label="Highest" value={formatFeet(max(apexes))} />
      <TrajectoryInsight label="Longest carry" value={formatNullable(longest.carryYd)} />
      <TrajectoryInsight label="Most penetrating" value={compactShotLabel(penetrating)} />
      <p className="col-span-2 text-[11px] text-muted-foreground">
        Axis max: {formatFeet(apexLimit)}
      </p>
      {byClub.length > 1 ? (
        <div className="col-span-2 mt-2 max-h-64 overflow-auto">
          <table className="w-full text-right tabular-nums">
            <caption className="pb-2 text-left text-sm font-semibold">
              Club averages for plotted shots
            </caption>
            <thead className="sticky top-0 bg-card text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 text-left">
                  Club
                </th>
                <th scope="col">Shots</th>
                <th scope="col">Carry</th>
                <th scope="col">Apex</th>
              </tr>
            </thead>
            <tbody>
              {byClub.map((club) => (
                <tr key={club.clubType} className="border-t">
                  <th scope="row" className="py-3 pr-2 text-left font-medium">
                    <span
                      className="mr-2 inline-block size-2 rounded-full"
                      aria-hidden
                      style={{ backgroundColor: club.color }}
                    />
                    {club.clubLabel}
                  </th>
                  <td>{club.shotCount}</td>
                  <td className="pl-2 font-semibold">{formatNullable(club.carryYd)}</td>
                  <td className="pl-2">{formatFeet(club.apexFt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function TrajectoryInsight({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-2.5 py-2">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

function ClubLegend({ clubs }: { clubs: ClubChartGroup[] }) {
  if (clubs.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-x-3 gap-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
      {clubs.map((club) => (
        <span key={club.clubType} className="inline-flex items-center gap-1.5">
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: club.color }}
            aria-hidden
          />
          {club.clubLabel}
        </span>
      ))}
    </div>
  );
}

function DispersionChart({
  shots,
  scale,
  course,
  layout,
  selectedShotId,
  pinnedShotId,
  onSelectShot,
}: {
  shots: ChartPoint[];
  scale: DispersionScale;
  course: boolean;
  layout: DispersionLayout;
  selectedShotId: string | null;
  pinnedShotId?: string;
  onSelectShot?: (shotId: string) => void;
}) {
  const plotClipId = useId();
  const padding = dispersionPadding;
  const points = shots.filter(hasDispersionData);
  const width = layout === "portrait" ? dispersionWidth : chartWidth;
  const height = layout === "portrait" ? dispersionHeight : chartHeight;
  const { maxCarryYd: maxCarry, maxSideYd: maxSide, targetSideYd: centerZone } = scale;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const yTicks = ticks(maxCarry, 4);
  const xTicks = [-maxSide, -maxSide / 2, 0, maxSide / 2, maxSide];
  const xScale = (value: number) => padding.left + ((value + maxSide) / (maxSide * 2)) * plotWidth;
  const yScale = (value: number) => padding.top + plotHeight - (value / maxCarry) * plotHeight;
  const medianSide = medianNumber(points.map((shot) => shot.sideCarryYd ?? null));
  const medianCarry = medianNumber(points.map((shot) => shot.carryYd ?? null));
  const medianY = yScale(medianCarry ?? 0);
  const medianLabelY = medianY + (medianY < padding.top + 28 ? 15 : -15);
  const clubAverages = averageDispersionPoints(points);
  const shapeModel = buildTopDownShapeModel(points, scale, { width, height });
  const bestMarker = bestTargetCorridorShot(points, centerZone);
  const worstShot = worstDispersionShot(points);
  const cloud = points.map((p): [number, number] => [xScale(p.sideCarryYd!), yScale(p.carryYd!)]);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("mx-auto block h-auto w-full", layout === "portrait" && "max-w-[492px]")}
      data-dispersion-max-side={maxSide}
      data-dispersion-max-carry={maxCarry}
      data-dispersion-target-side={centerZone}
      role={onSelectShot ? "group" : "img"}
      aria-label={
        onSelectShot
          ? "Interactive dispersion chart. Select a shot point to inspect its details."
          : "Dispersion chart"
      }
    >
      <defs>
        <clipPath id={plotClipId} clipPathUnits="userSpaceOnUse">
          <rect x={padding.left} y={padding.top} width={plotWidth} height={plotHeight} />
        </clipPath>
      </defs>
      <rect x={0} y={0} width={width} height={height} fill="white" />
      {course && (
        <CoursePlotBackdrop
          view="fairway"
          x={padding.left}
          y={padding.top}
          width={plotWidth}
          height={plotHeight}
        />
      )}
      <rect
        x={xScale(-centerZone)}
        y={padding.top}
        width={xScale(centerZone) - xScale(-centerZone)}
        height={plotHeight}
        fill="#ecfdf5"
        fillOpacity={0.16}
      />
      {[-centerZone, centerZone].map((edge) => (
        <line
          key={edge}
          x1={xScale(edge)}
          x2={xScale(edge)}
          y1={padding.top}
          y2={height - padding.bottom}
          stroke="var(--mobile-chart-target)"
          opacity=".55"
          strokeDasharray="4 5"
        />
      ))}
      <text
        x={xScale(-maxSide * 0.72)}
        y={18}
        textAnchor="middle"
        className="fill-slate-500 text-[11px]"
      >
        left miss
      </text>
      <text
        x={xScale(maxSide * 0.72)}
        y={18}
        textAnchor="middle"
        className="fill-slate-500 text-[11px]"
      >
        right miss
      </text>
      <text
        x={xScale(0)}
        y={18}
        textAnchor="middle"
        className="fill-emerald-700 text-[10px] font-semibold uppercase tracking-[0.08em]"
      >
        Target ±{centerZone} yd
      </text>
      <LandingContours cloud={cloud} clubCount={clubAverages.length} clipId={plotClipId} />
      {yTicks.map((tick) => (
        <g key={`y-${tick}`}>
          <line
            x1={padding.left}
            x2={width - padding.right}
            y1={yScale(tick)}
            y2={yScale(tick)}
            stroke="#e5e7eb"
          />
          <text
            x={padding.left - 10}
            y={yScale(tick) + 4}
            textAnchor="end"
            className="fill-slate-600 text-[12px]"
          >
            {tick}
          </text>
        </g>
      ))}
      {xTicks.map((tick) => (
        <g key={`x-${tick}`}>
          <line
            x1={xScale(tick)}
            x2={xScale(tick)}
            y1={padding.top}
            y2={height - padding.bottom}
            stroke={tick === 0 ? "#111827" : "#e5e7eb"}
            strokeDasharray={tick === 0 ? undefined : "4 4"}
            strokeWidth={tick === 0 ? 1.75 : 1}
          />
          <text
            x={xScale(tick)}
            y={height - 18}
            textAnchor="middle"
            className="fill-slate-600 text-[12px]"
          >
            {formatTick(tick)}
          </text>
        </g>
      ))}
      <text x={padding.left - 10} y={18} textAnchor="end" className="fill-slate-600 text-[12px]">
        carry yd
      </text>
      <text x={width / 2} y={height - 5} textAnchor="middle" className="fill-slate-600 text-[12px]">
        left / right yd
      </text>
      {shapeModel.traces.map(({ shot, trace }) => (
        <path
          key={`shape-trace-${shot.id}`}
          d={chartShapePath({
            shot,
            xScale,
            yScale,
          })}
          fill="none"
          stroke={trace.source === "estimated" ? shot.color : "rgba(15,23,42,0.45)"}
          strokeLinecap="round"
          strokeWidth={trace.source === "estimated" ? 1.55 : 1.05}
          strokeOpacity={trace.source === "estimated" ? 0.32 : 0.2}
          pointerEvents="none"
        >
          <title>{`${shotTitle(shot)}; ${shapeTraceTitle(trace)}`}</title>
        </path>
      ))}
      {points.map((shot) => {
        const carry = shot.carryYd ?? 0;
        const side = shot.sideCarryYd ?? 0;
        const selected = shot.id === selectedShotId;

        return (
          <g
            key={shot.id}
            data-dispersion-club={shot.clubType}
            data-today-shot-point={shot.id}
            tabIndex={onSelectShot ? 0 : undefined}
            role={onSelectShot ? "button" : "img"}
            aria-label={onSelectShot ? `Select ${shotTitle(shot)} for details` : shotTitle(shot)}
            aria-pressed={onSelectShot ? selected : undefined}
            onClick={() => onSelectShot?.(shot.id)}
            onKeyDown={(event) => handleShotSelectionKeyDown(event, shot.id, onSelectShot)}
            className={cn("group outline-none", onSelectShot && "cursor-pointer")}
          >
            <circle
              cx={xScale(side)}
              cy={yScale(carry)}
              r={13}
              fill="transparent"
              stroke="transparent"
              strokeWidth={2}
              className="group-focus-visible:stroke-slate-950"
            />
            {selected ? (
              <circle
                cx={xScale(side)}
                cy={yScale(carry)}
                r={9}
                fill="none"
                stroke="#0f172a"
                strokeWidth={2.5}
                pointerEvents="none"
              />
            ) : null}
            <circle
              cx={xScale(side)}
              cy={yScale(carry)}
              r={selected ? 5.6 : 4.8}
              fill={shot.color}
              fillOpacity={selected ? 1 : 0.84}
              stroke="white"
              strokeWidth={1.5}
              pointerEvents="none"
            />
            <title>{shotTitle(shot)}</title>
          </g>
        );
      })}
      {points
        .filter((point) => point.id === pinnedShotId)
        .map((point) => (
          <rect
            key={point.id}
            data-pinned-landing={point.id}
            x={xScale(point.sideCarryYd!) - 11}
            y={yScale(point.carryYd!) - 11}
            width={22}
            height={22}
            rx={3}
            fill="none"
            stroke="#a45908"
            strokeWidth={3}
            pointerEvents="none"
          />
        ))}
      {clubAverages.map((average) => {
        const x = xScale(average.sideYd);
        const y = yScale(average.carryYd);

        return (
          <path
            key={`avg-${average.clubType}`}
            data-dispersion-club={average.clubType}
            d={`M ${x} ${y - 8} L ${x + 8} ${y} L ${x} ${y + 8} L ${x - 8} ${y} Z`}
            fill={average.color}
            stroke="white"
            strokeWidth={1.5}
            tabIndex={0}
            role="img"
            aria-label={`${average.clubLabel} average landing`}
            className="outline-none focus-visible:stroke-foreground focus-visible:stroke-[3px]"
            pointerEvents="none"
          >
            <title>{`${average.clubLabel} average: ${formatNullable(average.carryYd)} carry, ${formatSigned(average.sideYd)} side`}</title>
          </path>
        );
      })}
      {bestMarker ? (
        <DispersionMarker
          shot={bestMarker.shot}
          x={xScale(bestMarker.shot.sideCarryYd ?? 0)}
          y={yScale(bestMarker.shot.carryYd ?? 0)}
          label={bestMarker.label}
          marker="3"
          tone="green"
        />
      ) : null}
      {worstShot && worstShot.id !== bestMarker?.shot.id ? (
        <DispersionMarker
          shot={worstShot}
          x={xScale(worstShot.sideCarryYd ?? 0)}
          y={yScale(worstShot.carryYd ?? 0)}
          label="Worst miss"
          marker="2"
          tone="pink"
        />
      ) : null}
      {isNumber(medianSide) && isNumber(medianCarry) ? (
        <g pointerEvents="none">
          <circle
            cx={xScale(medianSide)}
            cy={yScale(medianCarry)}
            r={9}
            fill="none"
            stroke="#0f172a"
            strokeWidth={2}
          />
          <line
            x1={xScale(medianSide) - 13}
            x2={xScale(medianSide) + 13}
            y1={yScale(medianCarry)}
            y2={yScale(medianCarry)}
            stroke="#0f172a"
            strokeWidth={2}
          />
          <line
            x1={xScale(medianSide)}
            x2={xScale(medianSide)}
            y1={yScale(medianCarry) - 13}
            y2={yScale(medianCarry) + 13}
            stroke="#0f172a"
            strokeWidth={2}
          />
          <circle
            cx={xScale(medianSide) + 15}
            cy={medianLabelY}
            r={9}
            fill="#0f172a"
            stroke="white"
            strokeWidth={1.5}
          />
          <text
            x={xScale(medianSide) + 15}
            y={medianLabelY + 4}
            textAnchor="middle"
            className="fill-white text-[10px] font-bold"
          >
            M
          </text>
          <title>{`Median landing: ${formatNullable(medianCarry)} carry, ${formatSigned(medianSide)} side`}</title>
        </g>
      ) : null}
    </svg>
  );
}

function DispersionMarker({
  shot,
  x,
  y,
  label,
  marker,
  tone,
}: {
  shot: ChartPoint;
  x: number;
  y: number;
  label: string;
  marker: string;
  tone: "green" | "pink";
}) {
  const color = tone === "green" ? "#059669" : "#db2777";
  const badgeY = y + (y < dispersionPadding.top + 28 ? 14 : -14);

  return (
    <g data-dispersion-club={shot.clubType} pointerEvents="none">
      <circle cx={x} cy={y} r={10} fill="none" stroke={color} strokeWidth={2.5} />
      <circle cx={x} cy={y} r={3.4} fill={color} />
      <circle cx={x + 14} cy={badgeY} r={9} fill={color} stroke="white" strokeWidth={1.5} />
      <text
        x={x + 14}
        y={badgeY + 4}
        textAnchor="middle"
        className="fill-white text-[10px] font-bold"
      >
        {marker}
      </text>
      <title>{`${label}: ${shotTitle(shot)}`}</title>
    </g>
  );
}

function TrajectoryChart({
  shots,
  view,
  course,
  carryLimit,
  apexLimit,
  selectedShotId,
  pinnedShotId,
  onSelectShot,
}: {
  shots: ChartPoint[];
  view: TrajectoryView;
  course: boolean;
  carryLimit?: number;
  apexLimit?: number;
  selectedShotId: string | null;
  pinnedShotId?: string;
  onSelectShot?: (shotId: string) => void;
}) {
  const points = shots.filter(hasTrajectoryData);
  const maxCarry = carryLimit ?? carryAxisMax(max(points.map((shot) => shot.carryYd ?? 0)));
  const maxApex = apexLimit ?? niceTrajectoryMax(max(points.map((shot) => shot.apexFt ?? 0)));
  const yTicks = ticks(maxApex, 4);
  const xTicks = ticks(maxCarry, 5);
  const xScale = (value: number) => padding.left + (value / maxCarry) * plotWidth;
  const yScale = (value: number) => padding.top + plotHeight - (value / maxApex) * plotHeight;
  const averageTrajectories = view === "averages" ? averageTrajectoryPoints(points) : [];

  return (
    <svg
      viewBox={`0 0 ${chartWidth} ${chartHeight}`}
      className="block h-auto w-full"
      data-trajectory-max-carry={maxCarry}
      role={view === "shots" && onSelectShot ? "group" : "img"}
      aria-label={
        view === "shots" && onSelectShot
          ? "Interactive trajectory chart. Select an individual flight to inspect its shot."
          : "Trajectory chart"
      }
    >
      <rect x={0} y={0} width={chartWidth} height={chartHeight} fill="white" />
      {course && (
        <CoursePlotBackdrop
          view="range"
          x={padding.left}
          y={padding.top}
          width={plotWidth}
          height={plotHeight}
        />
      )}
      {yTicks.map((tick) => (
        <g key={`apex-${tick}`}>
          <line
            x1={padding.left}
            x2={chartWidth - padding.right}
            y1={yScale(tick)}
            y2={yScale(tick)}
            stroke="#e5e7eb"
          />
          <text
            x={padding.left - 10}
            y={yScale(tick) + 4}
            textAnchor="end"
            className="fill-slate-600 text-[12px]"
          >
            {tick}
          </text>
        </g>
      ))}
      {xTicks.map((tick) => (
        <g key={`carry-${tick}`}>
          <line
            x1={xScale(tick)}
            x2={xScale(tick)}
            y1={padding.top}
            y2={chartHeight - padding.bottom}
            stroke="#eef2f7"
          />
          <text
            x={xScale(tick)}
            y={chartHeight - 18}
            textAnchor="middle"
            className="fill-slate-600 text-[12px]"
          >
            {tick}
          </text>
        </g>
      ))}
      <line
        x1={padding.left}
        x2={chartWidth - padding.right}
        y1={yScale(0)}
        y2={yScale(0)}
        stroke="#111827"
        opacity={0.55}
      />
      <text x={padding.left} y={18} className="fill-slate-600 text-[12px]">
        apex ft
      </text>
      <text
        x={chartWidth / 2}
        y={chartHeight - 5}
        textAnchor="middle"
        className="fill-slate-600 text-[12px]"
      >
        carry yd
      </text>
      {points.map((shot) => {
        const carry = shot.carryYd ?? 0;
        const apex = shot.apexFt ?? 0;
        const startX = xScale(0);
        const startY = yScale(0);
        const endX = xScale(carry);
        const endY = yScale(0);
        const controlX = xScale(carry / 2);
        const controlY = yScale(2 * apex);
        const selected = shot.id === selectedShotId;
        const pinned = view === "shots" && shot.id === pinnedShotId;
        const selectable = view === "shots" && Boolean(onSelectShot);
        const path = `M ${startX} ${startY} Q ${controlX} ${controlY} ${endX} ${endY}`;

        return (
          <g
            key={shot.id}
            data-chart-club={shot.clubType}
            data-today-shot-flight={shot.id}
            tabIndex={selectable ? 0 : undefined}
            role={selectable ? "button" : "img"}
            aria-label={selectable ? `Select ${shotTitle(shot)} for details` : shotTitle(shot)}
            aria-pressed={selectable ? selected : undefined}
            onClick={() => selectable && onSelectShot?.(shot.id)}
            onKeyDown={(event) =>
              selectable && handleShotSelectionKeyDown(event, shot.id, onSelectShot)
            }
            className={cn("group outline-none", selectable && "cursor-pointer")}
          >
            {selectable ? (
              <path
                d={path}
                fill="none"
                stroke="transparent"
                strokeWidth={14}
                strokeLinecap="round"
                className="group-focus-visible:stroke-slate-950/20"
              />
            ) : null}
            <path
              d={path}
              fill="none"
              stroke={pinned ? "#a45908" : shot.color}
              strokeDasharray={pinned ? "9 6" : undefined}
              strokeWidth={selected || pinned ? 4 : view === "averages" ? 1.25 : 1.8}
              strokeOpacity={selected || pinned ? 0.95 : view === "averages" ? 0.16 : 0.34}
              strokeLinecap="round"
              pointerEvents="none"
            />
            {view === "shots" ? (
              <>
                {selected ? (
                  <circle
                    cx={endX}
                    cy={endY}
                    r={9}
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth={2.5}
                    pointerEvents="none"
                  />
                ) : null}
                <circle
                  cx={endX}
                  cy={endY}
                  r={selected ? 5.5 : 4}
                  fill={shot.color}
                  stroke="white"
                  strokeWidth={1.5}
                  pointerEvents="none"
                />
              </>
            ) : null}
            <title>{shotTitle(shot)}</title>
          </g>
        );
      })}
      {view === "averages"
        ? averageTrajectories.map((trajectory) => {
            const startX = xScale(0);
            const startY = yScale(0);
            const endX = xScale(trajectory.carryYd);
            const endY = yScale(0);
            const controlX = xScale(trajectory.carryYd / 2);
            const controlY = yScale(2 * trajectory.apexFt);

            return (
              <g key={`trajectory-${trajectory.clubType}`}>
                <path
                  data-chart-club={trajectory.clubType}
                  d={`M ${startX} ${startY} Q ${controlX} ${controlY} ${endX} ${endY}`}
                  fill="none"
                  stroke={trajectory.color}
                  strokeWidth={4}
                  strokeOpacity={0.88}
                  strokeLinecap="round"
                  tabIndex={0}
                  role="img"
                  aria-label={`${trajectory.clubLabel} average trajectory from ${trajectory.shotCount} shots`}
                  className="outline-none focus-visible:stroke-foreground focus-visible:stroke-[6px]"
                >
                  <title>{`${trajectory.clubLabel} average (${trajectory.shotCount} shots): ${formatNullable(trajectory.carryYd)} carry, ${formatFeet(trajectory.apexFt)} apex`}</title>
                </path>
                <circle
                  cx={endX}
                  cy={endY}
                  r={4}
                  fill={trajectory.color}
                  stroke="white"
                  strokeWidth={1.5}
                />
              </g>
            );
          })
        : null}
    </svg>
  );
}

type RenderedTopDownShapeTrace = {
  shot: ChartPoint;
  trace: ShotShapeTrace;
};

function buildTopDownShapeModel(
  shots: ChartPoint[],
  scale: DispersionScale = buildDispersionScale(shots),
  dimensions = { width: dispersionWidth, height: dispersionHeight },
) {
  const padding = dispersionPadding;
  const points = shots.filter(hasDispersionData);
  const { maxCarryYd: maxCarry, maxSideYd: maxSide } = scale;
  const plotWidth = dimensions.width - padding.left - padding.right;
  const plotHeight = dimensions.height - padding.top - padding.bottom;
  const traces = points
    .map((shot) => {
      const carryYd = shot.carryYd ?? null;
      const sideCarryYd = shot.sideCarryYd;
      const trace = buildShotShapeTrace({
        id: shot.id,
        carryYd,
        sideCarryYd,
        launchDirectionDeg: shot.launchDirectionDeg,
        maxCarryYd: maxCarry,
        maxSideYd: maxSide,
      });

      return trace && isNumber(carryYd) && isNumber(sideCarryYd)
        ? {
            shot,
            trace: {
              ...trace,
              landingX: padding.left + ((sideCarryYd + maxSide) / (maxSide * 2)) * plotWidth,
              landingY: padding.top + plotHeight - (carryYd / maxCarry) * plotHeight,
            },
          }
        : null;
    })
    .filter((item): item is RenderedTopDownShapeTrace => item !== null);

  return {
    traces,
    estimatedCount: traces.filter(({ trace }) => trace.source === "estimated").length,
    maxCarry,
    maxSide,
  };
}

function chartShapePath({
  shot,
  xScale,
  yScale,
}: {
  shot: ChartPoint;
  xScale: (value: number) => number;
  yScale: (value: number) => number;
}) {
  const carryYd = shot.carryYd ?? 0;
  const sideCarryYd = shot.sideCarryYd ?? 0;

  if (carryYd <= 0 || !isNumber(shot.launchDirectionDeg)) {
    return `M ${xScale(0)} ${yScale(0)} L ${xScale(sideCarryYd)} ${yScale(carryYd)}`;
  }

  const theta = (shot.launchDirectionDeg * Math.PI) / 180;
  const startSlope = Math.tan(theta);
  const bendCoefficient = (sideCarryYd - startSlope * carryYd) / (carryYd * carryYd);

  return Array.from({ length: 41 }, (_, index) => {
    const downrangeYd = carryYd * (index / 40);
    const offlineYd = bendCoefficient * downrangeYd * downrangeYd + startSlope * downrangeYd;
    return `${index === 0 ? "M" : "L"} ${svgCoordinate(xScale(offlineYd))} ${svgCoordinate(yScale(downrangeYd))}`;
  }).join(" ");
}

function svgCoordinate(value: number) {
  return Math.round(value * 1000) / 1000;
}

function averageDispersionPoints(points: ChartPoint[]): AverageDispersion[] {
  const groups = new Map<
    string,
    {
      clubLabel: string;
      color: string;
      sides: number[];
      carries: number[];
    }
  >();

  for (const point of points) {
    const carry = point.carryYd;

    if (!isNumber(point.sideCarryYd) || !isNumber(carry)) {
      continue;
    }

    const group = groups.get(point.clubType) ?? {
      clubLabel: point.clubLabel,
      color: point.color,
      sides: [],
      carries: [],
    };
    group.sides.push(point.sideCarryYd);
    group.carries.push(carry);
    groups.set(point.clubType, group);
  }

  return [...groups.entries()]
    .map(([clubType, group]) => ({
      clubType,
      clubLabel: group.clubLabel,
      color: group.color,
      sideYd: meanArray(group.sides),
      carryYd: meanArray(group.carries),
    }))
    .sort((left, right) => sortClub(left.clubType) - sortClub(right.clubType));
}

function averageTrajectoryPoints(points: ChartPoint[]): AverageTrajectory[] {
  const groups = new Map<
    string,
    {
      clubLabel: string;
      color: string;
      carries: number[];
      apexes: number[];
    }
  >();

  for (const point of points) {
    const carry = point.carryYd;
    const apex = point.apexFt;

    if (!isNumber(carry) || !isNumber(apex)) {
      continue;
    }

    const group = groups.get(point.clubType) ?? {
      clubLabel: point.clubLabel,
      color: point.color,
      carries: [],
      apexes: [],
    };
    group.carries.push(carry);
    group.apexes.push(apex);
    groups.set(point.clubType, group);
  }

  return [...groups.entries()]
    .map(([clubType, group]) => ({
      clubType,
      clubLabel: group.clubLabel,
      color: group.color,
      shotCount: group.carries.length,
      carryYd: meanArray(group.carries),
      apexFt: meanArray(group.apexes),
    }))
    .sort((left, right) => sortClub(left.clubType) - sortClub(right.clubType));
}

function bestTargetCorridorShot(
  points: ChartPoint[],
  targetSideYd: number,
): { shot: ChartPoint; label: string } | null {
  const validShots = points.filter(hasDispersionData);
  const corridorShot = [...validShots]
    .filter((shot) => {
      const distance = shot.carryYd;

      return (
        isNumber(distance) &&
        isNumber(shot.sideCarryYd) &&
        Math.abs(shot.sideCarryYd) <= targetSideYd
      );
    })
    .sort(
      (left, right) =>
        (right.carryYd ?? 0) - (left.carryYd ?? 0) ||
        Math.abs(left.sideCarryYd ?? 999) - Math.abs(right.sideCarryYd ?? 999),
    )[0];

  if (corridorShot) {
    return { shot: corridorShot, label: "Best in corridor" };
  }

  const straightestShot =
    [...validShots].sort(
      (left, right) =>
        Math.abs(left.sideCarryYd ?? 999) - Math.abs(right.sideCarryYd ?? 999) ||
        (right.carryYd ?? 0) - (left.carryYd ?? 0),
    )[0] ?? null;

  return straightestShot ? { shot: straightestShot, label: "Straightest shot" } : null;
}

function worstDispersionShot(points: ChartPoint[]) {
  return (
    [...points]
      .filter(hasDispersionData)
      .sort(
        (left, right) =>
          Math.abs(right.sideCarryYd ?? 0) - Math.abs(left.sideCarryYd ?? 0) ||
          (right.carryYd ?? 0) - (left.carryYd ?? 0),
      )[0] ?? null
  );
}

function buildClubGroups(shots: TodayChartShot[]): ClubChartGroup[] {
  const groups = new Map<string, ClubChartGroup>();

  for (const shot of shots) {
    const current = groups.get(shot.clubType) ?? {
      clubType: shot.clubType,
      clubLabel: shot.clubLabel,
      color: colorForClub(shot.clubType),
      shotCount: 0,
    };
    current.shotCount += 1;
    groups.set(shot.clubType, current);
  }

  return [...groups.values()].sort(
    (left, right) => sortClub(left.clubType) - sortClub(right.clubType),
  );
}

function dispersionOutlierIds(shots: TodayChartShot[]) {
  const ids = new Set<string>();
  const groups = new Map<string, TodayChartShot[]>();
  for (const shot of shots.filter(hasDispersionData)) {
    groups.set(shot.clubType, [...(groups.get(shot.clubType) ?? []), shot]);
  }
  for (const rows of groups.values()) {
    if (rows.length < 7) continue;
    const sides = rows.map((shot) => shot.sideCarryYd ?? 0);
    const carries = rows.map((shot) => shot.carryYd ?? 0);
    const sideMean = rawMean(sides);
    const carryMean = rawMean(carries);
    const sideDeviation = standardDeviation(sides, sideMean);
    const carryDeviation = standardDeviation(carries, carryMean);
    for (const shot of rows) {
      const sideZ =
        sideDeviation > 0 ? Math.abs((shot.sideCarryYd! - sideMean) / sideDeviation) : 0;
      const carry = shot.carryYd ?? 0;
      const carryZ = carryDeviation > 0 ? Math.abs((carry - carryMean) / carryDeviation) : 0;
      if (sideZ > 2.2 || carryZ > 2.2) ids.add(shot.id);
    }
  }
  return ids;
}

function colorForClub(clubType: string) {
  return (
    clubColors[clubType] ?? fallbackColors[Math.abs(hashText(clubType)) % fallbackColors.length]
  );
}

function sortClub(clubType: string) {
  if (clubType === "driver") return 10;

  const wood = clubType.match(/^([1-9])w$/);
  if (wood) return 20 + Number(wood[1]);

  const hybrid = clubType.match(/^([1-9])h$/);
  if (hybrid) return 35 + Number(hybrid[1]);

  const iron = clubType.match(/^([1-9])i$/);
  if (iron) return 50 + Number(iron[1]);

  const wedgeOrder: Record<string, number> = {
    pw: 90,
    gw: 91,
    aw: 92,
    sw: 93,
    lw: 94,
  };

  return wedgeOrder[clubType] ?? 120;
}

function hasDispersionData(shot: TodayChartShot) {
  return (
    !shot.alignmentFlagged &&
    isNumber(shot.sideCarryYd) &&
    isNumber(shot.carryYd) &&
    shot.carryYd >= 0
  );
}

function hasTrajectoryData<T extends TodayChartShot>(
  shot: T,
): shot is T & { carryYd: number; apexFt: number } {
  return isNumber(shot.carryYd) && shot.carryYd > 0 && isNumber(shot.apexFt) && shot.apexFt >= 0;
}

function shotTitle(shot: TodayChartShot) {
  const shotNumber = shot.shotNumber ? ` #${shot.shotNumber}` : "";
  return `${shot.clubLabel}${shotNumber}: ${formatNullable(shot.carryYd)} carry, ${formatSigned(shot.sideCarryYd)} side`;
}

function handleShotSelectionKeyDown(
  event: ReactKeyboardEvent<SVGGElement>,
  shotId: string,
  onSelectShot?: (shotId: string) => void,
) {
  if (!onSelectShot || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  onSelectShot(shotId);
}

function shapeTraceTitle(trace: ShotShapeTrace) {
  return trace.source === "estimated"
    ? `Launch-derived curve, ${formatSigned(trace.curveYd)} curve`
    : "Straight line to landing point";
}

function compactShotLabel(shot: TodayChartShot) {
  return `${shot.clubLabel}${shot.shotNumber ? ` #${shot.shotNumber}` : ""}`;
}

function max(values: number[]) {
  return values.reduce((current, value) => Math.max(current, value), 0);
}

function meanNumber(values: Array<number | null | undefined>) {
  const numbers = values.filter(isNumber);
  return numbers.length > 0 ? meanArray(numbers) : null;
}

function medianNumber(values: Array<number | null | undefined>) {
  const numbers = values.filter(isNumber).sort((left, right) => left - right);
  if (numbers.length === 0) return null;
  const middle = Math.floor(numbers.length / 2);
  return numbers.length % 2 === 0
    ? ((numbers[middle - 1] ?? 0) + (numbers[middle] ?? 0)) / 2
    : (numbers[middle] ?? null);
}

function meanArray(values: number[]) {
  if (values.length === 0) return 0;
  const total = values.reduce((sum, value) => sum + value, 0);
  return Math.round((total / values.length) * 10) / 10;
}

function rawMean(values: number[]) {
  return values.length > 0 ? values.reduce((total, value) => total + value, 0) / values.length : 0;
}

function standardDeviation(values: number[], mean = rawMean(values)) {
  if (values.length < 2) return 0;
  return Math.sqrt(
    values.reduce((total, value) => total + (value - mean) ** 2, 0) / (values.length - 1),
  );
}

function niceMax(value: number, step: number) {
  return Math.max(step, Math.ceil(value / step) * step);
}

function niceTrajectoryMax(value: number) {
  return Math.max(60, niceMax(value + 10, 10));
}

function ticks(maxValue: number, count: number) {
  const step = niceMax(maxValue / count, 10);
  const values: number[] = [];

  for (let value = 0; value <= maxValue; value += step) {
    values.push(value);
  }

  if (values[values.length - 1] !== maxValue) {
    values.push(maxValue);
  }

  return [...new Set(values)];
}

function formatTick(value: number) {
  if (value === 0) return "0";
  return value > 0 ? `+${numberFormatter.format(value)}` : numberFormatter.format(value);
}

function formatNullable(value: number | null) {
  return value === null ? "--" : `${numberFormatter.format(value)} yd`;
}

function formatFeet(value: number | null) {
  return value === null ? "--" : `${numberFormatter.format(value)} ft`;
}

function formatShotCurve(shot: TodayChartShot) {
  const carryYd = shot.carryYd;

  if (
    !isNumber(carryYd) ||
    carryYd <= 0 ||
    !isNumber(shot.sideCarryYd) ||
    !isNumber(shot.launchDirectionDeg)
  ) {
    return "Landing line";
  }

  const startSlope = Math.tan((shot.launchDirectionDeg * Math.PI) / 180);
  return formatSigned(roundOne(shot.sideCarryYd - startSlope * carryYd));
}

function formatDegrees(value: number | null) {
  return value === null ? "--" : `${numberFormatter.format(value)} deg`;
}

function formatSigned(value: number | null) {
  if (value === null) return "--";
  const sign = value > 0 ? "+" : "";
  return `${sign}${numberFormatter.format(value)} yd`;
}

function roundOne(value: number) {
  return Math.round(value * 10) / 10;
}

function formatPercent(value: number) {
  return `${numberFormatter.format(value)}%`;
}

function formatCorridorRange(bucket: DispersionCorridorBucket) {
  const suffix = bucket.tone === "left" ? " L" : bucket.tone === "right" ? " R" : "";

  return `${formatTick(bucket.minYd)} to ${formatTick(bucket.maxYd)}${suffix}`;
}

function shortCorridorLabel(bucket: DispersionCorridorBucket) {
  if (bucket.id === "far-left") return "Far L";
  if (bucket.id === "left") return "Left";
  if (bucket.id === "right") return "Right";
  if (bucket.id === "far-right") return "Far R";
  return bucket.label;
}

function corridorBucketClass(tone: DispersionCorridorTone) {
  if (tone === "target") {
    return "bg-[var(--status-success-surface)] text-[var(--status-success-foreground)] ring-1 ring-[var(--status-success-border)]";
  }

  if (tone === "left") {
    return "bg-[var(--status-error-surface)] text-destructive";
  }

  return "bg-[var(--status-information-surface)] text-[var(--status-information-foreground)]";
}

function corridorRangeClass(tone: DispersionCorridorTone) {
  if (tone === "target") return "text-[var(--status-success-foreground)]";
  if (tone === "left") return "text-destructive";
  return "text-[var(--status-information-foreground)]";
}

function hashText(value: string) {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }

  return hash;
}

function statusPillClass(direction: ClubProgressComparison["direction"]) {
  if (direction === "improving") {
    return "bg-[var(--status-success-surface)] text-[var(--status-success-foreground)]";
  }
  if (direction === "declining") {
    return "bg-[var(--status-error-surface)] text-destructive";
  }
  return "bg-muted text-muted-foreground";
}

function isNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
