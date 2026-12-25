import { describe, expect, it } from "vitest";
import { bagStockReview, comparableBagStock } from "./bag-performance-stock";
import { buildPerformanceIntelligence, type PerformanceShot } from "./performance-intelligence";
describe("Bag current gapping cohort", () => {
  it("uses latest full context instead of pooled source/equipment while preserving all-time PB", () => {
    const rows: PerformanceShot[] = ["current", "old"].flatMap((kind) =>
      Array.from({ length: 15 }, (_, i) => ({
        id: `${kind}${i}`,
        clubId: "driver",
        sessionId: kind,
        shotAt: kind === "current" ? "2026-10-17" : "2026-10-01",
        carryYd: kind === "current" ? 170 : 260,
        source: kind,
        equipmentId: kind,
        shotCategory: "full",
      })),
    );
    const data = buildPerformanceIntelligence(rows, { asOf: new Date("2026-10-18") });
    const stock = comparableBagStock("driver", data, rows, 300);
    expect(stock.carryMedianYd).toBe(170);
    expect(stock.coursePlayCarryYd).toBe(170);
    expect(stock.sampleSize).toBe(15);
    expect(stock.personalBestCarryYd).toBe(300);
  });
  it("explains only the rows loaded for review against the active stock sample", () => {
    const rows = [
      { id: "old", source: "old", shotAt: "2026-10-01", shotCategory: "full" },
      { id: "now", source: "current", shotAt: "2026-10-17", shotCategory: "full" },
      { id: "other", source: "current", shotAt: "2026-10-17", shotCategory: "full" },
      { id: "partial", source: "current", shotAt: "2026-10-17", shotCategory: "pitch" },
    ].map((row) => ({
      ...row,
      sessionId: row.source,
      clubId: "7i",
      carryYd: 150,
      totalYd: 156,
      sideCarryYd: null,
    }));
    const data = buildPerformanceIntelligence(rows, { asOf: new Date("2026-10-18") });
    const loaded = rows.filter((s) => s.id !== "other");
    const review = bagStockReview("7i", loaded, data);
    expect([...review.usedIds]).toEqual(["now"]);
    expect(review.omitted).toBe(2);
    expect(review.reasons).toEqual([
      { label: "Outside the current stock sample", count: 1 },
      { label: "Not a full swing", count: 1 },
    ]);
    expect(bagStockReview("7i", loaded).omitted).toBe(1);
  });

  it("does not fall back to pooled legacy carry when no current eligible stock exists", () => {
    expect(
      comparableBagStock("driver", buildPerformanceIntelligence([]), [], 300).coursePlayCarryYd,
    ).toBeNull();
  });
});
