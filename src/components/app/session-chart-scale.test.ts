import { expect, it } from "vitest";
import { sessionChartScale } from "./session-chart-scale";

it("includes zero by default and keeps the moving average within the chart", () => {
  const range = sessionChartScale([202, 205], [null, 240], 1, false);
  expect(range.min).toBe(0);
  expect(range.max).toBeGreaterThan(240);
});

it("fits the displayed values with headroom on both sides", () => {
  const range = sessionChartScale([202, 205], [197, null], 1, true);
  expect(range.min).toBeGreaterThan(190);
  expect(range.min).toBeLessThan(197);
  expect(range.max).toBeGreaterThan(205);
});

it("keeps five ticks distinct for flat readings and safely handles missing data", () => {
  const { min, max } = sessionChartScale([1.45, 1.45], [], 2, true);
  expect(new Set([0, 1, 2, 3, 4].map((i) => (min + (i * (max - min)) / 4).toFixed(2))).size).toBe(
    5,
  );
  expect(sessionChartScale([], [null], 1, true)).toEqual({ min: 0, max: 1.1 });
  expect(sessionChartScale([-2], [], 1, true).min).toBe(-2);
});
