import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
  deterministicShotSample,
  summarizeShotPattern,
  type ShotPatternPoint,
} from "@/lib/shot-pattern-chart-data";
import styles from "./today-companion.module.css";

// The summary and the detailed chart use the same unfiltered, alignment-checked landings.
export function ShotSummary({ points, href }: { points: ShotPatternPoint[]; href: string }) {
  const target = 10;
  const { sampleSize, insideCorridor, medianSideYd } = summarizeShotPattern(points, target);
  if (!points.length) return null;
  const landings = points.filter(
    (p): p is ShotPatternPoint & { carryYd: number; sideCarryYd: number } =>
      !p.alignmentFlagged && p.carryYd !== null && p.carryYd >= 0 && p.sideCarryYd !== null,
  );
  const sample = deterministicShotSample(landings, 96);
  const extent = landings.reduce((v, p) => Math.max(v, Math.abs(p.sideCarryYd)), 24);
  const longest = landings.reduce((v, p) => Math.max(v, p.carryYd), 1);
  const unit = 62 / extent;
  const offset = Math.round(Math.abs(medianSideYd ?? 0));
  return (
    <Link href={href} prefetch={false} id="today-shot-patterns" className={styles.spread}>
      <div className={styles.spreadText}>
        <h2>
          Shot pattern <ArrowUpRight aria-hidden size={17} />
        </h2>
        {sampleSize > 0 ? (
          <>
            <strong>
              {Math.round((insideCorridor / sampleSize) * 100)}
              <span>%</span>
            </strong>
            <span>
              {insideCorridor} of {sampleSize} within ±{target} yd
            </span>
            <small>
              {offset > 0 && medianSideYd !== null
                ? `Median ${offset} yd ${medianSideYd < 0 ? "left" : "right"}`
                : "Median on target"}
            </small>
          </>
        ) : (
          <span>See available shot data</span>
        )}
      </div>
      {sampleSize > 0 ? (
        <svg viewBox="0 0 144 116" aria-hidden="true" focusable="false">
          <rect
            x={72 - unit * target}
            width={unit * target * 2}
            y="1"
            height="114"
            rx="4"
            fill="currentColor"
            opacity=".11"
          />
          <path
            d={`M${72 - target * unit} 2v112 M${72 + target * unit} 2v112`}
            stroke="currentColor"
            opacity=".57"
            strokeDasharray="3 4"
          />
          <path d="M72 0v116" stroke="currentColor" opacity=".75" />
          {sample.points.map((p) => (
            <circle
              key={p.id}
              cx={72 + unit * p.sideCarryYd}
              cy={108 - (99 * p.carryYd) / longest}
              r={sampleSize < 22 ? 3.6 : 2.7}
              fill={Math.abs(p.sideCarryYd) <= target ? "currentColor" : "var(--miss)"}
              stroke="var(--surface)"
              strokeWidth=".9"
            />
          ))}
        </svg>
      ) : null}
      {sample.downsampled ? <small>Preview shows {sample.points.length} landings</small> : null}
    </Link>
  );
}
