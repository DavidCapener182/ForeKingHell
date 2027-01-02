"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Flag, MapPinned } from "lucide-react";
import { useClientReady } from "@/hooks/use-client-ready";
import type { PlayHole } from "@/lib/play-hole-plan";
import { formatStoredYards, type DistanceUnitPreference } from "@/lib/units";
import styles from "./hole-book.module.css";

type Plan = NonNullable<PlayHole["plan"]>;
const fills: Record<keyof Plan["shapes"], string> = {
  rough: "#77a477",
  trees: "#286348",
  tee: "#9ccd7d",
  fairway: "#aed787",
  green: "#cff2a2",
  bunker: "#ffe3a9",
  water: "#71bdd3",
};

export function HolePlan({
  plan,
  number,
  units,
}: {
  plan: Plan;
  number: number;
  units: DistanceUnitPreference;
}) {
  const id = useId();
  const [x, y] = plan.green;
  const scale = plan.unitsPerMetre * (units === "metres" ? 1 : 0.9144);
  const step = scale * 50 < 86 ? 100 : scale * 50 > 225 ? 25 : 50;
  const label =
    plan.shapes.fairway || plan.shapes.green
      ? "Hole map"
      : plan.bends
        ? "Mapped centre line"
        : "Tee to green";
  return (
    <figure className={styles.map}>
      <svg
        role="img"
        aria-label={label + " for hole " + number + ", tee on the left, green on the right"}
        viewBox="0 0 720 240"
        data-hole-map={number}
      >
        <defs>
          <pattern
            id={id + "mow"}
            width="42"
            height="42"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(28)"
          >
            <rect width="21" height="42" fill="#133e2e" opacity=".07" />
          </pattern>
          <pattern id={id + "tree"} width="23" height="19" patternUnits="userSpaceOnUse">
            <rect width="23" height="19" fill="#174b38" />
            <circle cx="8" cy="7" r="7" fill="#286247" />
            <circle cx="17" cy="13" r="5" fill="#34724e" />
          </pattern>
          <linearGradient id={id + "grass"} x2="0" y2="1">
            <stop stopColor="#477e54" />
            <stop offset=".55" stopColor="#70a369" />
            <stop offset="1" stopColor="#427959" />
          </linearGradient>
        </defs>
        <rect x="-1800" width="4320" height="240" fill={"url(#" + id + "grass)"} />
        <rect x="-1800" width="4320" height="240" fill={"url(#" + id + "mow)"} />
        {Object.entries(plan.shapes).map(([type, d]) => (
          <g key={type}>
            <path
              d={d}
              fillRule="evenodd"
              fill={type === "trees" ? "url(#" + id + "tree)" : fills[type as keyof typeof fills]}
              stroke={type === "bunker" ? "#967139" : "#215639"}
              strokeOpacity=".6"
              strokeWidth="1.7"
            />
            {type === "fairway" && <path d={d} fill={"url(#" + id + "mow)"} fillRule="evenodd" />}
          </g>
        ))}
        <g fill="none" stroke="#fcfff0" strokeWidth="1.5" strokeDasharray="4 5" opacity=".66">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <circle key={n} cx={x} cy={y} r={step * scale * n} />
          ))}
        </g>
        <polyline
          points={plan.route}
          fill="none"
          stroke="#0e392b"
          strokeLinejoin="round"
          strokeWidth="6"
          opacity=".8"
        />
        <polyline
          points={plan.route}
          fill="none"
          stroke="#fffdf0"
          strokeWidth="3"
          strokeDasharray="10 6"
        />
        <g transform={"translate(" + plan.tee + ")"}>
          <circle r="14" fill="#134d3b" stroke="#fff" strokeWidth="3" />
          <circle r="5" fill="#fff" />
        </g>
        <g transform={"translate(" + plan.green + ")"}>
          <circle r="22" fill="none" stroke="#f9ffdd" strokeWidth="2" opacity=".8" />
          <ellipse rx="9" ry="4" fill="#0f392b" />
          <path d="M0 0V-43" stroke="#113e31" strokeWidth="5" />
          <path d="M0 0V-44" stroke="white" strokeWidth="3" />
          <path d="M1 -44L36 -34L1 -23Z" fill="#ffb134" stroke="#713809" strokeWidth="1.6" />
        </g>
      </svg>
      <figcaption>
        <span>
          {label} · {step} {units === "metres" ? "m" : "yd"} rings
        </span>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>
      </figcaption>
    </figure>
  );
}

export function HoleBook({
  holes,
  units,
  currentHole,
  strategyHref,
}: {
  holes: PlayHole[];
  units: DistanceUnitPreference;
  currentHole?: number;
  strategyHref?: string | null;
}) {
  const ready = useClientReady();
  const [chosen, choose] = useState(currentHole ?? holes[0]?.holeNumber);
  const selected = holes.find((h) => h.holeNumber === chosen) ?? holes[0];
  if (!selected) return null;
  const active = currentHole !== undefined;
  const page = Math.floor(holes.indexOf(selected) / 9);
  const group = holes.slice(page * 9, page * 9 + 9);
  const inspectHref = strategyHref?.replace(/([?&]hole=)\d+/, "$1" + selected.holeNumber);
  return (
    <div className={styles.book} data-hole-book>
      <div className={styles.head}>
        <div className={styles.facts} aria-live="polite">
          <strong>Hole {selected.holeNumber}</strong>
          {selected.par ? <span>Par {selected.par}</span> : null}
          {selected.yards ? <span>{formatStoredYards(selected.yards, units, 0)}</span> : null}
          {selected.score != null && <span>{selected.score} strokes</span>}
        </div>
        {active && selected.holeNumber !== currentHole ? (
          <button
            className={styles.current}
            type="button"
            disabled={!ready}
            onClick={() => choose(currentHole)}
          >
            <Flag size={15} aria-hidden />
            Back to {currentHole}
          </button>
        ) : (
          inspectHref && (
            <Link
              className={styles.current}
              href={inspectHref}
              aria-label={`Hole ${selected.holeNumber} strategy`}
              prefetch={false}
            >
              <MapPinned size={15} aria-hidden />
              Strategy
            </Link>
          )
        )}
      </div>
      {selected.plan ? (
        <HolePlan plan={selected.plan} number={selected.holeNumber} units={units} />
      ) : (
        <p className={styles.missing}>No map available for this hole.</p>
      )}
      <div className={styles.strip}>
        <div className={styles.switcher}>
          <strong>{active ? "Scorecard" : "Explore holes"}</strong>
          {holes.length > 9 && (
            <div role="group" aria-label="Choose holes">
              {holes
                .filter((_, i) => i % 9 === 0)
                .map((first, i) => (
                  <button
                    key={first.holeNumber}
                    type="button"
                    disabled={!ready}
                    aria-pressed={page === i}
                    onClick={() => choose(first.holeNumber)}
                  >
                    {first.holeNumber}–{holes[Math.min(holes.length - 1, i * 9 + 8)].holeNumber}
                  </button>
                ))}
            </div>
          )}
        </div>
        <div className={styles.holes} role="group" aria-label="View a hole">
          {group.map((hole) => {
            const score = hole.score,
              diff = score != null && hole.par ? score - hole.par : 0;
            const playing = hole.holeNumber === currentHole;
            return (
              <button
                key={hole.holeNumber}
                type="button"
                disabled={!ready}
                aria-pressed={hole.holeNumber === selected.holeNumber}
                aria-current={playing ? "step" : undefined}
                onClick={() => choose(hole.holeNumber)}
              >
                <span>
                  <span className="sr-only">Hole </span>
                  {hole.holeNumber}
                  <span className="sr-only">
                    , {active && hole.par ? "par " + hole.par + ", " : ""}
                    {playing ? "current hole, " : ""}
                  </span>
                </span>
                <b data-result={diff < 0 ? "under" : diff > 0 ? "over" : "even"}>
                  {active
                    ? (score ??
                      (playing ? <Flag aria-hidden size={15} fill="currentColor" /> : "–"))
                    : hole.par
                      ? "P" + hole.par
                      : "–"}
                  {active && score != null ? <span className="sr-only"> strokes</span> : null}
                </b>
              </button>
            );
          })}
        </div>
      </div>
      {active && selected.holeNumber !== currentHole && inspectHref && (
        <Link className={styles.inspect} href={inspectHref} prefetch={false}>
          View hole {selected.holeNumber} strategy →
        </Link>
      )}
    </div>
  );
}
