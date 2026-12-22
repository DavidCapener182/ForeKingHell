"use client";

import { useState } from "react";
import { ArrowUp, Play, X } from "lucide-react";
import { ShotFlight } from "@/components/visuals/shot-flight";
import type { FlightProfile } from "@/lib/shot-flight";
import Image from "next/image";
import styles from "./mobile-companion.module.css";

const number = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

export function TodayPracticePhoto({ flight }: { flight?: FlightProfile | null }) {
  const [showFlight, setShowFlight] = useState(false);
  if (!flight) {
    return (
      <div aria-hidden="true" className={styles.rangePhoto}>
        <Image
          alt=""
          src="/assets/landing/practice-range.avif"
          fill
          sizes="100vw"
          loading="eager"
          className="object-cover object-[21%_32%]"
        />
      </div>
    );
  }
  return (
    <div className={styles.shotScene} data-today-highlight>
      <Image
        src="/assets/companion/last-light.avif"
        alt=""
        fill
        loading="eager"
        fetchPriority="high"
        sizes="100vw"
        className={styles.sunset}
      />
      <div className={styles.score}>
        <p className={styles.shotLabel}>Longest carry</p>
        <p className={styles.scoreNumber}>
          {number.format(flight.carryYd)} <span>yd</span>
        </p>
        <p className={styles.shotClub}>{flight.club}</p>
        <p className={styles.shotApex}>
          <ArrowUp size={14} aria-hidden />
          {number.format(flight.apexFt)} ft apex
        </p>
      </div>
      <button
        type="button"
        className={styles.flightToggle}
        aria-expanded={showFlight}
        onClick={() => setShowFlight((open) => !open)}
      >
        {showFlight ? (
          <>
            <X size={16} aria-hidden />
            Close flight
          </>
        ) : (
          <>
            <Play size={13} fill="currentColor" aria-hidden />
            View flight
          </>
        )}
      </button>
      {showFlight ? (
        <div className={styles.flightOverlay}>
          <ShotFlight profile={flight} highlight />
        </div>
      ) : null}
    </div>
  );
}
