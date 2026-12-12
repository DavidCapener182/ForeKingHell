"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { flightGeometry, type FlightProfile } from "@/lib/shot-flight";
import { FlightTrace } from "./flight-trace";
import styles from "./shot-flight.module.css";

const number = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

export function ShotFlight({
  profile,
  highlight = false,
}: {
  profile: FlightProfile;
  highlight?: boolean;
}) {
  const [replay, setReplay] = useState(0);
  const { landing, centre, apex, path } = flightGeometry(profile);
  return (
    <figure className={styles.profile} data-shot-flight>
      <figcaption>
        <span>{profile.club}</span>
        <small>{highlight ? "Longest carry · " : ""}Illustrative flight</small>
      </figcaption>
      <button type="button" aria-label="Replay shot flight" onClick={() => setReplay((n) => n + 1)}>
        <RotateCcw size={16} aria-hidden />
      </button>
      <svg aria-hidden="true" viewBox="0 0 320 108" preserveAspectRatio="none">
        <path
          d={`M10 96H310 M${centre} ${apex}V96`}
          stroke="white"
          strokeOpacity=".6"
          strokeDasharray="3 4"
        />
        <circle cx="10" cy="96" r="3.5" fill="white" />
        <circle cx={landing} cy="96" r="7.5" fill="none" stroke="currentColor" />
        <FlightTrace key={`${replay}:${path}`} path={path} />
      </svg>
      <div className={styles.values}>
        <span>{number.format(profile.carryYd)} yd carry</span>
        <span>{number.format(profile.apexFt)} ft apex</span>
      </div>
    </figure>
  );
}
