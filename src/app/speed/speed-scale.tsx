import Link from "next/link";
import { Plus, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatSpeed } from "@/lib/speed-training";
import type { ClubSpeedRow } from "@/lib/speed-training-data";
import styles from "./speed-scale.module.css";

type Target = { value: number | null; source: "saved" | "system" | "fallback" | "none" };

export function SpeedBaseline({ row, target }: { row: ClubSpeedRow | null; target: Target }) {
  const club = row?.clubId ? row.clubLabel.split(" - ")[0] : "your implement";
  const query = row?.clubId ? "&club=" + encodeURIComponent(row.clubId) : "";
  const shot = row?.shotLast20AvgMph ?? null;
  const training = row?.trainingAvgMph ?? null;
  const measured = shot !== null || training !== null;
  const log = (
    <Button asChild className="min-h-11 whitespace-normal">
      <Link prefetch={false} href={"/speed?tab=log" + query}>
        <Plus aria-hidden />
        Log speed session
      </Link>
    </Button>
  );
  if (!measured)
    return (
      <section className={styles.start} data-speed-first aria-label="First speed session">
        <div className={styles.guide}>
          <p className={styles.kicker}>Build your baseline</p>
          <h2>{row?.clubId ? club + " · First readings" : "Record your first swings"}</h2>
          <ol>
            <li>Choose the club and side you used.</li>
            <li>Log no-ball swing speeds in mph. Enter warm-ups separately.</li>
            <li>Save the session to see your average.</li>
          </ol>
          <div className={styles.actions}>
            {log}
            <Link prefetch={false} href="/import" className={styles.import}>
              Import shots with a ball <ArrowUpRight aria-hidden className="size-4" />
            </Link>
          </div>
        </div>
        <div className={styles.bay} aria-hidden />
      </section>
    );
  const readings = [shot, training, row?.shotPbMph, row?.trainingPbMph, target.value].filter(
    (n): n is number => typeof n === "number" && Number.isFinite(n),
  );
  const min = Math.max(0, Math.floor((Math.min(...readings) - 5) / 5) * 5);
  const max = Math.ceil((Math.max(...readings) + 5) / 5) * 5;
  const shared = { min, max, target, query };
  return (
    <section className={styles.measured} data-speed-measured>
      <div className={styles.head}>
        <h2 className="text-xl font-semibold tracking-tight">
          {row?.clubLabel === "Unassigned speed sessions" ? row.clubLabel : club} · Club speed
        </h2>
        {log}
      </div>
      {shot !== null && row && (
        <Scale
          {...shared}
          label="With ball"
          current={shot}
          pb={row.shotPbMph}
          caption={`Average of ${Math.min(row.shotSampleSize, 20)} recent measured ${row.shotSampleSize === 1 ? "shot" : "shots"}`}
        />
      )}
      {training !== null && row && (
        <Scale
          {...shared}
          label="No-ball training"
          current={training}
          pb={row.trainingPbMph}
          caption="Latest session average"
        />
      )}
      {shot === null && (
        <Link className={styles.import} href="/import" prefetch={false}>
          Add with-ball evidence <ArrowUpRight aria-hidden className="size-4" />
        </Link>
      )}
      {training === null && (
        <p className="text-sm text-muted-foreground">
          Log a no-ball session to compare training speed with your shots.
        </p>
      )}
    </section>
  );
}

function Scale({
  label,
  caption,
  current,
  pb,
  target,
  min,
  max,
  query,
}: {
  label: string;
  caption: string;
  current: number;
  pb: number | null;
  target: Target;
  min: number;
  max: number;
  query: string;
}) {
  const position = (value: number) => (100 * (value - min)) / (max - min) + "%";
  const goalLabel = target.source === "saved" ? "Saved target" : "Suggested target";
  return (
    <div className={styles.gauge} data-speed-scale={label}>
      <div className={styles.main}>
        <h3>{label}</h3>
        <strong>
          {current.toFixed(1)} <small>mph</small>
        </strong>
        <p>{caption}</p>
      </div>
      <div className={styles.readout}>
        <div className={styles.rail} aria-hidden>
          <span className={styles.fill} style={{ width: position(current) }} />
          <i className={styles.current} style={{ left: position(current) }} />
          {pb !== null && <i className={styles.best} style={{ left: position(pb) }} />}
          {target.value !== null && (
            <i className={styles.target} style={{ left: position(target.value) }} />
          )}
        </div>
        <div aria-hidden className={styles.range}>
          <span>{min} mph</span>
          <span>{max} mph</span>
        </div>
        <div className={styles.legend}>
          <span>
            <i className={styles.current} />
            Current
          </span>
          {pb !== null ? (
            <span>
              <i className={styles.best} />
              Verified PB · {formatSpeed(pb)}
            </span>
          ) : (
            <span>PB needs repeat readings</span>
          )}
          <Link prefetch={false} href={"/speed?tab=goals" + query}>
            {target.value !== null ? (
              <>
                <i className={styles.target} />
                {goalLabel} · {formatSpeed(target.value)}
              </>
            ) : (
              "Set a target"
            )}
          </Link>
        </div>
      </div>
    </div>
  );
}
