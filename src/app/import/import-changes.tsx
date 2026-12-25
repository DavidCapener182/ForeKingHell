"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useClientReady } from "@/hooks/use-client-ready";
import type { ImportChange } from "@/lib/import-changes";
import { formatStoredLateralYards, formatStoredYards } from "@/lib/units";

export function ImportChanges({ clubs }: { clubs: ImportChange[] }) {
  const ready = useClientReady();
  const [choice, setChoice] = useState("");
  const selected = clubs.find((c) => c.clubType === choice) ?? clubs[0];
  if (!selected)
    return (
      <p className="text-sm text-muted-foreground">
        A comparable block of full practice shots will start your baseline.
      </p>
    );
  return (
    <div
      className="@container/changes grid min-w-0 gap-3 rounded-2xl border bg-card p-3 text-sm tabular-nums sm:p-5"
      data-import-changes
    >
      {clubs.length > 1 ? (
        <label className="flex min-w-0 items-center justify-between gap-3">
          <span className="font-semibold">Compare club</span>
          <select
            className="min-h-11 min-w-0 rounded-lg border bg-background px-3 text-base"
            disabled={!ready}
            value={selected.clubType}
            onChange={(e) => setChoice(e.currentTarget.value)}
          >
            {clubs.map((club) => (
              <option key={club.clubType} value={club.clubType}>
                {club.label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <strong>{selected.label}</strong>
      )}
      <ClubChange key={selected.clubType} club={selected} />
    </div>
  );
}

// Spread nearby landings vertically without shifting their measured left/right positions.
function landingMarkers(group: ImportChange["current"], limit: number) {
  const offsets = [0, -9, 9, -18, 18];
  const last = offsets.map(() => -Infinity);
  return group.rows
    .flatMap((row) => (row.side === null ? [] : [{ ...row, side: row.side }]))
    .sort((a, b) => a.side - b.side)
    .map((row) => {
      const available = last.findIndex((side) => row.side - side >= limit / 9);
      const lane = available < 0 ? last.indexOf(Math.min(...last)) : available;
      last[lane] = row.side;
      return { ...row, offset: offsets[lane] };
    });
}

function ClubChange({ club }: { club: ImportChange }) {
  const { current, earlier, miss, carry } = club;
  const [open, setOpen] = useState(false);
  const distance = (n: number | null) => formatStoredYards(n, "yards");
  const headline = miss
    ? miss.delta === 0
      ? "Your average miss stayed the same."
      : `Your average miss ${miss.delta < 0 ? "fell" : "rose"} by ${distance(Math.abs(miss.delta))}.`
    : carry
      ? carry.delta === 0
        ? "Your average carry stayed the same."
        : `You carried it ${distance(Math.abs(carry.delta))} ${carry.delta > 0 ? "farther" : "shorter"} on average.`
      : "Building a baseline";
  const sideLimit = Math.max(
    20,
    Math.ceil(
      Math.max(Math.abs(earlier.widest?.side ?? 0), Math.abs(current.widest?.side ?? 0)) / 5,
    ) * 5,
  );
  const pct = (n: number) => `${50 + (n / sideLimit) * 50}%`;
  const groups = [
    ["Earlier", earlier],
    ["Import", current],
  ] as const;
  return (
    <>
      <div role="status">
        <h3 className="text-lg font-semibold leading-snug">{headline}</h3>
        <p className="mt-1 leading-5 text-muted-foreground">
          {earlier.rows.length} earlier · {current.rows.length} in this import. Full practice shots
          with this club type.
        </p>
      </div>
      {!miss && !carry ? (
        <p>
          Repeat this club in a future session. Each measure needs at least three readings in the
          import and five from earlier practice.
        </p>
      ) : (
        <div className="grid min-w-0 items-center gap-3 @min-[39rem]/changes:grid-cols-2">
          {miss ? (
            <figure className="grid min-w-0 gap-3 rounded-xl bg-secondary/60 px-3 py-4 text-xs">
              <figcaption className="font-medium">
                Landings · shaded within 10 yd of the target line
              </figcaption>
              <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 pr-1" aria-hidden>
                {groups.map(([label, group], i) => (
                  <div key={label} className="contents">
                    <strong>{label}</strong>
                    <div className="relative h-12">
                      <span
                        className="absolute inset-y-0 bg-primary/10"
                        style={{ left: pct(-10), right: pct(-10) }}
                      />
                      <span className="absolute inset-y-0 left-1/2 border-l border-dashed border-primary/65" />
                      <span className="absolute inset-x-0 top-1/2 border-t border-foreground/30" />
                      {landingMarkers(group, sideLimit).map((row) => (
                        <span
                          key={row.id}
                          title={`Shot ${row.number ?? "–"} · ${formatStoredLateralYards(row.side, "yards")}`}
                          className={`absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 border border-card ${i ? "rounded-full bg-primary" : "rounded-[2px] bg-muted-foreground"}`}
                          style={{ left: pct(row.side), marginTop: row.offset }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
                <div className="col-start-2 mt-1 flex justify-between text-muted-foreground">
                  <span>{sideLimit} L</span>
                  <span>Target</span>
                  <span>{sideLimit} R</span>
                </div>
              </div>
            </figure>
          ) : (
            <p className="leading-5 text-muted-foreground">
              Too few trusted lateral readings to compare misses. Carry uses its own measured shots.
            </p>
          )}
          <dl className="divide-y rounded-xl border px-3">
            {miss && (
              <>
                <Metric
                  label="Average miss"
                  before={distance(miss.before)}
                  after={distance(miss.now)}
                />
                <Metric
                  label="Inside ±10 yd"
                  before={`${earlier.inside}/${earlier.lateralCount}`}
                  after={`${current.inside}/${current.lateralCount}`}
                />
              </>
            )}
            {carry && (
              <Metric
                label="Average carry"
                before={distance(carry.before)}
                after={distance(carry.now)}
              />
            )}
          </dl>
        </div>
      )}
      {current.widest && Math.abs(current.widest.side) > 0 && (
        <Button
          asChild
          variant="outline"
          className="h-auto min-h-11 w-full whitespace-normal @min-[39rem]/changes:w-fit"
        >
          <Link
            href={`/shots?sessionId=${encodeURIComponent(current.widest.sessionId)}&shotId=${encodeURIComponent(current.widest.id)}`}
            prefetch={false}
          >
            Review widest miss · {formatStoredLateralYards(current.widest.side, "yards")}{" "}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      )}
      <details onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">
          See comparison data
        </summary>
        {open && (
          <div
            className="grid max-h-[52dvh] gap-4 overflow-y-auto overscroll-contain"
            tabIndex={0}
            role="region"
            aria-label="Contributing shots"
          >
            <p className="text-xs leading-5 text-muted-foreground">
              Earlier shots come from previous practice days. Missing readings and lateral values
              under review are omitted from the relevant averages. Markers are separated vertically
              for readability. Dense groups may overlap.
            </p>
            {groups.map(
              ([label, group]) =>
                group.rows.length > 0 && (
                  <table key={label} className="w-full text-right text-xs">
                    <caption className="pb-2 text-left font-semibold">
                      {label} · {group.carryCount} carry · {group.lateralCount} lateral
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col" className="text-left">
                          Shot
                        </th>
                        <th scope="col">Date</th>
                        <th scope="col">Carry</th>
                        <th scope="col">Off line</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map((row, i) => (
                        <tr key={row.id} className="border-b">
                          <th scope="row" className="text-left">
                            <Link
                              prefetch={false}
                              className="inline-flex min-h-11 min-w-11 items-center text-primary underline"
                              href={`/shots?sessionId=${encodeURIComponent(row.sessionId)}&shotId=${encodeURIComponent(row.id)}`}
                            >
                              {row.number == null ? `Row ${i + 1}` : `#${row.number}`}
                            </Link>
                          </th>
                          <td>{row.date}</td>
                          <td>{distance(row.carry)}</td>
                          <td>{formatStoredLateralYards(row.side, "yards")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ),
            )}
          </div>
        )}
      </details>
    </>
  );
}

function Metric({ label, before, after }: { label: string; before: string; after: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-3">
      <dt className="font-medium">{label}</dt>
      <dd className="flex items-center gap-1.5">
        <span className="sr-only">Earlier</span>
        {before}
        <ArrowRight aria-hidden className="size-3.5 text-muted-foreground" />
        <span className="sr-only">This import</span>
        <strong>{after}</strong>
      </dd>
    </div>
  );
}
