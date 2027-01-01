"use client";

import Link from "next/link";
import { useClientReady } from "@/hooks/use-client-ready";
import { useRoundUrlFilter } from "./round-url-filter";
import { ScoringTrend } from "./scoring-trend";
import { useMemo } from "react";
import { ChevronRight, Search } from "lucide-react";

import type { RoundsWorkspaceRound } from "@/app/rounds/rounds-workspace";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const integerFormatter = new Intl.NumberFormat("en-GB");

export function RoundsScoringIndex({ rounds }: { rounds: RoundsWorkspaceRound[] }) {
  const ready = useClientReady();
  const [query, setQuery] = useRoundUrlFilter("q", "" as string);
  const [roundType, setRoundType] = useRoundUrlFilter("roundType", "all" as string);
  const scopedRounds = rounds.filter((round) =>
    roundType === "real"
      ? round.type === "real_round"
      : roundType === "simulator"
        ? round.type !== "real_round"
        : roundType === "scorecard-only"
          ? round.shotCount === 0
          : roundType === "shot-linked"
            ? round.shotCount > 0
            : true,
  );
  const visibleRounds = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return scopedRounds;

    return scopedRounds.filter((round) =>
      [round.courseName, round.fileName, round.teeName, round.dateLabel]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [query, scopedRounds]);

  return (
    <section className="grid min-w-0 gap-4" data-rounds-scoring-index>
      <ScoringTrend rounds={visibleRounds} />
      <section
        className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm"
        aria-labelledby="round-history-title"
      >
        <div className="flex flex-col gap-3 border-b px-4 py-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              Round history
            </p>
            <h2 id="round-history-title" className="mt-1 text-xl font-semibold tracking-tight">
              Latest first
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Score, handicap impact and the lesson from every round.
            </p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {" "}
            <label className="grid min-w-0 gap-1 text-sm">
              <span className="sr-only">Round type</span>
              <select
                className="min-h-11 rounded-lg border bg-background px-3"
                disabled={!ready}
                value={roundType}
                onChange={(event) => setRoundType(event.target.value)}
              >
                <option value="all">All rounds</option>
                <option value="real">Real</option>
                <option value="simulator">Simulator</option>
                <option value="scorecard-only">Scorecard only</option>
                <option value="shot-linked">Shot-linked</option>
              </select>
            </label>
            <label className="relative min-w-0 flex-1 sm:min-w-56">
              <span className="sr-only">Search rounds</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                disabled={!ready}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Course, tee or date"
                className="min-h-11 pl-9"
              />
            </label>
          </div>
        </div>

        <div
          role="region"
          aria-label="Round history scroll area"
          tabIndex={0}
          className="hidden min-w-0 overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:block"
        >
          <table
            className="w-full min-w-[920px] text-sm"
            data-main-table-target="true"
            aria-label="Round history table"
            tabIndex={-1}
          >
            <caption className="sr-only">
              Chronological rounds with date, course, tee, score, score to par, handicap impact and
              main verdict.
            </caption>
            <thead className="bg-muted/45 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Tee</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-4 py-3 text-right">To par</th>
                <th className="px-4 py-3">Handicap impact</th>
                <th className="px-4 py-3">Main verdict</th>
                <th className="w-12 px-4 py-3">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visibleRounds.map((round) => (
                <tr key={round.id} className="group transition-colors hover:bg-muted/35">
                  <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">
                    {round.dateLabel}
                  </td>
                  <td className="max-w-64 px-4 py-3.5 font-semibold">
                    <Link
                      href={`/rounds/${round.id}`}
                      className="focus-aaa block whitespace-normal break-words rounded-sm outline-none group-hover:text-primary"
                    >
                      {roundTitle(round)}
                    </Link>
                    <span className="text-xs text-muted-foreground">
                      {round.typeLabel} · {round.dataLabel}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-muted-foreground">{round.teeName ?? "--"}</td>
                  <td className="px-4 py-3.5 text-right text-base font-semibold tabular-nums">
                    {formatInteger(round.totalScore)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold tabular-nums">
                    {round.toParLabel}
                  </td>
                  <td className="px-4 py-3.5">
                    <ImpactBadge round={round} />
                  </td>
                  <td className="max-w-72 px-4 py-3.5 text-muted-foreground">
                    {round.mainVerdict}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <Link
                      href={`/rounds/${round.id}`}
                      className="focus-aaa inline-grid size-9 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground"
                      aria-label={`Review ${roundTitle(round)}`}
                    >
                      <ChevronRight className="size-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="divide-y md:hidden" aria-label="Chronological round list">
          {visibleRounds.map((round) => (
            <Link
              key={round.id}
              href={`/rounds/${round.id}`}
              className="focus-aaa block px-4 py-4 outline-none transition-colors active:bg-muted/50"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">
                    {round.dateLabel} · {round.typeLabel} · {round.teeName ?? "Tee not set"}
                  </p>
                  <h3 className="mt-1 break-words text-[17px] font-semibold">
                    {roundTitle(round)}
                  </h3>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-2xl font-semibold leading-none tabular-nums">
                    {formatInteger(round.totalScore)}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-primary tabular-nums">
                    {round.toParLabel}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="min-w-0 text-sm text-muted-foreground">{round.mainVerdict}</p>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </div>
              <div className="mt-2">
                <ImpactBadge round={round} />
              </div>
            </Link>
          ))}
        </div>

        {visibleRounds.length === 0 ? (
          <div className="grid justify-items-center gap-3 px-4 py-8 text-center text-sm">
            <p className="font-medium">
              {rounds.length ? "No rounds match these filters" : "No saved rounds yet"}
            </p>
            <p className="text-muted-foreground">
              {rounds.length
                ? "Clear the search and round type to return to your saved rounds."
                : "Start a round or import a scorecard to build your scoring history."}
            </p>
            {rounds.length ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  setQuery("");
                  setRoundType("all");
                }}
              >
                Show all saved rounds
              </Button>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild className="min-h-11">
                  <Link href="/rounds/new">Start a round</Link>
                </Button>
                <Button asChild variant="outline" className="min-h-11">
                  <Link href="/import">Import round evidence</Link>
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </section>
    </section>
  );
}

function ImpactBadge({ round }: { round: RoundsWorkspaceRound }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "whitespace-nowrap font-medium",
        round.handicapImpactTone === "positive" &&
          "border-[var(--status-success-border)] bg-[var(--status-success-surface)] text-[var(--status-success-foreground)]",
        round.handicapImpactTone === "attention" &&
          "border-[var(--status-warning-border)] bg-[var(--status-warning-surface)] text-[var(--status-warning-foreground)]",
      )}
    >
      {round.handicapImpactLabel}
    </Badge>
  );
}

function roundTitle(round: RoundsWorkspaceRound) {
  return round.courseName ?? round.fileName ?? "Untitled round";
}

function formatInteger(value: number | null) {
  return typeof value === "number" ? integerFormatter.format(value) : "--";
}
