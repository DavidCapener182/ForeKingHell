"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Pin, PinOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  swingAxes,
  swingDifference,
  swingMeasures,
  type ComparisonSwing,
} from "@/lib/swing-comparison";
import {
  distanceUnitLabel,
  formatStoredApexFeet,
  formatStoredLateralYards,
  formatStoredYards,
  yardsToDisplay,
  type DistanceUnitPreference,
} from "@/lib/units";

export function useSwingPin<T extends ComparisonSwing>(shots: readonly T[]) {
  const [pinId, setPinId] = useState<string | null>(null);
  const pinned = pinId ? shots.find((s) => s.id === pinId) : undefined;
  // A filtered-out or deleted pin must not reappear if the filters are removed.
  if (pinId && !pinned) setPinId(null);
  return { pinned, setPinId };
}

export function PinnedSwing({ shot, onClear }: { shot: ComparisonSwing; onClear: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border bg-secondary px-3 text-sm">
      <span>
        <Pin className="mr-1 inline size-4" aria-hidden />
        Pinned · {shot.clubLabel} {shot.shotNumber !== null && `#${shot.shotNumber}`}
      </span>
      <Button type="button" variant="ghost" className="min-h-11 shrink-0" onClick={onClear}>
        Unpin
      </Button>
    </div>
  );
}

export function SwingNavigator<T extends ComparisonSwing>({
  shots,
  current,
  pinned,
  setPinId,
  onSelect,
}: {
  shots: readonly T[];
  current: T;
  pinned?: T;
  setPinId: (id: string | null) => void;
  onSelect: (shot: T) => void;
}) {
  const index = shots.findIndex((shot) => shot.id === current.id);
  const axes = useMemo(() => swingAxes(shots), [shots]);
  if (index < 0 || shots.length < 2) return null;
  const comparing = pinned && pinned.id !== current.id;
  return (
    <section aria-label="Compare swings" className="@container/swing grid min-w-0 gap-2">
      <div className="grid grid-cols-[1fr_auto_1fr] gap-1.5">
        <Button
          type="button"
          className="min-h-11 min-w-0 px-1"
          variant="outline"
          aria-label="Previous swing"
          disabled={index === 0}
          onClick={() => onSelect(shots[index - 1]!)}
        >
          <ArrowLeft aria-hidden />
          <span className="hidden @min-[19rem]/swing:inline">Previous</span>
        </Button>
        <Button
          type="button"
          variant={pinned ? "secondary" : "outline"}
          className="min-h-11 px-3"
          onClick={() => setPinId(pinned ? null : current.id)}
          aria-pressed={!!pinned}
        >
          {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
          {pinned ? "Unpin" : "Pin swing"}
        </Button>
        <Button
          type="button"
          className="min-h-11 min-w-0 px-1"
          variant="outline"
          aria-label="Next swing"
          disabled={index === shots.length - 1}
          onClick={() => onSelect(shots[index + 1]!)}
        >
          <span className="hidden @min-[19rem]/swing:inline">Next</span>
          <ArrowRight aria-hidden />
        </Button>
      </div>
      <p className="text-xs leading-5 text-muted-foreground" role="status">
        <span className="sr-only">
          {current.clubLabel} shot {current.shotNumber}.{" "}
        </span>
        Swing {index + 1} of {shots.length} ·{" "}
        {comparing
          ? `Pinned ${pinned.clubLabel} ${pinned.shotNumber == null ? "" : "#" + pinned.shotNumber}`
          : pinned
            ? "Pinned. Choose another swing."
            : "Pin to compare two swings."}
      </p>
      {pinned && comparing && <SwingComparison current={current} reference={pinned} axes={axes} />}
    </section>
  );
}

export function SwingComparison({
  current,
  reference,
  axes = swingAxes([current, reference]),
  unit = "yards",
  recordMetric,
}: {
  current: ComparisonSwing;
  reference: ComparisonSwing;
  axes?: ReturnType<typeof swingAxes>;
  unit?: DistanceUnitPreference;
  recordMetric?: "carry" | "total";
}) {
  const pair = [current, reference].map((shot) => ({ shot, ...swingMeasures(shot) }));
  const showLanding = pair.some((point) => point.landing);
  const showFlight = pair.some((point) => point.flight);
  const [mode, setMode] = useState<"flight" | "landing">(
    pair.every((p) => p.flight) || !pair.every((p) => p.landing) ? "flight" : "landing",
  );
  const view =
    mode === "flight" && !showFlight
      ? "landing"
      : mode === "landing" && !showLanding
        ? "flight"
        : mode;
  const delta = swingDifference(current, reference, unit, view);
  const colors = ["var(--ios-link, var(--primary))", "var(--swing-gold)"];
  const sign = (value: number) => formatStoredYards(value, unit, 0);
  const mark = (i: number, x: number, y: number) =>
    i === 0 ? (
      <circle cx={x} cy={y} r="5" stroke="var(--card)" strokeWidth="1.5" fill={colors[0]} />
    ) : (
      <rect
        x={x - 7}
        y={y - 7}
        width="14"
        height="14"
        rx="2"
        fill="none"
        stroke={colors[1]}
        strokeWidth="2.5"
      />
    );
  return (
    <div
      data-swing-comparison
      className="@container/pair grid min-w-0 gap-2 text-xs tabular-nums [--swing-gold:#a45908] dark:[--swing-gold:#ffcc75]"
    >
      {(showLanding || showFlight) && (
        <>
          <div
            role="group"
            aria-label="Compare swings by view"
            className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1"
          >
            {(["flight", "landing"] as const).map((value) => (
              <Button
                key={value}
                type="button"
                variant={value === view ? "default" : "ghost"}
                className="min-h-11 rounded-lg"
                disabled={value === "flight" ? !showFlight : !showLanding}
                aria-pressed={view === value}
                onClick={() => setMode(value)}
              >
                {value === "flight" ? "Flight" : "Landing"}
              </Button>
            ))}
          </div>
          <div className="overflow-hidden rounded-xl border bg-secondary/30" data-swing-view={view}>
            {view === "flight" ? (
              <svg
                viewBox="0 0 360 182"
                className="block max-h-80 w-full"
                role="img"
                aria-label="Illustrative flights using each recorded carry and apex. The dashed arc shows the reference swing."
              >
                <text x="12" y="19" fontSize="13" fontWeight="600" fill="currentColor">
                  Illustrative flight
                </text>
                <text x="348" y="19" fontSize="13" textAnchor="end" fill="currentColor">
                  Dashed = {recordMetric ? "prior" : "pin"}
                </text>
                <g fill="var(--ios-link, var(--primary))">
                  <path
                    opacity=".05"
                    d="M0 108Q42 82 85 104T187 109Q220 79 288 104T360 95V182H0Z"
                  />
                  <path opacity=".08" d="M0 120Q68 102 104 124T216 115Q269 90 360 117V182H0Z" />
                  <path opacity=".11" d="M0 141Q92 130 165 142T360 137V182H0Z" />
                </g>
                <path d="M15 150H345" stroke="currentColor" strokeOpacity=".3" />
                <text x="14" y="174" fontSize="12" fill="currentColor">
                  Tee
                </text>
                <text x="346" y="174" fontSize="12" fill="currentColor" textAnchor="end">
                  {sign(axes.high)}
                </text>
                {pair.map(({ flight, shot }, i) => {
                  if (!flight) return null;
                  const dx = (326 * flight.carry) / axes.high,
                    dy = (110 * flight.apex) / axes.apex;
                  return (
                    <g key={shot.id}>
                      <path
                        d={`M17 150q${dx / 2} ${-2 * dy} ${dx} 0`}
                        stroke={colors[i]}
                        strokeWidth="3"
                        strokeDasharray={i ? "7 6" : undefined}
                        fill="none"
                        strokeLinecap="round"
                      />
                      {mark(i, 17 + dx / 2, 150 - dy)}
                      {mark(i, 17 + dx, 150)}
                    </g>
                  );
                })}
              </svg>
            ) : (
              <svg
                viewBox="0 0 360 182"
                className="block max-h-80 w-full"
                role="img"
                aria-label="Measured carry and distance either side of the target line. The square shows the reference swing."
              >
                <g fill="currentColor" fontSize="13">
                  <text x="10" y="19" fontWeight="600">
                    Carry · {distanceUnitLabel(unit)}
                  </text>
                  <text x="191" y="19" textAnchor="middle">
                    Target
                  </text>
                  <text x="34" y="43" textAnchor="end">
                    {Math.round(yardsToDisplay(axes.high, unit))}
                  </text>
                  <text x="34" y="144" textAnchor="end">
                    {Math.round(yardsToDisplay(axes.low, unit))}
                  </text>
                  <text x="40" y="172">
                    {sign(axes.side)} L
                  </text>
                  <text x="344" y="172" textAnchor="end">
                    {sign(axes.side)} R
                  </text>
                </g>
                <path
                  d="M42 39H340M42 89.5H340M42 140H340"
                  stroke="currentColor"
                  strokeOpacity=".26"
                  strokeDasharray="4 4"
                />
                <path
                  d="M191 26V155"
                  stroke="currentColor"
                  strokeOpacity=".64"
                  strokeDasharray="4 3"
                />
                {pair.map(({ landing, shot }, i) => {
                  if (!landing) return null;
                  const x = 191 + (landing.side / axes.side) * 149;
                  const y = 140 - (101 * (landing.carry - axes.low)) / (axes.high - axes.low);
                  return (
                    <g key={shot.id}>
                      <line
                        x1="191"
                        y1={y}
                        x2={x}
                        y2={y}
                        stroke={colors[i]}
                        strokeDasharray={i ? "4 3" : undefined}
                        strokeWidth="1.8"
                      />
                      {mark(i, x, y)}
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </>
      )}
      <table className="w-full text-right @min-[20rem]/pair:text-sm [&_td]:py-2 [&_th]:py-1">
        <caption className="sr-only">
          Selected and {recordMetric ? "previous record" : "pinned"} swing measurements
        </caption>
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className="text-left">
              Swing
            </th>
            <th scope="col">Carry</th>
            {recordMetric === "total" && <th scope="col">Total</th>}
            <th scope="col">Off line</th>
            <th scope="col">Apex</th>
          </tr>
        </thead>
        <tbody>
          {pair.map(({ shot, carry, side, apex }, i) => (
            <tr key={shot.id} className="border-t">
              <th scope="row" className="text-left">
                <span
                  className={
                    i
                      ? "mr-1 inline-block size-2.5 rounded-[2px] border-2 border-[var(--swing-gold)]"
                      : "mr-1 inline-block size-2.5 rounded-full bg-primary"
                  }
                  aria-hidden
                />
                {recordMetric ? (i ? "Prior" : "Best") : i ? "Pin" : "Shot"} {shot.shotNumber}
              </th>
              <td>{formatStoredYards(carry, unit)}</td>
              {recordMetric === "total" && <td>{formatStoredYards(shot.totalYd, unit)}</td>}
              <td>{formatStoredLateralYards(side, unit)}</td>
              <td>{formatStoredApexFeet(apex, unit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {delta && (
        <p
          className="rounded-lg bg-muted px-3 py-2 text-sm font-semibold leading-5 text-primary"
          role="status"
        >
          {delta}
        </p>
      )}
      {pair.some((p) => !p.flight || !p.landing) && (
        <p className="leading-5 text-muted-foreground">
          Only measured values are shown.
          {pair.some(({ shot }) => shot.alignmentFlagged) &&
            " Lateral data under review is omitted."}
        </p>
      )}
    </div>
  );
}
