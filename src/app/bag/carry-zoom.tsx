import { useClientReady } from "@/hooks/use-client-ready";
import { Minus, Plus } from "lucide-react";
import { carryWindow, type matchStockCarries } from "@/lib/bag-target-ladder";
import styles from "./carry-zoom.module.css";

export function CarryZoom({
  nearest,
  target,
  min,
  max,
  unit,
  choose,
}: {
  nearest: ReturnType<typeof matchStockCarries>["nearest"];
  target: number;
  min: number;
  max: number;
  unit: string;
  choose: (distance: number) => void;
}) {
  const ready = useClientReady();
  if (nearest.length < 2) return null;
  const view = carryWindow(nearest, target);
  const percent = (delta: number) => (100 * delta) / (view.max - view.min) + "%";
  const position = (n: number) => percent(n - view.min);
  const distance = (n: number) => Number(n.toFixed(1)) + " " + unit;
  return (
    <section className={styles.zoom} aria-label="Two closest carries" data-carry-zoom>
      <div className={styles.bar}>
        <strong className={styles.title}>Closest two</strong>
        <div className={styles.adjust}>
          <button
            type="button"
            disabled={!ready || target <= min}
            onClick={() => choose(Math.max(target - 1, min))}
            aria-label={"One " + (unit === "m" ? "metre" : "yard") + " shorter"}
          >
            <Minus size={16} aria-hidden />
          </button>
          <b>{distance(target)}</b>
          <button
            type="button"
            disabled={!ready || target >= max}
            onClick={() => choose(Math.min(target + 1, max))}
            aria-label={"One " + (unit === "m" ? "metre" : "yard") + " longer"}
          >
            <Plus size={16} aria-hidden />
          </button>
        </div>
      </div>
      <div className={styles.scale} aria-hidden>
        <span>{view.min}</span>
        <span>{(view.min + view.max) / 2}</span>
        <span>{view.max}</span>
      </div>
      {view.rows.map((club, i) => (
        <div key={club.id} className={styles.row} data-second={i === 1} data-in-range={club.inside}>
          <div className={styles.bar}>
            <strong>{[club.label, club.equipment].filter(Boolean).join(" · ")}</strong>
            <b>
              {club.gap === 0
                ? "On target"
                : distance(Math.abs(club.gap)) + (club.gap > 0 ? " long" : " short")}
            </b>
          </div>
          <div className={styles.lane} aria-hidden>
            {club.range && (
              <span
                className={styles.band}
                style={{
                  left: position(club.range.low),
                  width: percent(club.range.high - club.range.low),
                }}
              />
            )}
            <i className={styles.mark} style={{ left: position(target) }} />
            <i className={styles.dot} style={{ left: position(club.carry) }} />
          </div>
          <div className={styles.bar}>
            <span>{distance(club.carry)} carry</span>
            <span>
              {club.range ? club.range.low + "–" + distance(club.range.high) : "Range unavailable"}
            </span>
          </div>
        </div>
      ))}
      {nearest.every((c) => c.inside) && <p>Both typical ranges cover this target.</p>}
    </section>
  );
}
