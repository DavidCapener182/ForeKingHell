import styles from "./flight-trace.module.css";

/** A normalised SVG path keeps the leading ball and its trail in sync at any scale. */
export function FlightTrace({ path }: { path: string }) {
  return (
    <g
      aria-hidden="true"
      pointerEvents="none"
      fill="none"
      strokeLinecap="round"
      className={styles.trace}
    >
      <path
        d={path}
        pathLength="1"
        stroke="currentColor"
        strokeWidth="7"
        opacity=".18"
        className={styles.line}
      />
      <path
        d={path}
        pathLength="1"
        stroke="currentColor"
        strokeWidth="2.5"
        className={styles.line}
      />
      <path d={path} pathLength="1" stroke="white" strokeWidth="7" className={styles.ball} />
    </g>
  );
}
