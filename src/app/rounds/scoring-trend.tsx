"use client";

import Link from "next/link";
import { CourseScenePhoto } from "@/app/course-twins/course-scene-photo";
import { LabEvidenceList } from "@/app/simulator-lab/lab-evidence";
import { ResultTrace } from "@/components/app/result-trace";
import { comparableScoringRounds, roundHistoryScore } from "@/lib/round-history-evidence";
import type { RoundsWorkspaceRound } from "./rounds-workspace";

export function ScoringTrend({ rounds }: { rounds: RoundsWorkspaceRound[] }) {
  const latest = rounds.find(
    (round) =>
      [9, 18].includes(round.scorecardHoles.length) &&
      roundHistoryScore(round.scorecardHoles, round.roundStatus).complete,
  );
  if (!latest)
    return (
      <section
        className="grid gap-1 rounded-xl border bg-card p-4"
        aria-label="Scoring trend"
        data-scoring-trend
      >
        <h2 className="font-semibold">Scoring trend</h2>
        <p className="text-sm text-muted-foreground">
          Complete a 9- or 18-hole scorecard to see your trend.
        </p>
      </section>
    );
  const context = latest.type === "real_round" ? "course" : "simulator";
  const points = comparableScoringRounds(rounds, context, latest.scorecardHoles.length);
  const format = (n: number) => (n === 0 ? "E" : n > 0 ? "+" + n : String(n));
  const entries = points.map((round) => {
    const result = roundHistoryScore(round.scorecardHoles, round.roundStatus);
    const label = format(result.toPar!);
    return {
      id: round.id,
      href: "/rounds/" + round.id,
      date: round.dateIso,
      dateLabel: round.dateLabel,
      name: round.courseName ?? round.fileName ?? "Untitled round",
      value: result.toPar!,
      label,
      detail: result.totalScore + " (" + label + ")",
    };
  });
  const description = latest.scorecardHoles.length + "-hole " + context;
  if (entries.length === 1)
    return (
      <section
        aria-label="Scoring trend"
        data-scoring-trend
        className="overflow-hidden rounded-2xl bg-[var(--sidebar)] text-[var(--sidebar-foreground)] [&_[data-course-photo]]:text-white"
      >
        <CourseScenePhoto courseId={latest.courseId}>
          <Link
            prefetch={false}
            href={entries[0].href}
            className="focus-aaa flex flex-wrap items-end justify-between gap-3 p-5"
          >
            <div className="min-w-0 break-words">
              <p className="text-sm font-medium">First scoring point</p>
              <h2 className="my-1 text-2xl font-semibold tracking-tight">{entries[0].name}</h2>
              <p className="text-sm">
                {description} · {latest.dateLabel}
              </p>
            </div>
            <strong className="text-3xl tabular-nums">{entries[0].detail}</strong>
          </Link>
        </CourseScenePhoto>
      </section>
    );
  const change = entries[entries.length - 1].value - entries[0].value;
  return (
    <section
      className="grid min-w-0 gap-3 rounded-2xl border bg-card p-4 sm:p-5"
      aria-label="Scoring trend"
      data-scoring-trend
    >
      <h2 className="flex flex-wrap items-baseline justify-between gap-1 text-lg font-semibold tracking-tight">
        Scoring trend
        <span className="text-sm font-medium tracking-normal text-muted-foreground">
          {description} · Last {entries.length} rounds
        </span>
      </h2>
      <ResultTrace
        entries={entries}
        title="Recent comparable scores"
        caption="Score to par · Select a result to open the round"
      />
      <details className="border-t">
        <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
          {change === 0
            ? "Level"
            : Math.abs(change) +
              " " +
              (Math.abs(change) === 1 ? "shot" : "shots") +
              (change < 0 ? " lower" : " higher")}{" "}
          than {points[0].dateLabel} · Compare rounds
        </summary>
        <LabEvidenceList
          title="Comparable scoring points"
          rows={points.map((round, i) => ({
            id: round.id,
            title: entries[i].name,
            href: entries[i].href,
            summary: [round.dateLabel, round.typeLabel, entries[i].detail].join(" · "),
            fields: [
              { label: "Score", value: String(round.totalScore) },
              { label: "To par", value: round.toParLabel },
              { label: "Date", value: round.dateLabel },
              { label: "Source type", value: round.typeLabel },
              { label: "Tee", value: round.teeName ?? "Not recorded" },
              { label: "Evidence", value: round.dataLabel },
            ],
          }))}
        />
      </details>
    </section>
  );
}
