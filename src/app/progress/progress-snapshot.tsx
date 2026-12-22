import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export function ProgressSnapshot({ score, cleanShots }: { score: number; cleanShots: number }) {
  const hasEvidence = cleanShots > 0;
  const displayScore = Object.is(score, -0) ? 0 : score;
  return (
    <section
      className="grid min-w-0 gap-3 rounded-2xl border border-border bg-card p-4 sm:p-5"
      aria-label="Current composite snapshot"
      data-progress-snapshot
    >
      <div className="flex items-center gap-4">
        {hasEvidence ? (
          <div className="relative grid size-24 shrink-0 place-items-center">
            <svg
              aria-hidden
              className="absolute inset-0 size-full -rotate-90"
              viewBox="0 0 100 100"
              fill="none"
              strokeWidth="7"
            >
              <circle cx="50" cy="50" r="45" className="stroke-primary/10" />
              <circle
                cx="50"
                cy="50"
                r="45"
                className="stroke-primary"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${Math.min(100, Math.max(0, score))} 100`}
              />
            </svg>
            <p className="text-center text-[2rem] font-bold leading-none tracking-tight tabular-nums">
              {displayScore}{" "}
              <span className="mt-0.5 block text-xs font-medium text-muted-foreground">/ 100</span>
            </p>
          </div>
        ) : null}
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight tracking-tight sm:text-xl">
            {hasEvidence ? "Current snapshot" : "Build your first baseline"}
          </h2>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">
            {hasEvidence
              ? `${cleanShots.toLocaleString("en-GB")} clean ${cleanShots === 1 ? "shot" : "shots"}`
              : "Add a measured session to see your first score."}
          </p>
          <Link
            href={hasEvidence ? "/sessions" : "/import"}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold leading-tight text-primary"
          >
            {hasEvidence ? "Review sessions" : "Import your first session"}
            <ArrowUpRight aria-hidden className="size-4 shrink-0" />
          </Link>
        </div>
      </div>
      <details className="border-t border-border text-sm">
        <summary className="min-h-11 cursor-pointer content-center py-2 font-medium">
          How the score works
        </summary>
        <p className="leading-6 text-muted-foreground">
          This score combines trust in your club numbers, playability, sample size and measured
          changes in club performance. It uses the eligible shots in your current club history.
        </p>
        <p className="mt-2 leading-6">
          {hasEvidence
            ? "Historical composite scores are not stored. You can compare individual club measurements below."
            : "A score appears once you have enough usable measurements."}
        </p>
      </details>
    </section>
  );
}
