"use client";

import { useState } from "react";
import { HolePlan } from "@/app/play/hole-book";
import { useClientReady } from "@/hooks/use-client-ready";
import type { PlayHole } from "@/lib/play-hole-plan";
import { formatStoredYards, type DistanceUnitPreference } from "@/lib/units";
import styles from "./hole-review.module.css";

type ReviewHole = PlayHole & {
  putts?: number | null;
  penalties?: number | null;
  measurements: number;
};

function difference(hole: ReviewHole) {
  return hole.par && hole.score && hole.score > 0 ? hole.score - hole.par : null;
}

function result(hole: ReviewHole) {
  const delta = difference(hole);
  if (delta === null) return hole.score ? hole.score + " strokes" : "Unscored";
  if (hole.score === 1) return "Hole in one";
  if (delta === 0) return "Par";
  if (delta === -1) return "Birdie";
  if (delta === -2) return "Eagle";
  if (delta === 1) return "Bogey";
  if (delta === 2) return "Double bogey";
  return Math.abs(delta) + (delta < 0 ? " under par" : " over par");
}

export function HoleReview({
  holes,
  units,
  fallback,
}: {
  holes: ReviewHole[];
  units: DistanceUnitPreference;
  fallback: string | null;
}) {
  const ready = useClientReady();
  const scored = holes.filter((h) => difference(h) !== null);
  const best = [...scored].sort((a, b) => difference(a)! - difference(b)!)[0];
  const costly = [...scored].sort((a, b) => difference(b)! - difference(a)!)[0];
  const [chosen, choose] = useState<number | null>(null);
  const selected =
    holes.find((h) => h.holeNumber === chosen) ??
    (costly && difference(costly)! > 0 ? costly : best) ??
    holes[0];
  if (!selected) return null;
  const page = Math.floor(holes.indexOf(selected) / 9);
  const nines = holes.filter((_, i) => i % 9 === 0).map((_, i) => holes.slice(9 * i, 9 * i + 9));
  const score = selected.score;
  return (
    <section className={styles.review} data-hole-review aria-label="Hole by hole review">
      <div className={styles.heading}>
        <h3>Hole by hole</h3>
        {nines.length > 1 && (
          <div className={styles.switcher} role="group" aria-label="Choose nine">
            {nines.map((nine, i) => (
              <button
                key={i}
                type="button"
                disabled={!ready}
                aria-pressed={page === i}
                onClick={() => choose(nine[0].holeNumber)}
              >
                {nine[0].holeNumber}–{nine[nine.length - 1].holeNumber}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className={styles.nines}>
        {nines.map((nine, i) => (
          <div
            key={i}
            className={styles.nine}
            data-visible={i === page}
            role="group"
            aria-label={`Holes ${nine[0].holeNumber} to ${nine[nine.length - 1].holeNumber}`}
          >
            {nine.map((h) => {
              const delta = difference(h);
              return (
                <button
                  type="button"
                  key={h.holeNumber}
                  disabled={!ready}
                  aria-label={[
                    "Hole " + h.holeNumber,
                    h.score ? h.score + (h.score === 1 ? " stroke" : " strokes") : "no score",
                    h.par ? "par " + h.par : null,
                    result(h),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  aria-pressed={selected === h}
                  onClick={() => choose(h.holeNumber)}
                >
                  <span>{h.holeNumber}</span>{" "}
                  <b
                    data-result={
                      delta === null ? "none" : delta < 0 ? "under" : delta > 0 ? "over" : "even"
                    }
                    data-multiple={(delta !== null && Math.abs(delta) > 1) || undefined}
                  >
                    {h.score || "–"}
                  </b>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className={styles.key}>
        <span>
          <i /> Under par
        </span>
        <span>
          <i /> Over par
        </span>
        {best && difference(best)! < 0 && (
          <button type="button" disabled={!ready} onClick={() => choose(best.holeNumber)}>
            Best · {best.holeNumber}
          </button>
        )}
        {costly && difference(costly)! > 0 && (
          <button type="button" disabled={!ready} onClick={() => choose(costly.holeNumber)}>
            Most over · {costly.holeNumber}
          </button>
        )}
      </div>
      <div className={styles.detail} aria-live="polite">
        <div className={styles.facts}>
          <h4>
            Hole {selected.holeNumber} · {result(selected)}
          </h4>
          <p>
            {[
              selected.par ? "Par " + selected.par : null,
              selected.yards ? formatStoredYards(selected.yards, units, 0) : null,
              score ? score + " strokes" : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p>
            {[
              selected.putts != null
                ? selected.putts + (selected.putts === 1 ? " putt" : " putts")
                : null,
              selected.penalties != null
                ? selected.penalties + (selected.penalties === 1 ? " penalty" : " penalties")
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p>
            {selected.measurements
              ? selected.measurements +
                (selected.measurements === 1 ? " linked shot" : " linked shots")
              : "Scorecard only"}
          </p>
          {fallback && selected.plan ? (
            <p>Layout from {fallback}. Scores use your recorded tee.</p>
          ) : null}
        </div>
        {selected.plan ? (
          <HolePlan number={selected.holeNumber} units={units} plan={selected.plan} />
        ) : (
          <p className={styles.missing}>No map available for this hole.</p>
        )}
      </div>
    </section>
  );
}
