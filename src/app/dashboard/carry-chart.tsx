"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import styles from "./spotlight.module.css";

export type CarryClub = { id: string; label: string; carry: number; sampleSize: number };
const yards = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

export function CarryChart({ clubs }: { clubs: CarryClub[] }) {
  const [mode, setMode] = useState("carry");
  const gaps = mode === "gaps" && clubs.length > 1;
  const rows = gaps ? clubs.slice(1) : clubs;
  const values = rows.map((club, i) => (gaps ? clubs[i].carry - club.carry : club.carry));
  const scale = Math.max(1, ...values);

  return (
    <section aria-labelledby="dashboard-carry" className={styles.chart}>
      <Tabs value={gaps ? "gaps" : "carry"} onValueChange={setMode}>
        <div className={styles.chartTop}>
          <h2 id="dashboard-carry">Stock carry by club</h2>
          {clubs.length > 1 && (
            <TabsList aria-label="Distance view" className="min-h-[52px]">
              <TabsTrigger value="carry">Carry</TabsTrigger>
              <TabsTrigger value="gaps">Gaps</TabsTrigger>
            </TabsList>
          )}
        </div>
        {clubs.length ? (
          <TabsContent value={gaps ? "gaps" : "carry"} key={gaps ? "gaps" : "carry"}>
            <p className={styles.legend}>
              {gaps
                ? "Difference in median carry between each pair"
                : "Median full-swing carry · longest measured clubs"}
            </p>
            <ul
              className={styles.rows}
              data-gaps={gaps}
              style={{ minHeight: `${clubs.length * 2.75}rem` }}
            >
              {rows.map((club, i) => {
                const label = gaps ? clubs[i].label + " – " + club.label : club.label;
                const value = yards.format(values[i]);
                return (
                  <li key={club.id}>
                    <Link
                      href={gaps ? "/bag" : `/bag/${club.id}/analytics`}
                      aria-label={
                        gaps
                          ? `${label}, ${value} yard gap. Open bag`
                          : `${label}, ${value} yards, ${club.sampleSize} stock shots. Open club analytics`
                      }
                    >
                      <span>{label}</span>
                      <span className={styles.track} aria-hidden>
                        <span
                          style={{
                            width: `${(100 * values[i]) / scale}%`,
                            animationDelay: `${i * 65}ms`,
                          }}
                        />
                      </span>
                      <strong>
                        {value} <small>yd</small>
                      </strong>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </TabsContent>
        ) : (
          <p className={styles.legend}>
            Import full swings to see your club distances. <Link href="/import">Import shots</Link>
          </p>
        )}
      </Tabs>
      <Link href="/bag" className={styles.bag}>
        Full bag <ArrowUpRight size={16} aria-hidden />
      </Link>
    </section>
  );
}
