"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useClientReady } from "@/hooks/use-client-ready";
import type { HoleBreakdown } from "@/lib/sg-by-hole";
import styles from "./hole-breakdown.module.css";

const signed = new Intl.NumberFormat("en-GB", {
  signDisplay: "exceptZero",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const display = (value: number | null) => (value === null ? "Pending" : signed.format(value));
const state = (value: number | null) =>
  value === null ? "pending" : value < 0 ? "loss" : value > 0 ? "gain" : "even";

export function ScoringHoles({ data, label }: { data: HoleBreakdown; label: string }) {
  const ready = useClientReady();
  const { rounds, unmapped } = data;
  const [selection, select] = useState<{ round: string; hole: number } | null>(null);
  const round = rounds.find((r) => r.id === selection?.round) ?? rounds[0];
  const hole = round?.holes.find(
    (h) => h.number === (round.id === selection?.round ? selection?.hole : round.focus),
  );
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = strip.current;
    const button = row?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (row && button)
      row.scrollLeft = button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2;
  }, [round?.id, hole?.number]);
  if (!round || !hole)
    return (
      <p className="p-4 text-sm text-muted-foreground">
        {unmapped
          ? "Hole numbers are missing for these shots. Assign them to holes to see a breakdown."
          : "No shots to break down in this category."}
      </p>
    );
  const max = Math.max(0.01, ...round.holes.map((h) => Math.abs(h.total ?? 0)));
  const index = round.holes.indexOf(hole);
  const pick = (i: number) => select({ round: round.id, hole: round.holes[i].number });
  return (
    <section
      data-scoring-holes
      className={styles.chart}
      aria-label={label + " strokes gained by hole"}
    >
      <div className={styles.header}>
        <h3>{label} by hole</h3>
        {rounds.length > 1 && (
          <select
            aria-label="Round for hole breakdown"
            disabled={!ready}
            value={round.id}
            onChange={(e) => {
              const next = rounds.find((r) => r.id === e.target.value);
              if (next) select({ round: next.id, hole: next.focus });
            }}
          >
            {rounds.map((item, i) => (
              <option key={item.id} value={item.id}>
                {i + 1}. {item.label}
              </option>
            ))}
          </select>
        )}
      </div>
      {rounds.length === 1 && <p>{round.label}</p>}
      <div className={styles.scope}>
        <span>
          {round.measured} calculated · {round.pending} pending on this page
        </span>
        {round.holes.length > 1 && (
          <div>
            <button
              type="button"
              aria-label="Previous measured hole"
              disabled={!ready || index === 0}
              onClick={() => pick(index - 1)}
            >
              <ChevronLeft size={17} aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Next measured hole"
              disabled={!ready || index === round.holes.length - 1}
              onClick={() => pick(index + 1)}
            >
              <ChevronRight size={17} aria-hidden />
            </button>
          </div>
        )}
      </div>
      <div className={styles.bars} ref={strip} role="group" aria-label="Choose a hole">
        {round.holes.map((item, i) => (
          <button
            key={item.number}
            type="button"
            aria-pressed={hole.number === item.number}
            disabled={!ready}
            onClick={() => pick(i)}
            data-outcome={state(item.total)}
          >
            <strong>
              <span className="sr-only">Hole </span>
              {item.number}
              <span className="sr-only">, </span>
            </strong>
            <span>
              {item.total !== null ? display(item.total) : "—"}
              <span className="sr-only">
                {item.total !== null ? " strokes" : ""}
                {item.pending ? " · " + item.pending + " pending" : ""}
              </span>
            </span>
            <span className={styles.plot}>
              {item.total === null ? (
                <i aria-hidden>?</i>
              ) : (
                <i
                  style={{
                    height: item.total === 0 ? 3 : Math.max(3, (Math.abs(item.total) / max) * 54),
                  }}
                />
              )}
            </span>
          </button>
        ))}
      </div>
      <div className={styles.key}>
        <span>+ Gained</span>
        <span>− Lost</span>
        {round.pending > 0 && <span>? Pending</span>}
      </div>
      <div aria-live="polite" className={styles.detail} data-hole-details={hole.number}>
        <div className={styles.header}>
          <strong>Hole {hole.number}</strong>
          <b data-outcome={state(hole.total)}>
            {display(hole.total)}
            {hole.total !== null && " strokes"}
          </b>
        </div>
        {hole.pending > 0 && hole.total !== null && (
          <p>{hole.pending} pending · Calculated shots only</p>
        )}
        {hole.shots.map((shot) => (
          <div className={styles.shot} key={shot.id}>
            <div className={styles.header}>
              <strong>
                {shot.stroke != null ? "Stroke " + shot.stroke : "Shot"}
                {shot.club ? " · " + shot.club : ""}
              </strong>
              {hole.shots.length > 1 && <b data-outcome={state(shot.gain)}>{display(shot.gain)}</b>}
            </div>
            <div className={styles.route}>
              <span>{shot.from}</span>
              <ArrowRight size={18} aria-label="to" />
              <span>{shot.to}</span>
            </div>
            {shot.penalties > 0 && <p>Penalty strokes · {shot.penalties}</p>}
          </div>
        ))}
      </div>
      {unmapped > 0 && (
        <p>
          {unmapped} {unmapped === 1 ? "shot has" : "shots have"} no hole number on this page.
        </p>
      )}
    </section>
  );
}
