"use client";

import { useClientReady } from "@/hooks/use-client-ready";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Clock3, Trophy, X } from "lucide-react";
import styles from "./goal-week.module.css";

export type DayEvidence = {
  id: string;
  day: string;
  kind: "measured" | "planned" | "missed";
  title: string;
  shots?: number;
};

const shortDay = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" });
const dayLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});
const label = { measured: "Measured", planned: "Planned", missed: "Missed" };

export function GoalWeek({
  today,
  events,
  target,
}: {
  today: string;
  events: DayEvidence[];
  target: number;
}) {
  const ready = useClientReady();
  const [choice, setChoice] = useState<string | null>(null);
  const measured = events.filter((event) => event.kind === "measured");
  const met = measured.length >= target;
  const dates = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(today) - (6 - i) * 86_400_000).toISOString().slice(0, 10),
  );
  // A rolling 168 hours can include part of an eighth UTC date.
  const edge = measured.filter((e) => e.day < dates[0]);
  const selected =
    choice && dates.includes(choice)
      ? choice
      : (measured.find((e) => dates.includes(e.day))?.day ?? today);
  const dayEvents = events.filter((e) => e.day === selected);
  const shots = measured.reduce((sum, e) => sum + (e.shots ?? 0), 0);
  return (
    <section
      aria-label="Measured sessions in the last seven days"
      data-goal-week
      className={styles.week}
    >
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Measured sessions · Last 7 days</p>
          <h2>
            {met
              ? "Weekly target reached"
              : `${target - measured.length} more to reach your target`}
          </h2>
        </div>
        <div className={styles.total} data-met={met}>
          {met && <Trophy aria-hidden />}
          <strong>{measured.length}</strong>
          <span> / {target}</span>
        </div>
      </div>
      <div className={styles.days} role="group" aria-label="Practice dates in UTC">
        {dates.map((day) => {
          const items = events.filter((e) => e.day === day);
          const status = items[0]?.kind;
          const date = new Date(day);
          return (
            <button
              type="button"
              key={day}
              disabled={!ready}
              data-day={day}
              data-state={status ?? "empty"}
              aria-current={day === today ? "date" : undefined}
              aria-label={
                shortDay.format(date) +
                " " +
                dayLabel.format(date) +
                " · " +
                (items.map((e) => label[e.kind]).join(", ") || "No activity")
              }
              onClick={() => setChoice(day)}
              aria-pressed={selected === day}
            >
              <span>{shortDay.format(date)}</span> <strong>{date.getUTCDate()}</strong>
              <span className={styles.mark} aria-hidden>
                {status === "measured" ? (
                  <Check />
                ) : status === "missed" ? (
                  <X />
                ) : status === "planned" ? (
                  <Clock3 />
                ) : (
                  ""
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className={styles.evidence} aria-live="polite" data-practice-date={selected}>
        {!dayEvents.length && (
          <p>{dayLabel.format(new Date(selected))} · No measured session or plan</p>
        )}
        {dayEvents.map((e) => (
          <EvidenceLink key={e.id} event={e} />
        ))}
      </div>
      {edge.length > 0 && (
        <div className={styles.evidence} data-week-boundary>
          <p>Also within the last seven days</p>
          {edge.map((e) => (
            <EvidenceLink key={e.id} event={e} />
          ))}
        </div>
      )}
      <p className={styles.note}>
        {shots.toLocaleString("en-GB")} measured {shots === 1 ? "shot" : "shots"} · UTC dates
      </p>
    </section>
  );
}

function EvidenceLink({ event }: { event: DayEvidence }) {
  const measured = event.kind === "measured";
  return (
    <Link
      prefetch={false}
      href={measured ? "/sessions/" + event.id : "/practice?planId=" + event.id}
    >
      <span>
        <strong>
          {dayLabel.format(new Date(event.day))} · {label[event.kind]}
        </strong>{" "}
        · {event.title}
        {measured && ` · ${event.shots} ${event.shots === 1 ? "shot" : "shots"}`}
      </span>
      <ArrowUpRight aria-hidden className="size-4 shrink-0" />
    </Link>
  );
}
