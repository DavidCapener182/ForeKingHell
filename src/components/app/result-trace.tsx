"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import styles from "./result-trace.module.css";

export type TraceEntry = {
  id: string;
  href: string;
  date: string;
  dateLabel: string;
  name: string;
  value: number;
  label: string;
  detail: string;
};

const day = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });

// Entries are ordered oldest to newest. Only draw as many as can be
// individually selected and dated at the user's actual text size.
export function ResultTrace({
  entries,
  title,
  caption,
}: {
  entries: TraceEntry[];
  title: string;
  caption: string;
}) {
  const [chosen, choose] = useState<string | null>(null);
  const [capacity, setCapacity] = useState(4);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    // A native link may already have focus by the time React attaches its listeners.
    const frame = requestAnimationFrame(() => {
      const point = root.current?.querySelector<HTMLElement>("[data-result-id]:focus");
      if (point?.dataset.resultId) choose(point.dataset.resultId);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!root.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const unit = Math.max(
        48,
        3.4 * parseFloat(getComputedStyle(document.documentElement).fontSize),
      );
      setCapacity(Math.max(2, Math.floor(entry.contentRect.width / unit)));
    });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  const points = entries.slice(-capacity);
  const latest = points.at(-1);
  if (!latest) return null;
  const selected = points.find((point) => point.id === chosen) ?? latest;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const y = (n: number) => (max === min ? 52 : 25 + 56 * ((max - n) / (max - min)));
  const line = points.map((p, i) => (i ? "L" : "M") + (i + 0.5) + " " + y(p.value)).join(" ");
  return (
    <div className={styles.wrap} data-result-trace>
      <div className={styles.summary}>
        <div>
          <span className={styles.label}>
            {selected === latest ? "Latest" : "Selected"} · {selected.dateLabel}
          </span>
          <h3>{selected.name}</h3>
        </div>
        <Link href={selected.href} prefetch={false} className={styles.detail}>
          {selected.detail}
          <span className="sr-only"> · Open {selected.name}</span>
        </Link>
      </div>
      <div className={styles.chart} ref={root} role="group" aria-label={title}>
        <div className={styles.plot}>
          <svg aria-hidden viewBox={`0 0 ${points.length} 100`} preserveAspectRatio="none">
            <defs>
              <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".16" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${line} L ${points.length - 0.5} 100 H .5 Z`} fill={`url(#${id})`} />
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          </svg>
          {points.map((point) => (
            <Link
              key={point.id}
              prefetch={false}
              href={point.href}
              className={styles.point}
              aria-current={selected === point || undefined}
              onFocus={() => choose(point.id)}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") choose(point.id);
              }}
              data-result-id={point.id}
            >
              <span className={styles.dot} style={{ top: y(point.value) + "%" }}>
                <strong>{point.label}</strong>
              </span>{" "}
              <time dateTime={point.date}>{day.format(new Date(point.date))}</time>
              <span className="sr-only">
                {" "}
                {new Date(point.date).getUTCFullYear()} · {point.name} · {point.detail}
              </span>
            </Link>
          ))}
        </div>
        <p className={styles.caption}>
          {points.length < entries.length && `Latest ${points.length} of ${entries.length} · `}
          {caption}
        </p>
      </div>
    </div>
  );
}
