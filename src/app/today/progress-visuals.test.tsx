import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  syntheticConfiguration,
  syntheticProgress,
} from "../../../tests/fixtures/ui-upgrade/progress-comparison-data";
import {
  CarryDistribution,
  clubProgressLabel,
  PerformanceTimeline,
  ProgressVisuals,
} from "./progress-visuals";

describe("progress visuals (synthetic data)", () => {
  it("keeps direction and evidence separate and shows sample counts, units and missing data", () => {
    const html = renderToStaticMarkup(
      <ProgressVisuals
        clubLabel="Driver"
        comparison={syntheticProgress}
        configuration={syntheticConfiguration}
        plotShotCount={17}
        plotContext="outliers hidden"
      />,
    );

    expect(html).toContain("Encouraging improvement");
    expect(html).toContain(">Improving<");
    expect(html).toContain(">Provisional<");
    expect(html).toMatch(/\+33.*>pp</);
    expect(html).toContain("40% → 73%");
    expect(html).toContain("−2.4");
    expect(html).toContain("20 of 30 inspected shots used");
    expect(html).toContain("17 in chart (outliers hidden)");
    expect(html).toContain("3 confirmed invalid");
    expect(html).toContain("No comparable change");
    expect(html).toContain("Compare recorded configurations");
    expect(html).not.toContain("Recorded configurations differ");
  });

  it("uses evidence-based per-club labels without treating insufficient data as stable", () => {
    expect(clubProgressLabel(syntheticProgress)).toBe("Better carry and accuracy");
    expect(
      clubProgressLabel({ ...syntheticProgress, evidence: "insufficient", direction: null }),
    ).toBe("More comparable shots needed");
    expect(clubProgressLabel({ ...syntheticProgress, direction: "declining" })).toBe("Declining");
    expect(clubProgressLabel({ ...syntheticProgress, direction: "stable" })).toBe(
      "Broadly consistent",
    );
    const metrics = syntheticProgress.metrics.map((metric) =>
      metric.id === "carry" ? { ...metric, signal: "declining" as const } : metric,
    );
    expect(clubProgressLabel({ ...syntheticProgress, direction: "mixed", metrics })).toBe(
      "Better accuracy, shorter carry",
    );
  });

  it("renders only real fixture values and omits a carry chart without two usable bands", () => {
    const { baseline, current } = syntheticProgress;
    const compared = renderToStaticMarkup(
      <CarryDistribution current={current.carryBand} baseline={baseline.carryBand} />,
    );
    expect(compared).toMatch(/194\.3 yd median/);
    expect(compared).toMatch(/190–218 yd P20–P80/);
    expect(
      renderToStaticMarkup(<CarryDistribution current={current.carryBand} baseline={null} />),
    ).not.toContain("<svg");
  });

  it("offers only recorded measures and annotates known equipment on the correct dates", () => {
    const history = syntheticProgress.history.map((point) => ({
      ...point,
      values: { carry: point.values.carry, offline: point.values.offline },
    }));

    const markup = renderToStaticMarkup(<PerformanceTimeline history={history} />);
    expect(markup).toContain("Median absolute offline");
    expect(markup).not.toContain("Median ball speed");
    expect(markup).toContain("22 Nov: Standard");
    expect(markup).toContain("30 Nov: +1 notch");
    expect(renderToStaticMarkup(<PerformanceTimeline history={[]} />)).toBe("");
  });
});
