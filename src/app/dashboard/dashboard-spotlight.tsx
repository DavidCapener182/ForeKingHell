import Link from "next/link";
import { ArrowRight, Flag, Target } from "lucide-react";
import { CarryChart, type CarryClub } from "./carry-chart";
import type { DistanceUnitPreference } from "@/lib/units";
import styles from "./spotlight.module.css";

type SpotlightProps = {
  round: boolean;
  label: string;
  title: string;
  detail: string;
  href: string;
  action: string;
  clubs: CarryClub[];
  units: DistanceUnitPreference;
};

export function DashboardSpotlight({
  round,
  label,
  title,
  detail,
  href,
  action,
  clubs,
  units,
}: SpotlightProps) {
  const Icon = round ? Flag : Target;
  return (
    <div className={styles.pair}>
      <section aria-labelledby="dashboard-focus" className={styles.focus} data-round={round}>
        <p className={styles.label}>
          <Icon size={18} aria-hidden />
          {label}
        </p>
        <h2 id="dashboard-focus">{title}</h2>
        <p className={styles.detail}>{detail}</p>
        <Link href={href} className={styles.cta}>
          {action}
          <ArrowRight size={18} aria-hidden />
        </Link>
      </section>
      <CarryChart clubs={clubs} units={units} />
    </div>
  );
}
