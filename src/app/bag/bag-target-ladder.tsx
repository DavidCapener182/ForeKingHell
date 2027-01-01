"use client";

import Link from "next/link";
import { CarryZoom } from "./carry-zoom";
import { useMemo, useState, type CSSProperties } from "react";
import { ChevronDown, Crosshair, Minus, Plus } from "lucide-react";
import type { QuickBagClub } from "@/app/quick-bag/quick-bag-client";
import { useClientReady } from "@/hooks/use-client-ready";
import { Button } from "@/components/ui/button";
import { buildTargetLadder, matchStockCarries, plannerTarget } from "@/lib/bag-target-ladder";
import { distanceUnitLabel, yardsToDisplay, type DistanceUnitPreference } from "@/lib/units";
import styles from "./bag-target-ladder.module.css";

export function BagTargetLadder({
  clubs,
  preferredUnits,
}: {
  clubs: QuickBagClub[];
  preferredUnits: DistanceUnitPreference;
}) {
  const ladder = useMemo(() => buildTargetLadder(clubs, preferredUnits), [clubs, preferredUnits]);
  if (!ladder) return null;
  return <CarryTarget key={preferredUnits} ladder={ladder} preferredUnits={preferredUnits} />;
}

function CarryTarget({
  ladder,
  preferredUnits,
}: {
  ladder: NonNullable<ReturnType<typeof buildTargetLadder>>;
  preferredUnits: DistanceUnitPreference;
}) {
  const ready = useClientReady();
  const unit = distanceUnitLabel(preferredUnits);
  const { min, max, rows, initial } = ladder;
  const [value, setValue] = useState(initial);
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const typed = draft ? Number(draft) : NaN;
  const target = typed >= min && typed <= max ? typed : clamp(value);
  const planYd = plannerTarget((target / yardsToDisplay(1, preferredUnits)).toFixed(2));
  const { closest, matches, inRange, nearest } = matchStockCarries(rows, target);
  const position = (n: number) => `${(100 * (n - min)) / (max - min)}%`;
  const gapLabel = (gap: number) =>
    gap === 0 ? "On target" : `${Math.abs(gap)} ${unit} ${gap > 0 ? "long" : "short"}`;
  const name = (club: typeof closest) => [club.label, club.equipment].filter(Boolean).join(" · ");
  function choose(n: number) {
    setDraft(null);
    setValue(clamp(n));
  }
  function commit() {
    choose(draft && Number.isFinite(Number(draft)) ? Number(draft) : target);
  }
  return (
    <details className={styles.tool} data-bag-target open>
      <summary>
        <Crosshair className="size-5 text-primary" aria-hidden />
        <span className="flex-1">Find a club</span>
        <span className="text-xs font-medium text-muted-foreground">Stock carry</span>
        <ChevronDown className="size-4" aria-hidden />
      </summary>
      <div className={styles.content}>
        <div className="grid min-w-0 content-start gap-3">
          <div className={styles.stepper}>
            <Button
              type="button"
              aria-label={`Decrease target by 5 ${unit}`}
              variant="outline"
              className="size-11 rounded-full"
              disabled={!ready || target <= min}
              onClick={() => choose(target - 5)}
            >
              <Minus aria-hidden />
            </Button>
            <label className="text-center">
              <span className="block text-[11px] font-bold tracking-widest uppercase">Target</span>
              <input
                aria-label={`Target carry in ${unit}`}
                type="text"
                inputMode="numeric"
                disabled={!ready}
                autoComplete="off"
                value={draft ?? target}
                maxLength={4}
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  if (!/^\d*$/.test(next)) return;
                  setDraft(next);
                }}
                onBlur={commit}
                onFocus={(event) => event.currentTarget.select()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.currentTarget.blur();
                  }
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setDraft(null);
                    event.currentTarget.select();
                  }
                }}
              />
              <span className="text-sm">{unit}</span>
            </label>
            <Button
              type="button"
              aria-label={`Increase target by 5 ${unit}`}
              variant="outline"
              className="size-11 rounded-full"
              disabled={!ready || target >= max}
              onClick={() => choose(target + 5)}
            >
              <Plus aria-hidden />
            </Button>
          </div>
          <div
            role="status"
            aria-atomic="true"
            className="grid gap-1 text-sm"
            data-closest-stock={closest.id}
          >
            <strong className="text-base">
              {name(closest)} · {gapLabel(closest.gap)}
            </strong>
            <p className="text-muted-foreground">
              Closest carry · {closest.carry} {unit} · {closest.sample} trusted{" "}
              {closest.sample === 1 ? "shot" : "shots"}
              {closest.play != null &&
                closest.play !== closest.carry &&
                ` · Plays ${closest.play} ${unit}`}
              {closest.sample < 10 || closest.confidence < 50 ? " · Building confidence" : ""}
            </p>
            <p className="font-medium text-primary">
              {inRange.length > 1
                ? `Ranges overlap at ${target} ${unit} · ${inRange.map(name).join(", ")}`
                : inRange.length === 1
                  ? `Within the typical range of ${name(inRange[0]!)}.`
                  : "No measured range covers this target."}
            </p>
          </div>
          <CarryZoom
            nearest={nearest}
            target={target}
            min={min}
            max={max}
            unit={unit}
            choose={choose}
          />
          <p className="text-xs leading-5 text-muted-foreground">
            Drag the marker or enter {min}–{max} {unit}. Tap a club to set its carry as the target.
          </p>
          {planYd !== null && (
            <Button asChild variant="outline" className="min-h-11 w-full whitespace-normal">
              <Link prefetch={false} href={`/bag?tab=clubs&targetYd=${planYd}#bag-target-planner`}>
                Plan alternatives for {target} {unit}
              </Link>
            </Button>
          )}
        </div>
        <div className="min-w-0">
          <div className={styles.plot} style={{ "--position": position(target) } as CSSProperties}>
            <div className={styles.axis}>
              <div className="flex justify-between text-xs text-muted-foreground" aria-hidden>
                <span>{min}</span>
                <span>{max}</span>
              </div>
              <input
                type="range"
                disabled={!ready}
                min={min}
                max={max}
                step={1}
                value={target}
                aria-label="Move carry target"
                aria-valuetext={`${target} ${unit}`}
                onChange={(event) => choose(event.currentTarget.valueAsNumber)}
              />
            </div>
            {matches.map((club) => (
              <button
                type="button"
                key={club.id}
                disabled={!ready}
                className={styles.row}
                data-closest={club.id === closest.id}
                data-in-range={club.inside}
                onClick={() => choose(club.carry)}
              >
                <span className="min-w-0 font-semibold">
                  <span className={styles.short}>{club.shortLabel}</span>
                  <span className={styles.full}>{club.label}</span>
                  {club.equipment && (
                    <small className="block font-normal text-muted-foreground">
                      {club.equipment}
                    </small>
                  )}
                </span>
                <span className={styles.track} aria-hidden>
                  {club.range && (
                    <span
                      className={styles.band}
                      style={{
                        left: position(club.range.low),
                        right: `calc(100% - ${position(club.range.high)})`,
                      }}
                    />
                  )}
                  <span className={styles.dot} style={{ left: position(club.carry) }} />
                </span>
                <span className="text-right">
                  <strong>
                    {club.carry} {unit}
                  </strong>
                  <small className="block text-xs">{gapLabel(club.gap)}</small>
                  <span className="sr-only">
                    Set target to {name(club)} carry.{" "}
                    {club.range
                      ? `Typical range ${club.range.low} to ${club.range.high} ${unit}.`
                      : "No range measured."}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              <i className="mr-1 inline-block h-2 w-5 rounded-full bg-primary/50" aria-hidden />{" "}
              Typical range
            </span>
            <span>
              <i className="mr-1 inline-block size-2.5 rounded-full bg-primary" aria-hidden /> Stock
              carry
            </span>
            {closest.range && (
              <span>
                {closest.label} · {closest.range.low}–{closest.range.high} {unit}
              </span>
            )}
          </div>
        </div>
      </div>
    </details>
  );
}
