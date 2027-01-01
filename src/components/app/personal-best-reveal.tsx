"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { ChevronDown, RotateCcw, Trophy } from "lucide-react";
import { useClientReady } from "@/hooks/use-client-ready";
import { SwingComparison } from "@/components/app/swing-comparison";
import { Button } from "@/components/ui/button";
import {
  recordValue,
  type PersonalBestComparison,
  type RecordSwing,
} from "@/lib/personal-best-comparison";
import { formatStoredYards, yardsToDisplay, type DistanceUnitPreference } from "@/lib/units";
import styles from "./personal-best-reveal.module.css";

const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/London",
});

export function PersonalBestReveal({
  pair,
  unit = "yards",
  award = false,
}: {
  pair: PersonalBestComparison;
  unit?: DistanceUnitPreference;
  award?: boolean;
}) {
  const ready = useClientReady();
  const artwork = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  const [comparing, setComparing] = useState(false);
  const panel = useId();
  const { current, previous, metric, stock } = pair;
  const distance = (value: number) => formatStoredYards(value, unit);
  const now = recordValue(current, metric)!;
  const before = recordValue(previous, metric)!;
  const delta = distance(now - before);
  const gain =
    yardsToDisplay(now - before, unit) < 0.1 - 1e-9
      ? "Ahead of your previous best by less than a tenth"
      : `${delta} beyond your previous best`;
  function row(shot: RecordSwing, label: string) {
    return (
      <div className="flex items-center justify-between gap-2 py-2">
        <dt className="grid">
          <Link
            className="inline-flex min-h-11 flex-col justify-center font-medium text-primary hover:underline"
            prefetch={false}
            href={`/shots?sessionId=${encodeURIComponent(shot.sessionId)}&shotId=${encodeURIComponent(shot.id)}`}
          >
            <span>
              {label}
              {shot.shotNumber !== null && ` · Shot ${shot.shotNumber}`}
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {date.format(new Date(shot.shotAt))}
            </span>
          </Link>
        </dt>
        <dd className="shrink-0 font-semibold">{distance(recordValue(shot, metric)!)}</dd>
      </div>
    );
  }
  return (
    <section
      data-personal-best={current.id}
      className="grid min-w-0 gap-3 text-sm tabular-nums"
      aria-label="Personal best history"
    >
      {award ? (
        <div key={run} ref={artwork} className={styles.award}>
          <Trophy className="mx-auto size-7" aria-hidden />
          <p className="mt-2 text-xs font-semibold tracking-wider uppercase">
            {current.clubLabel} · {metric}
          </p>
          <p className={styles.distance}>{distance(now)}</p>
          <p className="font-semibold">{gain}</p>
          <svg viewBox="0 0 360 76" className="block w-full" aria-hidden="true">
            <path fill="#437657" d="M0 36Q66 9 150 37T360 19V76H0Z" />
            <path fill="#81a960" d="M0 31Q63 58 161 40T360 38V76H0Z" />
            <path fill="#b4ce85" d="M0 63Q98 30 172 50T360 39V76H0Z" />
            <ellipse cx="303" cy="48" rx="8" ry="2.4" fill="#153f30" />
            <path d="M303 48V4L330 12L303 20" fill="#f1bf58" stroke="#fff9de" strokeWidth="1.6" />
            <path
              d="M27 64Q152 -34 289 48"
              stroke="#fff5c9"
              strokeDasharray="4 4"
              strokeWidth="1.6"
              fill="none"
            />
            <circle cx="289" cy="48" r="4" fill="white" stroke="#153f30" />
          </svg>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-base font-semibold">
          <Trophy className="size-5 shrink-0 text-primary" aria-hidden />
          {current.clubLabel} · {gain}
        </p>
      )}
      <dl className="divide-y rounded-xl border bg-card px-3">
        {row(current, award ? "New best" : "Best")}
        {row(previous, "Previous best")}
        {stock && (
          <div className="flex items-center justify-between gap-2 py-3">
            <dt>
              Stock carry · {stock.count} {stock.count === 1 ? "shot" : "shots"}
            </dt>
            <dd className="shrink-0 font-semibold">{distance(stock.carryYd)}</dd>
          </div>
        )}
      </dl>
      {award && (
        <p className="text-sm text-muted-foreground">
          This is a peak {metric} from the day you earned the award. Use your stock carry to choose
          a club.
        </p>
      )}
      <Button
        type="button"
        className="h-auto min-h-11 whitespace-normal"
        disabled={!ready}
        aria-expanded={comparing}
        aria-controls={panel}
        onClick={() => setComparing(!comparing)}
      >
        {comparing ? "Hide comparison" : "Compare the two swings"}{" "}
        <ChevronDown aria-hidden className={comparing ? "rotate-180" : ""} />
      </Button>
      <div id={panel} hidden={!comparing}>
        {comparing && (
          <SwingComparison
            current={current}
            reference={previous}
            unit={unit}
            recordMetric={metric}
          />
        )}
      </div>
      {award && (
        <Button
          type="button"
          variant="ghost"
          disabled={!ready}
          className="min-h-11 motion-reduce:hidden"
          onClick={() => {
            artwork.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
            setRun((n) => n + 1);
          }}
        >
          <RotateCcw aria-hidden /> Replay the reveal
        </Button>
      )}
    </section>
  );
}
