import { useId } from "react";
import type { AchievementTier } from "@/lib/achievements/types";
import styles from "./trophy-cabinet.module.css";

const finishes = {
  bronze: ["#582713", "#ab5732", "#e99560", "#ffe9cf"],
  silver: ["#334045", "#859197", "#c9d3d9", "#ffffff"],
  gold: ["#633307", "#ba751e", "#ffcd52", "#fffbd8"],
  platinum: ["#193b56", "#7094b0", "#bfe8ff", "#fcffff"],
  diamond: ["#063c32", "#188c71", "#66e4b2", "#f5fff1"],
  hidden: ["#384044", "#888d8f", "#a2a8aa", "#eff3f5"],
};

const profiles = {
  bronze: "M21 22H99L94 35Q90 51 60 60Q30 51 26 35Z",
  silver: "M25 18H95L91 38Q88 55 60 62Q32 55 29 38Z",
  gold: "M26 13H94Q88 20 89 30Q90 55 60 63Q30 55 31 30Q32 20 26 13",
  platinum: "M31 11H89L81 46L60 65L39 46Z",
  diamond: "M29 11H91L86 25L89 37L78 51L60 65L42 51L31 37L34 25Z",
  hidden: "M29 16H91Q90 55 60 63Q30 55 29 16",
};

// The metal is picked by tier. The pin and pedestal make the silhouette
// readable even when a trophy is shown in its unearned state.
export function TrophyCup({ tier }: { tier: AchievementTier }) {
  const prefix = useId();
  const [shade, mid, light, glint] = finishes[tier];
  const metal = `url(#${prefix}-metal)`;
  const lip = `url(#${prefix}-lip)`;
  const y = { bronze: 22, silver: 18, gold: 13, platinum: 11, diamond: 11, hidden: 16 }[tier];
  const inset = { bronze: 21, silver: 25, gold: 26, platinum: 31, diamond: 29, hidden: 29 }[tier];
  const master = tier === "diamond";
  const edge = master ? "#efcb7d" : light;
  return (
    <svg className={styles.cup} viewBox="0 0 120 108" aria-hidden="true">
      <defs>
        <linearGradient id={prefix + "-metal"}>
          {[shade, mid, light, glint, light, mid, shade, mid, glint, mid, shade].map((color, i) => (
            <stop
              key={i}
              offset={[0, 0.08, 0.16, 0.24, 0.34, 0.54, 0.68, 0.79, 0.89, 0.94, 1][i]}
              stopColor={color}
            />
          ))}
        </linearGradient>
        <linearGradient id={prefix + "-lip"} x2="0" y2="1">
          <stop stopColor={glint} />
          <stop offset=".28" stopColor={light} />
          <stop offset=".61" stopColor={mid} />
          <stop offset="1" stopColor={shade} />
        </linearGradient>
        <clipPath id={prefix + "-bowl"}>
          <path d={profiles[tier]} />
        </clipPath>
        <path
          id={prefix + "-handle"}
          d={`M${inset + 5} ${y + 7}C8 ${y - 9},5 ${y + 10},17 ${y + 19} S39 47,44 55`}
        />
      </defs>
      <ellipse cx="60" cy="101" rx="39" ry="4.5" fill="#05130f" opacity=".62" />
      <g fill="none" strokeWidth="5">
        {[false, true].map((flip) => (
          <g key={Number(flip)} transform={flip ? "translate(120 0) scale(-1 1)" : undefined}>
            <use href={"#" + prefix + "-handle"} stroke={master ? edge : lip} />
            <use
              href={"#" + prefix + "-handle"}
              strokeWidth="1"
              stroke={glint}
              opacity=".86"
              transform="translate(0 -1)"
            />
          </g>
        ))}
      </g>
      <path d="M48 54H72Q58 74 79 77V81H41V77Q62 74 48 54" fill={metal} />
      <rect x="50" y="61" width="20" height="4" rx="2" fill={lip} />
      <rect x="40" y="77" width="40" height="5" rx="2" fill={lip} />
      <path d={profiles[tier]} fill={metal} stroke={light} strokeWidth=".85" />
      <g clipPath={`url(#${prefix}-bowl)`}>
        <path d="M26 16Q46 48 98 35L104 17V74H22Z" fill={shade} opacity=".19" />
        <path
          d="M19 34Q60 85 101 34M17 29Q60 80 103 29"
          fill="none"
          stroke={glint}
          strokeWidth="1.2"
          opacity=".57"
        />
        {master || tier === "platinum" ? (
          <path
            d="M31 10L60 65L48 10H72L60 65L89 10M32 34L60 12L88 34L60 58Z"
            fill={glint}
            fillOpacity=".17"
            stroke={glint}
            strokeOpacity=".57"
          />
        ) : null}
      </g>
      <ellipse cx="60" cy={y} rx={62 - inset} ry="4.5" fill={lip} />
      <ellipse
        cx="60"
        cy={y - 0.6}
        rx={59 - inset}
        ry="2.9"
        fill={shade}
        stroke={master ? edge : glint}
        strokeWidth="1"
      />
      <g transform={`translate(60 ${y + 20})`}>
        <circle r="11.5" fill="#163b32" stroke={edge} strokeWidth="1.7" />
        <path
          d="M-2 7V-7L6 -4L-2 -1M-6 6Q0 8 5 6"
          stroke={master ? edge : glint}
          strokeWidth="1.5"
          fill={edge}
          strokeLinejoin="round"
        />
      </g>
      <path d="M36 81H84L88 99H32Z" fill="#192825" stroke={edge} strokeWidth="1" />
      <rect x="43" y="85" width="34" height="10" rx="1.5" fill={metal} />
      <path d="M48 89H72M53 92H67" stroke={shade} strokeWidth=".9" />
      <rect x="28" y="98" width="64" height="4" rx="1.5" fill={lip} />
    </svg>
  );
}
