"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { formatStoredYards, type DistanceUnitPreference } from "@/lib/units";
import styles from "./spotlight.module.css";

export type CarryClub = { id: string; label: string; carry: number; sampleSize: number };

export function CarryChart({
  clubs,
  units,
}: {
  clubs: CarryClub[];
  units: DistanceUnitPreference;
}) {
  const [mode, setMode] = useState("carry");
  const gaps = mode === "gaps" && clubs.length > 1;
  const rows = gaps ? clubs.slice(1) : clubs;
  const values = rows.map((club, i) => (gaps ? clubs[i].carry - club.carry : club.carry));
  const scale = Math.max(1, ...values);

  return (
    <section aria-labelledby="dashboard-carry" className={styles.chart}>
      <Tabs className="gap-1" value={gaps ? "gaps" : "carry"} onValueChange={setMode}>
        <div className={styles.chartTop}>
          <h2 id="dashboard-carry">Stock carry by club</h2>
          {clubs.length > 1 && (
            <TabsList aria-label="Distance view" className={styles.tabs}>
              <TabsTrigger value="carry">Carry</TabsTrigger>
              <TabsTrigger value="gaps">Gaps</TabsTrigger>
            </TabsList>
          )}
        </div>
        {clubs.length ? (
          <TabsContent value={gaps ? "gaps" : "carry"} key={gaps ? "gaps" : "carry"}>
            <p className={styles.legend}>
              {gaps
                ? "Median carry difference between adjacent clubs"
                : "Median full-swing carry · longest clubs"}
            </p>
            <ul
              className={styles.rows}
              data-gaps={gaps}
              style={gaps ? { minHeight: `${clubs.length * 2.75}rem` } : undefined}
            >
              {rows.map((club, i) => {
                const label = gaps ? clubs[i].label + " – " + club.label : club.label;
                const value = formatStoredYards(values[i], units);
                return (
                  <li key={club.id}>
                    <Link
                      href={gaps ? "/bag" : `/bag/${club.id}/analytics`}
                      aria-label={
                        gaps
                          ? `${label}, ${value} gap. Open bag`
                          : `${label}, ${value}, ${club.sampleSize} stock ${club.sampleSize === 1 ? "shot" : "shots"}. Open club analytics`
                      }
                    >
                      <span>{label}</span>
                      <span className={styles.track} aria-hidden>
                        <span
                          style={{
                            width: `${(100 * values[i]) / scale}%`,
                          }}
                        />
                      </span>
                      <strong>{value}</strong>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </TabsContent>
        ) : (
          <p className={styles.legend}>Import full swings to see your club distances.</p>
        )}
      </Tabs>
      <Link href="/bag" className={styles.bag}>
        Full bag <ArrowUpRight size={16} aria-hidden />
      </Link>
    </section>
  );
}
