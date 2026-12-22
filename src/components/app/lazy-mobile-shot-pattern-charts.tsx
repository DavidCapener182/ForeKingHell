"use client";
import dynamic from "next/dynamic";
import { useState, type ComponentProps } from "react";
import type { MobileShotPatternCharts } from "./mobile-shot-pattern-charts";
// A new React.lazy boundary can show its fallback on the first visit even
// when the JS is already cached. Reuse the ready component for this mount.
let warmedChart: typeof MobileShotPatternCharts | undefined;
export async function warmMobileShotChart() {
  warmedChart = (await import("./mobile-shot-pattern-charts")).MobileShotPatternCharts;
}
const Charts = dynamic(
  () => import("./mobile-shot-pattern-charts").then((module) => module.MobileShotPatternCharts),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Drawing measured shot pattern"
        className="aspect-[82/43] rounded-xl bg-muted animate-pulse motion-reduce:animate-none"
      />
    ),
  },
);
export function LazyMobileShotPatternCharts(props: ComponentProps<typeof MobileShotPatternCharts>) {
  const [View] = useState(() => warmedChart ?? Charts);
  return <View {...props} />;
}
