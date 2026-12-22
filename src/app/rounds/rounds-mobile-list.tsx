"use client";

import { CourseScenePhoto } from "@/app/course-twins/course-scene-photo";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRoundUrlFilter } from "./round-url-filter";
import { ChevronRight, Search } from "lucide-react";

import type { RoundsWorkspaceRound } from "@/app/rounds/rounds-workspace";
import { IOSDisclosureGroup, IOSGroupedList, IOSSectionHeader } from "@/components/app/ios-mobile";
import { MobileSegmentedControl } from "@/components/app/mobile-controls";
import { comparableScoringRounds, roundHistoryScore } from "@/lib/round-history-evidence";
import { MobileFilterSheet } from "@/components/mobile-filter-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type RoundFilter = "all" | "real" | "simulator" | "scorecard-only" | "shot-linked";

const filters: Array<{ label: string; value: RoundFilter }> = [
  { label: "All rounds", value: "all" },
  { label: "Real", value: "real" },
  { label: "Simulator", value: "simulator" },
  { label: "Scorecard only", value: "scorecard-only" },
  { label: "Shot-linked", value: "shot-linked" },
];

export function RoundsMobileList({ rounds }: { rounds: RoundsWorkspaceRound[] }) {
  const [activeFilter, setActiveFilter] = useRoundUrlFilter<RoundFilter>("roundType", "all");
  const [searchTerm, setSearchTerm] = useRoundUrlFilter("q", "" as string);
  const filteredRounds = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return rounds.filter((round) => {
      const searchableText = [round.courseName, round.fileName, round.typeLabel, round.dateLabel]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return filterRound(round, activeFilter) && (!query || searchableText.includes(query));
    });
  }, [activeFilter, rounds, searchTerm]);
  const recentRounds = filteredRounds.slice(0, 10);
  const olderRounds = filteredRounds.slice(10);
  const activeLabel =
    filters.find((filter) => filter.value === activeFilter)?.label ?? "All rounds";

  function roundRows(items: RoundsWorkspaceRound[]) {
    return items.map((round) => {
      const score = roundHistoryScore(round.scorecardHoles, round.roundStatus);
      return (
        <Link
          key={round.id}
          href={`/rounds/${round.id}`}
          className="mobile-round-history-row focus-aaa"
        >
          <div className="min-w-0">
            <h3 className="mobile-type-headline break-words">{roundTitle(round)}</h3>
            <p className="mobile-type-footnote mt-1 text-muted-foreground">
              {round.dateLabel} · {round.type === "real_round" ? "Course" : "Simulator"}
            </p>
            <p className="mobile-type-footnote text-muted-foreground">
              {round.teeName ?? "Tee not set"} ·{" "}
              {score.complete
                ? `${round.scorecardHoles.length} holes`
                : `${score.scoredHoles} of ${round.scorecardHoles.length} scored`}
            </p>
          </div>
          <div className="text-right tabular-nums">
            <p className="mobile-type-title1">{score.totalScore ?? "—"}</p>
            <p className="mobile-type-callout text-muted-foreground">{round.toParLabel}</p>
          </div>
          <div className="col-span-2 min-w-0">
            <p className="mobile-type-callout">{round.mainVerdict}</p>
            <p
              className={`mobile-type-footnote mt-1 ${round.handicapImpactTone === "positive" ? "text-primary" : "text-muted-foreground"}`}
            >
              {round.handicapImpactLabel}
            </p>
          </div>
          <ChevronRight
            className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
        </Link>
      );
    });
  }

  return (
    <section className="grid gap-3" aria-labelledby="mobile-round-history">
      <MobileSegmentedControl
        ariaLabel="Round type"
        value={activeFilter === "real" || activeFilter === "simulator" ? activeFilter : "all"}
        options={[
          { label: "All", value: "all" },
          { label: "Real", value: "real" },
          { label: "Simulator", value: "simulator" },
        ]}
        onValueChange={(value) => setActiveFilter(value as RoundFilter)}
      />

      <MobileRoundScoringTrend rounds={filteredRounds} />

      <MobileFilterSheet
        label="Search and data filters"
        activeCount={(searchTerm.trim() ? 1 : 0) + (activeFilter.includes("-") ? 1 : 0)}
      >
        <div className="grid gap-4 pb-3">
          <label className="grid gap-1.5 text-sm font-medium">
            Search course or date
            <span className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search rounds"
                className="min-h-11 pl-9"
                enterKeyHint="search"
              />
            </span>
          </label>
          <div className="grid gap-2" role="group" aria-label="Round data filter">
            {filters
              .filter(
                (filter) => filter.value === "scorecard-only" || filter.value === "shot-linked",
              )
              .map((filter) => (
                <Button
                  key={filter.value}
                  type="button"
                  variant={activeFilter === filter.value ? "default" : "outline"}
                  className="min-h-11 justify-start rounded-xl"
                  aria-pressed={activeFilter === filter.value}
                  onClick={() =>
                    setActiveFilter((current) => (current === filter.value ? "all" : filter.value))
                  }
                >
                  {filter.label}
                </Button>
              ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 rounded-xl"
            onClick={() => {
              setActiveFilter("all");
              setSearchTerm("");
            }}
          >
            Clear filters
          </Button>
        </div>
      </MobileFilterSheet>

      <p role="status" className="sr-only">
        {filteredRounds.length} rounds shown
      </p>
      <IOSSectionHeader
        title={<span id="mobile-round-history">Recent rounds</span>}
        description={`${filteredRounds.length} ${activeFilter === "all" ? "" : `${activeLabel.toLowerCase()} `}${filteredRounds.length === 1 ? "round" : "rounds"}${searchTerm.trim() ? ` matching “${searchTerm.trim()}”` : ""}`}
      />
      <IOSGroupedList label="Recent round history">
        {recentRounds.length > 0 ? (
          roundRows(recentRounds)
        ) : (
          <div className="grid gap-3 p-4">
            <p className="mobile-type-headline">
              {rounds.length ? "No rounds match this view" : "No saved rounds yet"}
            </p>
            <p className="text-sm text-muted-foreground">
              {rounds.length
                ? "Your saved rounds are still available. Clear the search and filters to return to them."
                : "Start a round or import a saved scorecard to build your playing history."}
            </p>
            <div className="flex flex-wrap gap-2">
              {rounds.length ? (
                <Button
                  type="button"
                  className="min-h-11"
                  onClick={() => {
                    setActiveFilter("all");
                    setSearchTerm("");
                  }}
                >
                  Show all saved rounds
                </Button>
              ) : (
                <>
                  <Button asChild className="min-h-11">
                    <Link href="/rounds/new">Start a round</Link>
                  </Button>
                  <Button asChild variant="outline" className="min-h-11">
                    <Link href="/import">Import round evidence</Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </IOSGroupedList>

      {olderRounds.length > 0 ? (
        <IOSDisclosureGroup
          label="Older round history"
          items={[
            {
              value: "older-rounds",
              title: "Older rounds",
              summary: `${olderRounds.length}`,
              description: "Continue through the archive",
              contentClassName: "px-0 pb-0 pt-0",
              content: (
                <IOSGroupedList label="Older round rows" className="border-0">
                  {roundRows(olderRounds)}
                </IOSGroupedList>
              ),
            },
          ]}
        />
      ) : null}
    </section>
  );
}

function filterRound(round: RoundsWorkspaceRound, filter: RoundFilter) {
  if (filter === "all") return true;
  if (filter === "real") return round.type === "real_round";
  if (filter === "simulator") return round.type !== "real_round";
  if (filter === "scorecard-only") return round.shotCount === 0;
  return round.shotCount > 0;
}

function roundTitle(round: RoundsWorkspaceRound) {
  return round.courseName ?? round.fileName ?? "Untitled round";
}

function MobileRoundScoringTrend({ rounds }: { rounds: RoundsWorkspaceRound[] }) {
  const fillId = useId();
  const latest = rounds.find(
    (round) =>
      [9, 18].includes(round.scorecardHoles.length) &&
      roundHistoryScore(round.scorecardHoles, round.roundStatus).complete,
  );
  const comparable = latest
    ? comparableScoringRounds(
        rounds,
        latest.type === "real_round" ? "course" : "simulator",
        latest.scorecardHoles.length,
      )
    : [];
  // Keep every plotted score aligned with a full-width tap target, even on
  // narrow screens where the iOS layer gives links a 44px minimum width.
  const chart = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(6);
  const showPlot = comparable.length > 1;
  useEffect(() => {
    const element = chart.current;
    if (!showPlot || !element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const target = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const width = Math.max(44, target * 2.75);
      setCapacity(Math.min(8, Math.max(2, Math.floor(entry.contentRect.width / width))));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [showPlot]);
  const points = comparable.slice(-capacity);
  const values = points.map(
    (round) => roundHistoryScore(round.scorecardHoles, round.roundStatus).toPar!,
  );
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const y = (value: number) =>
    maximum === minimum ? 60 : 28 + ((maximum - value) / (maximum - minimum)) * 62;
  const path = points
    .map((_, index) => `${index === 0 ? "M" : "L"} ${index + 0.5} ${y(values[index])}`)
    .join(" ");
  const change = values.length >= 2 ? values[values.length - 1] - values[0] : null;
  const format = (value: number) => (value === 0 ? "E" : value > 0 ? `+${value}` : String(value));
  if (points.length === 1 && latest) {
    const score = roundHistoryScore(latest.scorecardHoles, latest.roundStatus);
    return (
      <section
        aria-label="Scoring trend"
        data-scoring-trend
        className="overflow-hidden rounded-[1.375rem] bg-[linear-gradient(125deg,#174739,#05211d)] text-white"
      >
        <CourseScenePhoto courseId={latest.courseId}>
          <Link href={`/rounds/${latest.id}`} className="focus-aaa grid gap-1.5 p-4 text-white">
            <p className="text-[13px] font-semibold text-lime-100">Your first scoring point</p>
            <h2 className="text-balance text-[1.5rem] font-bold leading-tight tracking-tight">
              {roundTitle(latest)}
            </h2>
            <div className="flex items-center gap-3 tabular-nums">
              <strong className="text-4xl font-bold leading-none tracking-tight">
                {score.totalScore}
              </strong>
              <span className="rounded-full bg-white/15 px-2 py-1 text-sm font-semibold">
                {format(values[0])} to par
              </span>
              <ChevronRight aria-hidden className="ml-auto size-5" />
            </div>
            <p className="text-sm text-white/90">
              {latest.scorecardHoles.length}-hole{" "}
              {latest.type === "real_round" ? "course" : "simulator"} · {latest.dateLabel}
            </p>
          </Link>
        </CourseScenePhoto>
      </section>
    );
  }
  return (
    <section
      className="mobile-section rounded-2xl border bg-card p-4"
      aria-label="Scoring trend"
      data-scoring-trend
    >
      <div>
        <p className="mobile-type-footnote text-muted-foreground">Scoring trend</p>
        <h2 className="mobile-type-title2 mt-1">
          {change === null
            ? "Your scoring story starts here"
            : change === 0
              ? "Holding steady"
              : `${Math.abs(change)} ${Math.abs(change) === 1 ? "shot" : "shots"} ${change < 0 ? "better" : "higher"}`}
        </h2>
        <p className="mobile-type-footnote mt-1 text-muted-foreground">
          {latest
            ? `${latest.scorecardHoles.length}-hole ${latest.type === "real_round" ? "course" : "simulator"} rounds · ${points.length ? `last ${points.length} scores to par` : "score to par"}`
            : "Complete a 9- or 18-hole scorecard to see your trend."}
        </p>
      </div>
      {points.length ? (
        <>
          <div ref={chart} className="-mx-4 overflow-x-auto" aria-label="Recent comparable scores">
            <div
              className="relative flex h-[120px]"
              style={{ minWidth: `${points.length * 2.75}rem` }}
            >
              <svg
                aria-hidden
                className="absolute inset-0 size-full text-primary"
                preserveAspectRatio="none"
                viewBox={`0 0 ${points.length} 120`}
              >
                <defs>
                  <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="currentColor" stopOpacity=".2" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <path fill={`url(#${fillId})`} d={`${path} L ${points.length - 0.5} 118 H .5 Z`} />
                <path
                  fill="none"
                  d={path}
                  stroke="currentColor"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {points.map((round, index) => (
                <Link
                  key={round.id}
                  href={`/rounds/${round.id}`}
                  className="focus-aaa relative flex flex-1 justify-center rounded-lg active:bg-primary/10"
                  aria-label={`${round.dateLabel}, ${roundTitle(round)}, ${format(values[index])} to par`}
                >
                  <span
                    style={{ top: y(values[index]) - 26 }}
                    className="absolute text-[13px] font-bold tabular-nums"
                  >
                    {format(values[index])}
                  </span>
                  <span
                    aria-hidden
                    style={{ top: y(values[index]) - 5 }}
                    className="absolute size-2.5 rounded-full border-2 border-current bg-card text-primary"
                  />
                  <span className="absolute bottom-0 text-xs text-muted-foreground">
                    {index + 1}
                  </span>
                </Link>
              ))}
            </div>
          </div>
          <p className="mobile-type-caption text-muted-foreground">
            {points.length > 1
              ? `${points[0].dateLabel} – ${points.at(-1)!.dateLabel}. Lower is better.`
              : latest?.dateLabel}
          </p>
        </>
      ) : null}
    </section>
  );
}
