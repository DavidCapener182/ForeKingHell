"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, RotateCcw, RotateCw } from "lucide-react";
import { formatStoredYards, type DistanceUnitPreference } from "@/lib/units";
import { useClientReady } from "@/hooks/use-client-ready";
import type { BagClub } from "./bag-clubs";
import type { mountBag } from "./bag-viewer";
import styles from "./interactive-bag.module.css";

type Viewer = ReturnType<typeof mountBag>;

function BagScene({
  clubs,
  active,
  choose,
}: {
  clubs: BagClub[];
  active: number;
  choose: (id: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const viewer = useRef<Viewer>(null);
  const selected = useRef(active);
  const [status, setStatus] = useState<"loading" | "ready" | "flat">("loading");

  useEffect(() => {
    selected.current = active;
    viewer.current?.focus(active);
  }, [active]);
  useEffect(() => {
    const surface = canvas.current!;
    let done = false;
    function fallback() {
      if (done) return;
      viewer.current?.dispose();
      viewer.current = null;
      setStatus("flat");
    }
    async function load() {
      try {
        const { mountBag } = await import("./bag-viewer");
        if (done) return;
        viewer.current = mountBag(
          surface,
          marker.current!,
          clubs,
          selected.current,
          (i) => choose(clubs[i].id),
          fallback,
        );
        setStatus(viewer.current ? "ready" : "flat");
      } catch {
        fallback();
      }
    }
    // Don't start a WebGL context or download Three.js for a dashboard never scrolled into view.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          void load();
        }
      },
      { rootMargin: "160px" },
    );
    observer.observe(surface);
    return () => {
      done = true;
      observer.disconnect();
      viewer.current?.dispose();
      viewer.current = null;
    };
  }, [clubs, choose]);
  const ready = status === "ready";
  return (
    <div className={styles.studio} data-bag-scene={status}>
      <div className={styles.floor} aria-hidden />
      <canvas
        ref={canvas}
        className={styles.model}
        role="img"
        aria-label={"3D golf bag with " + clubs[active].label + " selected"}
        aria-hidden={!ready}
      />
      <span className={styles.marker} ref={marker} hidden={!ready} aria-hidden>
        {clubs[active].code}
      </span>
      {!ready && (
        <div className={styles.rack} aria-hidden>
          {clubs.map((c, i) => (
            <span key={c.id} data-chosen={i === active}>
              {c.code}
            </span>
          ))}
        </div>
      )}
      <div className={styles.tools}>
        {ready && (
          <button
            type="button"
            aria-label="Rotate bag left"
            onClick={() => viewer.current?.turn(-1)}
          >
            <RotateCcw size={18} />
          </button>
        )}
        <span>
          {ready
            ? "Drag to rotate · Tap a club"
            : status === "flat"
              ? "Club view · Choose below"
              : "Preparing 3D bag…"}
        </span>
        {ready && (
          <button
            type="button"
            aria-label="Rotate bag right"
            onClick={() => viewer.current?.turn(1)}
          >
            <RotateCw size={18} />
          </button>
        )}
      </div>
    </div>
  );
}

function RecentCarry({ club, units }: { club: BagClub; units: DistanceUnitPreference }) {
  const { carries, trend } = club;
  if (carries.length < 2) return null;
  const min = Math.min(...carries),
    max = Math.max(...carries),
    span = Math.max(6, max - min);
  const points = carries.map((v, i) => [
    8 + (284 * i) / (carries.length - 1),
    38 - (52 * (v - (max + min) / 2)) / span,
  ]);
  return (
    <figure className={styles.recent}>
      <figcaption>
        Last {carries.length} carries{" "}
        <span>
          {formatStoredYards(min, units)} – {formatStoredYards(max, units)}
        </span>
      </figcaption>
      <svg
        viewBox="0 0 300 76"
        role="img"
        aria-label={
          "Oldest to newest carries: " + carries.map((v) => formatStoredYards(v, units)).join(", ")
        }
      >
        <path
          d="M0 12H300 M0 38H300 M0 64H300"
          stroke="currentColor"
          strokeDasharray="2 4"
          opacity=".21"
        />
        <polyline
          points={points.join(" ")}
          stroke="currentColor"
          fill="none"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {points.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={i === points.length - 1 ? 4.8 : 3.5}
            stroke="currentColor"
            strokeWidth="1.8"
            fill={i === points.length - 1 ? "#fac465" : "var(--card)"}
          >
            <title>{formatStoredYards(carries[i], units)}</title>
          </circle>
        ))}
      </svg>
      {trend && (
        <p>
          Median carry{" "}
          {trend.delta === 0
            ? "unchanged"
            : (trend.delta > 0 ? "+" : "") + formatStoredYards(trend.delta, units)}{" "}
          · Last {trend.latest} vs previous {trend.previous}
        </p>
      )}
    </figure>
  );
}

export function InteractiveBag({
  clubs,
  units,
}: {
  clubs: BagClub[];
  units: DistanceUnitPreference;
}) {
  const hydrated = useClientReady();
  const [id, choose] = useState(clubs[0]?.id);
  const index = Math.max(
    0,
    clubs.findIndex((club) => club.id === id),
  );
  const offset = Math.floor(index / 14) * 14;
  const rack = useMemo(() => clubs.slice(offset, offset + 14), [clubs, offset]);
  const current = clubs[index];
  if (!current)
    return (
      <section id="bag-view" className={styles.empty}>
        <h2>My bag</h2>
        <p>Add clubs to explore your bag in 3D.</p>
        <Link href="/bag">
          Set up My Bag <ArrowUpRight size={16} aria-hidden />
        </Link>
      </section>
    );
  const putter = current.kind === "putter";
  return (
    <section
      id="bag-view"
      aria-label="Interactive golf bag"
      className={styles.bag}
      data-dashboard-bag
    >
      <header>
        <h2>My bag</h2>
        <span>
          {clubs.length} {clubs.length === 1 ? "club" : "clubs"}
        </span>
        <Link href="/bag">
          Open My Bag <ArrowUpRight size={16} aria-hidden />
        </Link>
      </header>
      <div className={styles.layout}>
        <BagScene
          key={rack.map((c) => c.id).join()}
          clubs={rack}
          active={index - offset}
          choose={choose}
        />
        <div className={styles.panel}>
          <div className={styles.clubs} role="group" aria-label="Select a club">
            {clubs.map((club, i) => {
              const twins = clubs.filter((c) => c.code === club.code);
              const ordinal = twins.length > 1 ? twins.indexOf(club) + 1 : null;
              const label = [club.label, club.model, ordinal ? "Club " + ordinal : null]
                .filter(Boolean)
                .join(" · ");
              return (
                <button
                  key={club.id}
                  type="button"
                  title={label}
                  disabled={!hydrated}
                  aria-label={club.code + (ordinal ?? "") + " · " + label}
                  aria-pressed={i === index}
                  onClick={() => {
                    choose(club.id);
                  }}
                >
                  {club.code}
                  {ordinal && <sub>{ordinal}</sub>}
                </button>
              );
            })}
          </div>
          <div className={styles.details} aria-live="polite" aria-atomic="true">
            <div className={styles.title}>
              <div>
                <h3>{current.label}</h3>
                {current.model && <p>{current.model}</p>}
              </div>
              {current.carry !== null && (
                <div className={styles.carry}>
                  <strong>{formatStoredYards(current.carry, units)}</strong>
                  <p>{current.touch ? "Touch" : "Median"} carry</p>
                </div>
              )}
            </div>
            {current.confidence !== null && (
              <div className={styles.trust}>
                <p>
                  Stock confidence <b>{current.confidence}%</b>
                </p>
                <div className={styles.meter} aria-hidden>
                  <div style={{ width: current.confidence + "%" }} />
                </div>
                <p>
                  {current.quality} · {current.sample} full{" "}
                  {current.sample === 1 ? "swing" : "swings"}
                </p>
              </div>
            )}
            {putter ? (
              <p>Putting is tracked separately from full-swing carry.</p>
            ) : current.touch ? (
              <p>
                {current.sample} short-game shots · Touch distances have no full-swing confidence
                rating.
              </p>
            ) : current.sample === 0 ? (
              <p>
                No qualifying full swings in your recent shots. Record a full swing to start
                tracking carry.
              </p>
            ) : (
              <RecentCarry club={current} units={units} />
            )}
          </div>
          <Link
            className={styles.analytics}
            href={putter ? "/strokes-gained" : "/bag/" + current.id + "/analytics"}
          >
            {putter ? "Review strokes gained" : "View club analytics"}{" "}
            <ArrowUpRight size={16} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
