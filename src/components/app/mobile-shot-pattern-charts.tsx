"use client";

import { PinnedSwing, SwingNavigator, useSwingPin } from "@/components/app/swing-comparison";
import { LandingContours } from "@/components/visuals/landing-contours";
import { csvCell } from "@/lib/csv";
import { ShotTimeFilter, allShotTimes, withinShotTime } from "@/components/visuals/shot-time-range";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { normalizeClubType } from "@/lib/club-type";
import styles from "./mobile-shot-pattern-charts.module.css";
import { TodaySelectedShotRail } from "@/app/today/today-selected-shot-rail";
import type { ShotMasterDetailRow } from "@/app/shots/shots-master-detail-table";
import { useEffect, useId, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";

import { AppEmptyState } from "@/components/app/app-empty-state";
import { MobileFilterChipGroup, MobileSegmentedControl } from "@/components/app/mobile-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  defaultShotPatternClub,
  filterShotPatternPoints,
  shotPatternClubs,
  summarizeShotPattern,
  type ShotPatternPoint,
} from "@/lib/shot-pattern-chart-data";
import { buildDispersionScale, carryAxisMax, type DispersionScale } from "@/lib/dispersion-scale";
import { cn } from "@/lib/utils";

type ChartMode = "both" | "dispersion" | "flight";
type FlightMode = "shots" | "average";

const SharedShotPatternVisual = dynamic(
  () => import("@/app/today/today-shot-charts").then((module) => module.SharedShotPatternVisual),
  {
    loading: () => (
      <Skeleton
        className="aspect-[82/43] w-full rounded-xl"
        aria-label="Drawing measured shot pattern"
      />
    ),
  },
);

export function MobileShotPatternCharts({
  points,
  preferredClub,
  compact = false,
  defaultToAllClubs = false,
  defaultToAllShots = false,
  chartFirst = false,
  startWithDispersion = false,
  layout = "mobile",
  details = [],
  correctionClubs = [],
}: {
  points: ShotPatternPoint[];
  preferredClub?: string | null;
  compact?: boolean;
  defaultToAllClubs?: boolean;
  defaultToAllShots?: boolean;
  chartFirst?: boolean;
  startWithDispersion?: boolean;
  layout?: "mobile" | "desktop";
  details?: ShotMasterDetailRow[];
  correctionClubs?: Array<{ value: string; label: string }>;
}) {
  const clubs = useMemo(() => shotPatternClubs(points), [points]);
  const baseScale = useMemo(
    () => buildDispersionScale(layout === "mobile" ? points.filter(hasLandingPoint) : points),
    [layout, points],
  );
  const [requestedMode, setMode] = useState<ChartMode>(() =>
    startWithDispersion
      ? "dispersion"
      : chartFirst && points.some(hasFlightPoint)
        ? "flight"
        : "both",
  );
  const [timeRange, setTimeRange] = useState(allShotTimes);
  const [course, setCourse] = useState(true);
  const [corridor, setCorridor] = useState(10);
  const dispersionScale = {
    ...baseScale,
    targetSideYd: corridor,
    maxCarryYd: Math.max(
      baseScale.maxCarryYd,
      carryAxisMax(Math.max(0, ...points.filter(hasFlightPoint).map((p) => p.carryYd))),
    ),
  };
  const apexLimit = niceCeiling(
    Math.max(30, ...points.filter(hasFlightPoint).map((p) => p.apexFt)),
    20,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [flightMode, setFlightMode] = useState<FlightMode>("shots");
  const [club, setClub] = useState(() =>
    defaultToAllClubs && clubs.length > 1 ? "all" : defaultShotPatternClub(clubs, preferredClub),
  );
  const [trustedOnly, setTrustedOnly] = useState(!defaultToAllShots);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  function inspect(point: ShotPatternPoint) {
    setSelectedId(point.id);
    setFlightMode("shots");
    setDrawerOpen(true);
  }
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setHydrated(true), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const timedPoints = useMemo(
    () => points.filter((p) => withinShotTime(p.shotAt, timeRange)),
    [points, timeRange],
  );
  const selected = useMemo(
    () => filterShotPatternPoints({ points: timedPoints, club, trustedOnly }),
    [club, timedPoints, trustedOnly],
  );
  const { pinned, setPinId } = useSwingPin(selected);
  const selectedShot = selected.find((point) => point.id === selectedId);
  if (selectedId && !selectedShot) {
    setSelectedId(null);
    setDrawerOpen(false);
  }
  const trustedSelection = useMemo(
    () => filterShotPatternPoints({ points: timedPoints, club, trustedOnly: true }),
    [club, timedPoints],
  );
  const hasFlight = selected.some(hasFlightPoint);
  const mode = requestedMode === "flight" && !hasFlight ? "dispersion" : requestedMode;
  const summary = useMemo(() => summarizeShotPattern(selected, corridor), [selected, corridor]);

  if (clubs.length === 0) {
    return (
      <AppEmptyState
        title="No reported landing data"
        description="Import a measured session with carry and lateral coordinates to unlock the shot pattern."
        primaryAction={
          <Button asChild size="sm">
            <Link href="/import">Import a session</Link>
          </Button>
        }
      />
    );
  }

  const clubOptions = clubs.map((item) => ({ value: item.type, label: item.label }));
  if (clubs.length > 1 && (!compact || defaultToAllClubs)) {
    const all = { value: "all", label: "All clubs" };
    if (chartFirst) clubOptions.unshift(all);
    else clubOptions.push(all);
  }

  const plotOptions = !compact && (
    <div className="flex flex-wrap items-center gap-2">
      <MobileSegmentedControl
        value={course ? "course" : "analysis"}
        onValueChange={(v) => setCourse(v === "course")}
        ariaLabel="Plot background"
        options={[
          { value: "course", label: "Course" },
          { value: "analysis", label: "Analysis" },
        ]}
      />
      <label className="text-sm">
        Target ±{" "}
        <input
          type="number"
          min="1"
          max={baseScale.maxSideYd}
          value={corridor}
          className="w-16 rounded border bg-background p-1"
          onChange={(e) => {
            const n = e.target.valueAsNumber;
            if (n > 0 && n <= baseScale.maxSideYd) setCorridor(n);
          }}
        />{" "}
        yd
      </label>
    </div>
  );
  const chart = (
    <div
      className={cn(
        "grid items-start gap-3",
        layout === "desktop" && mode === "both" && "lg:grid-cols-2",
      )}
    >
      {mode !== "flight" || compact ? (
        <div
          className={cn(
            "overflow-hidden rounded-xl bg-background",
            layout === "desktop" && "border bg-slate-50/70 p-2 shadow-inner xl:p-4",
          )}
        >
          {layout === "mobile" ? (
            <MobileShotPatternVisual
              points={selected}
              trustedPoints={trustedSelection}
              dispersionScale={dispersionScale}
              mode="dispersion"
              compact={compact}
              course={course}
              apexLimit={apexLimit}
              selectedId={selectedShot?.id}
              pinnedId={pinned?.id}
              onSelect={inspect}
            />
          ) : (
            <SharedShotPatternVisual
              course={course}
              apexScale={apexLimit}
              selectedShotId={selectedShot?.id}
              pinnedShotId={pinned?.id}
              onSelectShot={(id) => {
                const shot = selected.find((s) => s.id === id);
                if (shot) inspect(shot);
              }}
              shots={selected}
              mode="dispersion"
              dispersionScale={dispersionScale}
              dispersionLayout="portrait"
            />
          )}
        </div>
      ) : null}
      {!compact && mode !== "dispersion" && hasFlight ? (
        <div
          className={cn(
            "overflow-hidden rounded-xl bg-background",
            layout === "desktop" && "border bg-slate-50/70 p-2 shadow-inner xl:p-4",
          )}
        >
          {layout === "mobile" ? (
            <MobileShotPatternVisual
              points={selected}
              trustedPoints={trustedSelection}
              dispersionScale={dispersionScale}
              mode="flight"
              flightMode={flightMode}
              course={course}
              apexLimit={apexLimit}
              selectedId={selectedShot?.id}
              pinnedId={pinned?.id}
              onSelect={inspect}
            />
          ) : (
            <SharedShotPatternVisual
              course={course}
              apexScale={apexLimit}
              selectedShotId={selectedShot?.id}
              pinnedShotId={pinned?.id}
              onSelectShot={(id) => {
                const shot = selected.find((s) => s.id === id);
                if (shot) inspect(shot);
              }}
              shots={selected}
              dispersionScale={dispersionScale}
              mode="trajectory"
              trajectoryView={flightMode === "average" ? "averages" : "shots"}
            />
          )}
        </div>
      ) : null}
    </div>
  );

  const filters = (
    <>
      {!chartFirst && !compact && !hasFlight ? (
        <p className="rounded-xl bg-secondary/60 px-3 py-2 text-xs text-muted-foreground">
          No measured apex data for these shots. Select another club or time range to see flights.
        </p>
      ) : null}

      {!compact && mode !== "dispersion" && hasFlight ? (
        <MobileSegmentedControl
          value={flightMode}
          onValueChange={(value) => setFlightMode(value as FlightMode)}
          ariaLabel="Flight detail"
          options={[
            { value: "shots", label: "Individual shots" },
            { value: "average", label: "Club average" },
          ]}
        />
      ) : null}

      {!compact && points.some((p) => p.shotAt) && (
        <ShotTimeFilter range={timeRange} onChange={setTimeRange} />
      )}
      {!compact ? (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <p className="text-xs text-muted-foreground">
            {points.length} source rows · {trustedSelection.length} trusted for selected clubs ·{" "}
            {selected.filter(hasLandingPoint).length} landings ·{" "}
            {selected.filter(hasFlightPoint).length} complete flights
          </p>
          <MobileSegmentedControl
            value={trustedOnly ? "trusted" : "all"}
            onValueChange={(value) => setTrustedOnly(value === "trusted")}
            ariaLabel="Evidence trust"
            options={[
              { value: "trusted", label: "Trusted" },
              { value: "all", label: "All shots" },
            ]}
          />
        </div>
      ) : null}
    </>
  );
  const mobileCourse = course && layout === "mobile";
  const grid = chartFirst && clubOptions.length > 4;
  return (
    <section
      className={cn(
        "grid min-w-0 overflow-hidden",
        layout === "desktop" ? "gap-4" : "gap-3",
        mobileCourse && styles.course,
        chartFirst && styles.preview,
      )}
      data-mobile-shot-pattern
      data-chart-layout={layout}
      data-mobile-shot-pattern-hydrated={hydrated ? "true" : "false"}
    >
      {chartFirst ? null : plotOptions}
      {!compact ? (
        <MobileSegmentedControl
          value={mode}
          onValueChange={(value) => setMode(value as ChartMode)}
          ariaLabel="Shot pattern view"
          options={[
            { value: "both", label: "Both charts" },
            { value: "dispersion", label: "Dispersion" },
            { value: "flight", label: "Flight", disabled: !hasFlight },
          ]}
        />
      ) : null}
      <MobileFilterChipGroup
        value={club}
        onValueChange={setClub}
        ariaLabel="Chart club"
        scrollable={!chartFirst}
        className={grid ? styles.clubGrid : chartFirst ? "gap-1.5 [&>button]:px-2" : undefined}
        options={
          grid
            ? clubOptions.map(({ value, label }) => ({
                value,
                label: (
                  <>
                    <span className="sr-only">{label}</span>
                    <span aria-hidden title={label}>
                      {value !== "all" && (
                        <i
                          className={styles.swatch}
                          style={{ backgroundColor: mobileClubColor(value) }}
                        />
                      )}
                      {shortClub(value, label)}
                    </span>
                  </>
                ),
              }))
            : clubOptions
        }
      />

      {pinned && <PinnedSwing shot={pinned} onClear={() => setPinId(null)} />}
      {chartFirst && chart}
      {chartFirst && !hasFlight && (
        <p role="status" className="text-sm text-muted-foreground">
          No measured apex for this selection. Showing landings.
        </p>
      )}
      {chartFirst ? (
        <details className={styles.settings}>
          <summary>
            <strong>
              <SlidersHorizontal size={16} aria-hidden />
              Chart settings
            </strong>
            <small>
              {trustedOnly ? "Trusted" : "All shots"}
              {timeRange.from || timeRange.to ? " · filtered" : ""}
              <ChevronDown size={16} aria-hidden />
            </small>
          </summary>
          <div>
            {plotOptions}
            {filters}
          </div>
        </details>
      ) : (
        filters
      )}
      {!chartFirst && chart}
      {selected.some((s) => s.alignmentFlagged) && (
        <p className="text-xs">
          Alignment under review ·{" "}
          {selected
            .filter((s) => s.alignmentFlagged)
            .map((s) => s.clubLabel + " #" + (s.shotNumber ?? s.id))
            .join(", ")}
          . Lateral comparisons omit these shots.
        </p>
      )}
      <PatternSummary summary={summary} />

      {!compact ? <AccessibleShotTable points={selected} onSelect={inspect} /> : null}

      <ShotDetailDrawer
        comparing={Boolean(pinned && pinned.id !== selectedShot?.id)}
        shot={drawerOpen ? (selectedShot ?? null) : null}
        comparison={
          selectedShot && (
            <SwingNavigator
              shots={selected}
              current={selectedShot}
              pinned={pinned}
              setPinId={setPinId}
              onSelect={inspect}
            />
          )
        }
        detail={details.find((detail) => detail.id === selectedShot?.id)}
        correctionClubs={correctionClubs}
        onOpenChange={setDrawerOpen}
      />
    </section>
  );
}

function MobileShotPatternVisual({
  points,
  trustedPoints,
  dispersionScale,
  mode,
  compact = false,
  flightMode = "shots",
  onSelect,
  course,
  selectedId,
  pinnedId,
  apexLimit,
}: {
  course: boolean;
  selectedId?: string;
  pinnedId?: string;
  apexLimit: number;
  points: ShotPatternPoint[];
  trustedPoints: ShotPatternPoint[];
  dispersionScale: DispersionScale;
  mode: "dispersion" | "flight";
  compact?: boolean;
  flightMode?: FlightMode;
  onSelect: (point: ShotPatternPoint) => void;
}) {
  return mode === "dispersion" ? (
    <MobileDispersionVisual
      points={points}
      trustedPoints={trustedPoints}
      dispersionScale={dispersionScale}
      compact={compact}
      onSelect={onSelect}
      course={course}
      selectedId={selectedId}
      pinnedId={pinnedId}
    />
  ) : (
    <MobileFlightVisual
      course={course}
      selectedId={selectedId}
      pinnedId={pinnedId}
      maxCarry={dispersionScale.maxCarryYd}
      maxApex={apexLimit}
      points={points}
      flightMode={flightMode}
      onSelect={onSelect}
    />
  );
}

function MobileDispersionVisual({
  points,
  trustedPoints,
  dispersionScale,
  compact,
  onSelect,
  course,
  selectedId,
  pinnedId,
}: {
  course: boolean;
  selectedId?: string;
  pinnedId?: string;
  points: ShotPatternPoint[];
  trustedPoints: ShotPatternPoint[];
  dispersionScale: DispersionScale;
  compact: boolean;
  onSelect: (point: ShotPatternPoint) => void;
}) {
  const plotClipId = useId();
  const landing = points.filter(hasLandingPoint);
  const trustedSummary = summarizeShotPattern(trustedPoints, dispersionScale.targetSideYd);
  const width = 360;
  // Today gets a purpose-built complete preview rather than a cropped full chart.
  const height = compact ? 220 : 420;
  const frame = compact
    ? { top: 32, right: 16, bottom: 34, left: 38 }
    : { top: 36, right: 18, bottom: 48, left: 42 };
  const plotWidth = width - frame.left - frame.right;
  const plotHeight = height - frame.top - frame.bottom;
  const { maxCarryYd: maxCarry, maxSideYd: maxSide } = dispersionScale;
  const x = (value: number) => frame.left + ((value + maxSide) / (maxSide * 2)) * plotWidth;
  const y = (value: number) => frame.top + plotHeight - (value / maxCarry) * plotHeight;
  const carryTicks = compact
    ? [0, maxCarry / 2, maxCarry]
    : [0, maxCarry / 4, maxCarry / 2, (maxCarry * 3) / 4, maxCarry];
  const corridor = Math.min(maxSide, trustedSummary.corridorYd || 10);
  const hasTrustedZone =
    trustedSummary.sampleSize >= 4 &&
    trustedSummary.sideLowYd !== null &&
    trustedSummary.sideHighYd !== null &&
    trustedSummary.carryLowYd !== null &&
    trustedSummary.carryHighYd !== null;

  return (
    <div
      className="overflow-hidden rounded-2xl border bg-[var(--mobile-chart-surface)] shadow-inner"
      data-mobile-dispersion-layout
      data-dispersion-max-side={maxSide}
      data-dispersion-max-carry={maxCarry}
      data-dispersion-target-side={corridor}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full"
        role="group"
        aria-label="Mobile dispersion chart. Tap any shot to inspect its measurements."
      >
        <defs>
          <clipPath id={plotClipId} clipPathUnits="userSpaceOnUse">
            <rect x={frame.left} y={frame.top} width={plotWidth} height={plotHeight} />
          </clipPath>
        </defs>
        <rect width={width} height={height} fill="var(--mobile-chart-surface)" />
        {course && (
          <ShotBackdrop
            view="fairway"
            x={frame.left}
            y={frame.top}
            width={plotWidth}
            height={plotHeight}
          />
        )}
        <rect
          x={x(-corridor)}
          y={frame.top}
          width={x(corridor) - x(-corridor)}
          height={plotHeight}
          fill="var(--mobile-chart-corridor)"
          fillOpacity={0.16}
        />
        {[-corridor, corridor].map((edge) => (
          <line
            key={edge}
            x1={x(edge)}
            x2={x(edge)}
            y1={frame.top}
            y2={height - frame.bottom}
            stroke="var(--mobile-chart-target)"
            opacity=".55"
            strokeDasharray="4 5"
          />
        ))}
        {hasTrustedZone ? (
          <rect
            clipPath={`url(#${plotClipId})`}
            x={x(trustedSummary.sideLowYd!)}
            y={y(trustedSummary.carryHighYd!)}
            width={Math.max(4, x(trustedSummary.sideHighYd!) - x(trustedSummary.sideLowYd!))}
            height={Math.max(4, y(trustedSummary.carryLowYd!) - y(trustedSummary.carryHighYd!))}
            rx={12}
            fill="var(--mobile-chart-zone)"
            fillOpacity={0.1}
            stroke="var(--mobile-chart-zone)"
            strokeDasharray="6 5"
            strokeWidth={1.5}
          />
        ) : null}
        {!compact && (
          <LandingContours
            clipId={plotClipId}
            cloud={landing.map((p) => [x(p.sideCarryYd), y(p.carryYd)])}
            clubCount={new Set(landing.map((p) => p.clubType)).size}
          />
        )}
        {carryTicks.map((tick) => (
          <g key={tick}>
            <line
              x1={frame.left}
              x2={width - frame.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="var(--mobile-chart-grid)"
              strokeDasharray={tick === 0 ? undefined : "3 5"}
            />
            <text
              x={frame.left - 8}
              y={y(tick) + 4}
              textAnchor="end"
              fill="var(--mobile-chart-axis)"
              className="text-[11px]"
            >
              {Math.round(tick)}
            </text>
          </g>
        ))}
        <line
          x1={x(0)}
          x2={x(0)}
          y1={frame.top}
          y2={height - frame.bottom}
          stroke="var(--mobile-chart-target)"
          strokeWidth={1.75}
        />
        <text
          x={x(0)}
          y={15}
          textAnchor="middle"
          fill="var(--mobile-chart-target)"
          className="text-[10px] font-semibold uppercase tracking-[0.08em]"
        >
          target line
        </text>
        <text
          x={frame.left}
          y={15}
          fill="var(--mobile-chart-axis)"
          className="text-[10px] font-medium"
        >
          carry yd
        </text>
        <text
          x={frame.left}
          y={height - 12}
          fill="var(--mobile-chart-axis)"
          className="text-[11px]"
        >
          {maxSide} L
        </text>
        <text
          x={width - frame.right}
          y={height - 12}
          textAnchor="end"
          fill="var(--mobile-chart-axis)"
          className="text-[11px]"
        >
          {maxSide} R
        </text>
        {landing.map((point) => (
          <circle
            key={point.id}
            cx={x(point.sideCarryYd ?? 0)}
            cy={y(point.carryYd ?? 0)}
            r={point.id === selectedId ? 9 : 6.5}
            aria-pressed={point.id === selectedId}
            fill={mobileClubColor(point.clubType)}
            fillOpacity={point.trusted ? 0.88 : 0.38}
            stroke="var(--mobile-chart-marker-stroke)"
            strokeWidth={2}
            role="button"
            tabIndex={0}
            aria-label={`${point.clubLabel} shot ${point.shotNumber ?? "detail"}`}
            className="cursor-pointer outline-none focus-visible:stroke-[var(--focus-ring)] focus-visible:stroke-[4px]"
            onClick={() => onSelect(point)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(point);
              }
            }}
          >
            <title>{`${point.clubLabel}: ${formatMeasure(point.carryYd, "yd")} carry, ${formatSigned(point.sideCarryYd)}`}</title>
          </circle>
        ))}
        {trustedSummary.medianSideYd !== null && trustedSummary.medianCarryYd !== null ? (
          <g aria-label="Median landing" pointerEvents="none">
            <circle
              cx={x(trustedSummary.medianSideYd)}
              cy={y(trustedSummary.medianCarryYd)}
              r={10}
              fill="var(--mobile-chart-median)"
              stroke="var(--mobile-chart-marker-stroke)"
              strokeWidth={2}
            />
            <text
              x={x(trustedSummary.medianSideYd)}
              y={y(trustedSummary.medianCarryYd) + 3.5}
              textAnchor="middle"
              fill="var(--mobile-chart-surface)"
              className="text-[9px] font-bold"
            >
              M
            </text>
          </g>
        ) : null}
        {landing
          .filter((point) => point.id === pinnedId)
          .map((point) => (
            <rect
              key={point.id}
              data-pinned-landing={point.id}
              x={x(point.sideCarryYd) - 10}
              y={y(point.carryYd) - 10}
              width={20}
              height={20}
              rx={3}
              fill="none"
              stroke="var(--mobile-chart-axis)"
              strokeWidth={3}
              pointerEvents="none"
            />
          ))}
      </svg>
      <div className="grid grid-cols-3 border-t bg-card text-[10px] font-medium text-muted-foreground">
        <ChartKey
          tone="bg-[var(--mobile-chart-corridor)] ring-[var(--mobile-chart-corridor-border)]"
          label="Target corridor"
        />
        <ChartKey
          tone="border border-dashed border-[var(--mobile-chart-zone)] bg-[var(--status-success-surface)]"
          label="Trusted zone"
        />
        <ChartKey
          tone="bg-[var(--mobile-chart-median)] text-[var(--mobile-chart-surface)]"
          label="M median"
        />
      </div>
    </div>
  );
}

function MobileFlightVisual({
  points,
  flightMode,
  onSelect,
  course,
  selectedId,
  pinnedId,
  maxCarry,
  maxApex,
}: {
  course: boolean;
  selectedId?: string;
  pinnedId?: string;
  maxCarry: number;
  maxApex: number;
  points: ShotPatternPoint[];
  flightMode: FlightMode;
  onSelect: (point: ShotPatternPoint) => void;
}) {
  const flight = useMemo(() => points.filter(hasFlightPoint), [points]);
  const visible = useMemo(
    () => (flightMode === "average" ? averageFlightPoints(flight) : flight),
    [flightMode, flight],
  );
  const width = 360;
  const height = 300;
  const frame = { top: 24, right: 16, bottom: 42, left: 42 };
  const plotWidth = width - frame.left - frame.right;
  const plotHeight = height - frame.top - frame.bottom;
  const x = (value: number) => frame.left + (value / maxCarry) * plotWidth;
  const y = (value: number) => frame.top + plotHeight - (value / maxApex) * plotHeight;

  return (
    <div
      className="overflow-hidden rounded-2xl border bg-[var(--mobile-chart-surface)] shadow-inner"
      data-mobile-flight-layout
      data-trajectory-max-carry={maxCarry}
    >
      <p className="p-2 text-xs">
        Illustrative arcs from reported carry and apex · {flight.length} flights
      </p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full"
        role="group"
        aria-label="Illustrative flight arcs from carry and apex"
      >
        <rect width={width} height={height} fill="var(--mobile-chart-surface)" />
        {course && (
          <ShotBackdrop
            view="range"
            x={frame.left}
            y={frame.top}
            width={plotWidth}
            height={plotHeight}
          />
        )}
        {[0, maxApex / 2, maxApex].map((tick) => (
          <g key={tick}>
            <line
              x1={frame.left}
              x2={width - frame.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="var(--mobile-chart-grid)"
              strokeDasharray={tick === 0 ? undefined : "3 5"}
            />
            <text
              x={frame.left - 7}
              y={y(tick) + 4}
              textAnchor="end"
              fill="var(--mobile-chart-axis)"
              className="text-[10px]"
            >
              {Math.round(tick)}
            </text>
          </g>
        ))}
        <text
          x={frame.left}
          y={14}
          fill="var(--mobile-chart-axis)"
          className="text-[10px] font-medium"
        >
          apex ft
        </text>
        <text
          x={width / 2}
          y={height - 10}
          textAnchor="middle"
          fill="var(--mobile-chart-axis)"
          className="text-[10px] font-medium"
        >
          carry yd
        </text>
        {visible.map((point) => {
          const carry = point.carryYd ?? 0;
          const apex = point.apexFt ?? 0;
          return (
            <g
              key={point.id}
              role={flightMode === "shots" ? "button" : "img"}
              tabIndex={flightMode === "shots" ? 0 : undefined}
              aria-pressed={flightMode === "shots" ? point.id === selectedId : undefined}
              aria-label={point.clubLabel + " flight " + (point.shotNumber ?? "average")}
              onClick={() => flightMode === "shots" && onSelect(point)}
              onKeyDown={(e) => {
                if (flightMode === "shots" && ["Enter", " "].includes(e.key)) {
                  e.preventDefault();
                  onSelect(point);
                }
              }}
            >
              <path
                d={`M ${x(0)} ${y(0)} Q ${x(carry / 2)} ${y(2 * apex)} ${x(carry)} ${y(0)}`}
                fill="none"
                stroke={mobileClubColor(point.clubType)}
                strokeDasharray={point.id === pinnedId ? "6 4" : undefined}
                strokeWidth={
                  flightMode === "average" || point.id === selectedId || point.id === pinnedId
                    ? 4
                    : 2
                }
                strokeOpacity={
                  flightMode === "average" || point.id === selectedId || point.id === pinnedId
                    ? 0.95
                    : 0.55
                }
                strokeLinecap="round"
              />
              <circle
                cx={x(carry)}
                cy={y(0)}
                r={flightMode === "average" ? 6 : 5}
                fill={mobileClubColor(point.clubType)}
                stroke="var(--mobile-chart-marker-stroke)"
                strokeWidth={2}
              />
            </g>
          );
        })}
        <text
          x={frame.left}
          y={height - 25}
          fill="var(--mobile-chart-axis)"
          className="text-[10px]"
        >
          0
        </text>
        <text
          x={width - frame.right}
          y={height - 25}
          textAnchor="end"
          fill="var(--mobile-chart-axis)"
          className="text-[10px]"
        >
          {maxCarry}
        </text>
      </svg>
    </div>
  );
}

function ChartKey({ tone, label }: { tone: string; label: string }) {
  return (
    <span className="flex min-w-0 items-center justify-center gap-1.5 px-1.5 py-2">
      <span className={cn("size-2.5 shrink-0 rounded-full ring-1", tone)} aria-hidden />
      <span className="truncate">{label}</span>
    </span>
  );
}

function hasLandingPoint(
  point: ShotPatternPoint,
): point is ShotPatternPoint & { carryYd: number; sideCarryYd: number } {
  return (
    !point.alignmentFlagged &&
    point.carryYd !== null &&
    point.carryYd >= 0 &&
    point.sideCarryYd !== null
  );
}

function hasFlightPoint(
  point: ShotPatternPoint,
): point is ShotPatternPoint & { carryYd: number; apexFt: number } {
  return point.carryYd !== null && point.carryYd > 0 && point.apexFt !== null && point.apexFt >= 0;
}

function averageFlightPoints(points: ShotPatternPoint[]) {
  const grouped = new Map<string, ShotPatternPoint[]>();
  for (const point of points) {
    const club = grouped.get(point.clubType);
    if (club) club.push(point);
    else grouped.set(point.clubType, [point]);
  }
  return [...grouped.values()].map((clubPoints) => {
    const first = clubPoints[0]!;
    return {
      ...first,
      id: `average-${first.clubType}`,
      shotNumber: null,
      carryYd: mean(clubPoints.map((point) => point.carryYd)),
      apexFt: mean(clubPoints.map((point) => point.apexFt)),
    };
  });
}

function mean(values: Array<number | null>) {
  const measured = values.filter((value): value is number => value !== null);
  return measured.length
    ? measured.reduce((total, value) => total + value, 0) / measured.length
    : null;
}

function niceCeiling(value: number, step: number) {
  return Math.max(step, Math.ceil(value / step) * step);
}

function ShotBackdrop({
  view,
  x,
  y,
  width,
  height,
}: {
  view: "range" | "fairway";
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  return (
    <g pointerEvents="none" aria-hidden="true">
      <image
        href={
          view === "fairway"
            ? "/assets/companion/landing-zone.avif"
            : "/assets/companion/blue-hour.avif"
        }
        x={x}
        y={y}
        width={width}
        height={height}
        preserveAspectRatio="xMidYMid slice"
        opacity={view === "fairway" ? 0.74 : 0.85}
      />
    </g>
  );
}

function shortClub(value: string, label: string) {
  if (value === "all") return "All";
  const type = normalizeClubType(value);
  if (type === "driver") return "Dr";
  return type === "unknown" || type === "other" || type.length > 3 ? label : type.toUpperCase();
}

function mobileClubColor(clubType: string) {
  const series: Record<string, number> = {
    driver: 2,
    "3w": 3,
    "5w": 4,
    "4h": 2,
    "5h": 1,
    "4i": 1,
    "5i": 5,
    "6i": 4,
    "7i": 3,
    "8i": 5,
    "9i": 3,
    pw: 6,
    gw: 7,
    aw: 2,
    sw: 1,
    lw: 5,
  };
  const index = series[normalizeClubType(clubType)] ?? 1;
  return `var(--mobile-chart-series-${index},var(--mobile-chart-series-${index === 6 ? 3 : 2}))`;
}

function AccessibleShotTable({
  points,
  onSelect,
}: {
  points: ShotPatternPoint[];
  onSelect: (point: ShotPatternPoint) => void;
}) {
  return (
    <Collapsible className="rounded-xl border bg-card px-3 py-2">
      <CollapsibleTrigger className="focus-aaa min-h-11 w-full cursor-pointer py-3 text-left text-sm font-semibold outline-none">
        Accessible shot data ({points.length})
      </CollapsibleTrigger>
      <CollapsibleContent>
        <a
          className="inline-block py-2 underline"
          download="shot-patterns.csv"
          href={
            "data:text/csv;charset=utf-8," +
            encodeURIComponent(
              [
                [
                  "Shot ID",
                  "Club",
                  "Shot number",
                  "Carry (yd)",
                  "Side carry (yd)",
                  "Apex (ft)",
                  "Alignment flagged",
                ],
                ...points.map((p) => [
                  p.id,
                  p.clubLabel,
                  p.shotNumber,
                  p.carryYd,
                  p.sideCarryYd,
                  p.apexFt,
                  Boolean(p.alignmentFlagged),
                ]),
              ]
                .map((row) => row.map((v) => csvCell(String(v ?? ""))).join(","))
                .join("\n"),
            )
          }
        >
          Export CSV
        </a>
        <div className="max-h-72 overflow-auto pb-2">
          <Table className="min-w-[34rem] text-xs">
            <caption className="sr-only">Measured shot data used by this chart</caption>
            <TableHeader>
              <TableRow>
                <TableHead>Shot</TableHead>
                <TableHead>Club</TableHead>
                <TableHead>Carry yd</TableHead>
                <TableHead>Lateral yd</TableHead>
                <TableHead>Apex ft</TableHead>
                <TableHead>Trust</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {points.map((point, index) => (
                <TableRow key={point.id}>
                  <TableCell>{point.shotNumber ?? index + 1}</TableCell>
                  <TableCell>{point.clubLabel}</TableCell>
                  <TableCell>{formatMeasure(point.carryYd, "yd")}</TableCell>
                  <TableCell>{formatSigned(point.sideCarryYd)}</TableCell>
                  <TableCell>{formatMeasure(point.apexFt, "ft")}</TableCell>
                  <TableCell>{point.trusted ? "Trusted" : "Unusual"}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-11"
                      onClick={() => onSelect(point)}
                    >
                      Inspect
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function ShotDetailDrawer({
  comparing,
  shot,
  comparison,
  onOpenChange,
  detail,
  correctionClubs,
}: {
  shot: ShotPatternPoint | null;
  comparison: React.ReactNode;
  comparing: boolean;
  detail?: ShotMasterDetailRow;
  correctionClubs: Array<{ value: string; label: string }>;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Drawer open={Boolean(shot)} onOpenChange={onOpenChange} repositionInputs={false}>
      <DrawerContent
        className="overflow-y-auto pb-[env(safe-area-inset-bottom)] data-[vaul-drawer-direction=bottom]:max-h-[90dvh] sm:mx-auto sm:max-w-2xl [&>*]:shrink-0"
        data-shot-detail-drawer
      >
        <DrawerHeader className="sticky top-0 z-10 bg-card px-4 py-2 text-left">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1 text-left">
              <DrawerTitle>
                {shot ? `${shot.clubLabel} · shot ${shot.shotNumber ?? "detail"}` : "Shot detail"}
              </DrawerTitle>
              <DrawerDescription className="sr-only">
                Measured values used by this session chart.
              </DrawerDescription>
            </div>
            {shot ? (
              <Badge variant={shot.trusted ? "secondary" : "outline"}>
                {shot.trusted ? "Trusted" : "Unusual"}
              </Badge>
            ) : null}
            <DrawerClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 shrink-0"
                aria-label="Close shot details"
              >
                <X aria-hidden />
              </Button>
            </DrawerClose>
          </div>
        </DrawerHeader>
        {comparison && <div className="px-4 pb-3">{comparison}</div>}
        {shot && detail ? (
          <div className="px-4 pb-4">
            <TodaySelectedShotRail
              key={shot.id}
              embedded
              comparing={comparing}
              shot={{
                ...shot,
                launchDirectionDeg: shot.launchDirectionDeg ?? null,
                totalYd: shot.totalYd ?? null,
                ballSpeedMph: shot.ballSpeedMph ?? null,
                detail,
              }}
              onClose={() => onOpenChange(false)}
              correctionClubs={correctionClubs}
            />
          </div>
        ) : shot ? (
          <div className="grid grid-cols-2 gap-2 px-4 pb-4">
            <ShotMetric label="Carry" value={formatMeasure(shot.carryYd, "yd")} />
            <ShotMetric label="Total" value={formatMeasure(shot.totalYd ?? null, "yd")} />
            <ShotMetric
              label="Lateral"
              value={shot.alignmentFlagged ? "Under review" : formatSigned(shot.sideCarryYd)}
            />
            <ShotMetric label="Apex" value={formatMeasure(shot.apexFt, "ft")} />
            <ShotMetric label="Launch" value={formatMeasure(shot.launchAngleDeg, "°")} />
            <ShotMetric
              label="Ball speed"
              value={formatMeasure(shot.ballSpeedMph ?? null, "mph")}
            />
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}

function ShotMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border bg-card p-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 break-words font-semibold text-foreground">{value}</p>
    </div>
  );
}

function PatternSummary({ summary }: { summary: ReturnType<typeof summarizeShotPattern> }) {
  if (summary.sampleSize === 0 || summary.medianSideYd === null) {
    return (
      <p className="text-sm leading-5 text-muted-foreground" aria-live="polite">
        No measured carry and lateral coordinates are available for this selection.
      </p>
    );
  }
  const direction =
    Math.abs(summary.medianSideYd) < 1
      ? "on the centre line"
      : `${Math.abs(Math.round(summary.medianSideYd))} yd ${summary.medianSideYd < 0 ? "left" : "right"}`;
  const miss = typicalMissReadout(summary);

  return (
    <div className="grid gap-0.5" aria-live="polite" data-shot-pattern-summary>
      <p className="text-base font-bold leading-5">
        {summary.insideCorridor} / {summary.sampleSize} within ±{summary.corridorYd} yd (
        {Math.round((100 * summary.insideCorridor) / summary.sampleSize)}%)
      </p>
      <p className="text-sm leading-5 text-muted-foreground">
        Median {direction}. Signed mean {formatSigned(summary.signedMiss)} · Mean absolute miss{" "}
        {formatMeasure(summary.absoluteMiss, "yd")}.
      </p>
      {miss ? <p className="text-sm leading-5 text-muted-foreground">{miss}</p> : null}
    </div>
  );
}

function typicalMissReadout(summary: ReturnType<typeof summarizeShotPattern>) {
  const typical = summary.typicalMiss?.toLowerCase();
  if (!typical) {
    return summary.widerSide ? `Wider side is ${summary.widerSide.toLowerCase()}.` : "";
  }
  const extent =
    summary.typicalMiss === "Left"
      ? summary.sideLowYd === null
        ? null
        : Math.abs(summary.sideLowYd)
      : summary.typicalMiss === "Right"
        ? summary.sideHighYd === null
          ? null
          : Math.abs(summary.sideHighYd)
        : null;
  return extent === null
    ? `Typical pattern is ${typical}.`
    : `Typical miss reaches ${Math.round(extent)} yd ${typical}.`;
}

function formatMeasure(value: number | null, unit: string) {
  return value === null ? "Unavailable" : `${Math.round(value)} ${unit}`;
}

function formatSigned(value: number | null) {
  if (value === null) return "Unavailable";
  if (Math.abs(value) < 0.5) return "Centre";
  return `${Math.abs(Math.round(value))} yd ${value < 0 ? "left" : "right"}`;
}
