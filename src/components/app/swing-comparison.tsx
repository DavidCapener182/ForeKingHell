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
  const delta = swingDifference(current, reference, unit);
  const sign = (value: number) => formatStoredYards(value, unit, 0);
  const left = 38,
    right = 302,
    middle = (left + right) / 2;
  const colors = ["var(--primary)", "var(--swing-gold)"];
  return (
    <div
      data-swing-comparison
      className="@container/pair grid min-w-0 gap-2 text-xs tabular-nums [--swing-gold:#a45908] dark:[--swing-gold:#ffcc75]"
    >
      {(showLanding || showFlight) && (
        <div className="grid overflow-hidden rounded-xl border bg-secondary/40 @min-[33rem]/pair:grid-cols-2">
          {showLanding && (
            <svg
              viewBox="0 0 320 125"
              className="w-full text-[12px] text-foreground @max-[17rem]/pair:text-[14px]"
              aria-hidden="true"
            >
              <text x="12" y="17" fill="currentColor" fontWeight="600">
                Carry · {distanceUnitLabel(unit)}
              </text>
              <text x={middle} y="17" textAnchor="middle" fill="currentColor">
                Target
              </text>
              <path
                d={`M${left} 32H${right}M${left} 91H${right}`}
                stroke="currentColor"
                strokeOpacity=".22"
                strokeDasharray="4 3"
              />
              <path
                d={`M${middle} 23V101`}
                stroke="currentColor"
                strokeOpacity=".6"
                strokeDasharray="3 3"
              />
              <g fill="currentColor">
                <text x="31" y="36" textAnchor="end">
                  {Math.round(yardsToDisplay(axes.high, unit))}
                </text>
                <text x="31" y="95" textAnchor="end">
                  {Math.round(yardsToDisplay(axes.low, unit))}
                </text>
                <text x={left} y="116">
                  {sign(axes.side)} L
                </text>
                <text x={right} y="116" textAnchor="end">
                  {sign(axes.side)} R
                </text>
              </g>
              {pair.map(({ landing, shot }, i) => {
                if (!landing) return null;
                const x = middle + (landing.side / axes.side) * (right - middle);
                const y = 91 - ((landing.carry - axes.low) / (axes.high - axes.low)) * 59;
                return i === 0 ? (
                  <circle
                    key={shot.id}
                    cx={x}
                    cy={y}
                    r="6"
                    fill={colors[i]}
                    stroke="var(--card)"
                    strokeWidth="1.5"
                  />
                ) : (
                  <rect
                    key={shot.id}
                    x={x - 8}
                    y={y - 8}
                    width="16"
                    height="16"
                    rx="3"
                    fill={colors[i]}
                    fillOpacity=".2"
                    stroke={colors[i]}
                    strokeWidth="2.5"
                  />
                );
              })}
            </svg>
          )}
          {showFlight && (
            <svg
              viewBox="0 0 320 94"
              className="w-full self-end text-[12px] text-foreground @max-[17rem]/pair:text-[14px]"
              aria-hidden="true"
            >
              <text x="12" y="16" fill="currentColor" fontWeight="600">
                Illustrative flight
              </text>
              <text x="308" y="16" textAnchor="end" fill="currentColor">
                Dashed = {recordMetric ? "previous" : "pin"}
              </text>
              <path d="M12 82H308" stroke="currentColor" strokeOpacity=".25" />
              {pair.map(({ flight, shot }, i) => {
                if (!flight) return null;
                const dx = (flight.carry / axes.high) * 292;
                const dy = (flight.apex / axes.apex) * 54;
                return (
                  <path
                    key={shot.id}
                    d={`M14 82q${dx / 2} ${-2 * dy} ${dx} 0`}
                    fill="none"
                    stroke={colors[i]}
                    strokeWidth="3"
                    strokeDasharray={i === 1 ? "6 4" : undefined}
                  />
                );
              })}
            </svg>
          )}
        </div>
      )}
      <table className="w-full text-right [&_td]:py-2 [&_th]:py-1">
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
        <p className="font-semibold leading-5 text-primary" role="status">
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
