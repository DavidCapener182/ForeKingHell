import { describe, expect, it } from "vitest";
import {
  compareClubProgress,
  type ClubProgressShot,
  type ProgressMetricId,
} from "./club-progress-comparison";

const settings = {
  clubId: "fixture-driver",
  equipmentId: "standard",
  equipmentLabel: "Standard loft",
  source: "rapsodo",
  settingsKey: "same-device-firmware",
  environment: "outdoor-range",
  intentKey: "full",
  ballType: "same-ball",
  normalization: "off",
  conditionsKey: "same-test-conditions",
  sessionType: "range",
  alignmentKnown: true,
} as const;

function day(
  date: string,
  carry: number,
  sideways: number,
  overrides: Partial<ClubProgressShot> = {},
  count = 15,
) {
  const equipment = overrides.equipmentId ?? settings.equipmentId;
  return Array.from({ length: count }, (_, index): ClubProgressShot => ({
    ...settings,
    id: `${date}/${equipment}/${index}`,
    sessionId: `${date}/session`,
    shotAt: `${date}T10:${String(index).padStart(2, "0")}:00Z`,
    day: date,
    carryYd: carry + ((index % 5) - 2),
    sideCarryYd: sideways + (index % 3) - 1,
    ballSpeedMph: 132,
    clubSpeedMph: 91,
    strike: "valid",
    ...overrides,
  }));
}
const prior = () => day("2026-11-19", 194, 14);
const now = (carry: number, side: number) => day("2026-11-30", carry, side);
const metric = (form: ReturnType<typeof compareClubProgress>["form"], id: ProgressMetricId) =>
  form.metrics.find((item) => item.id === id)!;

// Synthetic shot fixtures. No historical player data is used.
describe("club progress comparisons", () => {
  it("reports positive carry and control separately without claiming a lasting gain", () => {
    const earlier = prior();
    const recent = now(204.7, 11.6);
    // Five shots finish inside the straight corridor; preserve the median miss.
    recent.slice(0, 5).forEach((shot) => {
      shot.sideCarryYd = 8;
    });
    const { form } = compareClubProgress(recent, earlier);
    expect(form).toMatchObject({
      direction: "improving",
      evidence: "provisional",
      headline: "Encouraging improvement",
    });
    expect(metric(form, "carry").delta).toBeCloseTo(10.7);
    expect(metric(form, "straight").delta).toBeCloseTo(33.333);
    expect(metric(form, "offline").delta).toBeLessThan(-2);
    expect(form.current.carryBand?.median).toBeCloseTo(204.7);
  });

  it("calls meaningful losses declining and recognises a trade-off", () => {
    expect(compareClubProgress(now(184, 22), prior()).form.direction).toBe("declining");
    expect(compareClubProgress(now(204, 22), prior()).form.direction).toBe("mixed");
  });

  it("distinguishes stable, sparse, and missing evidence", () => {
    expect(compareClubProgress(now(195, 14), prior()).form).toMatchObject({
      direction: "stable",
      evidence: "provisional",
    });
    const small = compareClubProgress(now(230, 3).slice(0, 2), prior()).form;
    expect(small).toMatchObject({ direction: null, evidence: "insufficient" });
    expect(metric(small, "carry")).toMatchObject({ delta: expect.any(Number), signal: "observed" });
    expect(compareClubProgress(now(230, 3), []).form.direction).toBeNull();
  });

  it("can show an early meaningful gain, but does not call a small neutral sample stable", () => {
    expect(compareClubProgress(now(204, 4).slice(0, 7), prior()).form).toMatchObject({
      direction: "improving",
      evidence: "early",
    });
    expect(compareClubProgress(now(194, 14).slice(0, 7), prior()).form).toMatchObject({
      direction: null,
      evidence: "early",
    });
  });

  it("requires independent days and complete context for a well-supported direction", () => {
    const history = [
      ...day("2026-11-26", 204, 5),
      ...day("2026-11-24", 204, 5),
      ...day("2026-11-19", 194, 14),
      ...day("2026-11-15", 194, 14),
    ];
    const supported = compareClubProgress(now(204, 5), history).form;
    expect(supported).toMatchObject({ direction: "improving", evidence: "supported" });
    expect(supported.current).toMatchObject({ dayCount: 3, from: "2026-11-24" });
    expect(supported.baseline).toMatchObject({ dayCount: 2, to: "2026-11-19" });
    // One recording split over multiple days cannot establish independent repetition.
    const singleRecording = "repeated-import";
    expect(
      compareClubProgress(
        now(204, 5).map((shot) => ({ ...shot, sessionId: singleRecording })),
        history.map((shot) =>
          shot.day > "2026-11-19" ? { ...shot, sessionId: singleRecording } : shot,
        ),
      ).form.evidence,
    ).toBe("provisional");
    expect(
      compareClubProgress(
        now(204, 5).map((shot) => ({ ...shot, ballType: null })),
        history,
      ).form.evidence,
    ).toBe("provisional");
    expect(compareClubProgress(now(204, 5), [...prior(), ...prior()]).form.evidence).toBe(
      "provisional",
    );
  });

  it("excludes a known loft change from personal form and allows a deliberate same-day setup test", () => {
    const recent = day("2026-11-30", 204, 6, { equipmentId: "plus1", equipmentLabel: "+1 notch" });
    const sameDayOther = now(194, 14);
    const result = compareClubProgress([...recent, ...sameDayOther.slice(0, 12)], prior());
    expect(result.form.current.exclusions["Different or unconfirmed comparison context"]).toBe(12);
    expect(result.form.baseline.included).toBe(0);
    expect(result.configuration).toMatchObject({
      mode: "configuration",
      direction: "improving",
      evidence: "provisional",
      current: { included: 15, contextLabel: "+1 notch · rapsodo · outdoor-range" },
      baseline: { included: 27 },
    });
    expect(result.configuration?.description).toMatch(/cannot be attributed/);
    expect(result.form.history.map((point) => point.equipmentLabel)).toContain("+1 notch");
  });

  it("does not merge a known differing provider, intent, conditions or different club identity", () => {
    const altered = prior().map((shot, i) => ({
      ...shot,
      ...(i < 4
        ? { source: "trackman" }
        : i < 8
          ? { intentKey: "punch" }
          : i < 12
            ? { conditionsKey: "different-wind" }
            : { clubId: "replacement" }),
    }));
    const result = compareClubProgress(now(203, 6), altered);
    expect(result.form.baseline.included).toBe(0);
    expect(result.form.baseline.exclusions["Different or unconfirmed comparison context"]).toBe(15);
    expect(result.configuration).toBeUndefined();
  });

  it("keeps a real extreme mishit but excludes invalid measurements and deliberate warm-ups", () => {
    const recent = now(204, 5);
    recent[0] = { ...recent[0]!, carryYd: 14, qualityTag: "top", strike: "mishit" };
    recent[1] = { ...recent[1]!, carryYd: 950, invalidObservation: true };
    recent[2] = { ...recent[2]!, qualityTag: "warmup" };
    recent[3] = { ...recent[3]!, clubSpeedMph: 1000, metricStatus: { clubSpeedMph: "invalid" } };
    recent[4] = { ...recent[4]!, directionUsable: false };
    const { form } = compareClubProgress(recent, prior());
    expect(form.current).toMatchObject({
      included: 13,
      inspected: 15,
      exclusions: {
        "Invalid reading": 1,
        "Warm-up or calibration": 1,
      },
    });
    expect(metric(form, "mishits").current).toBeCloseTo(100 / 13);
    expect(metric(form, "carry").current).toBeGreaterThan(200);
    expect(metric(form, "clubSpeed").current).toBe(91);
    expect(metric(form, "offline").currentCount).toBe(12);
  });

  it("honours restored legacy tags without trusting a separately invalid measurement", () => {
    const restored: ClubProgressShot[] = now(204, 6).map((shot) => ({
      ...shot,
      qualityTag: "misread",
      reviewStatus: "restored",
    }));
    restored[0] = { ...restored[0]!, invalidObservation: true };
    const { form } = compareClubProgress(restored, prior());
    expect(form.current).toMatchObject({
      included: 14,
      exclusions: { "Invalid reading": 1 },
    });
    expect(form.direction).toBe("improving");
  });

  it("does not classify unrecorded strikes or unverified club speed as measurements", () => {
    const rows = now(204, 6).map((shot) => ({
      ...shot,
      strike: null,
      metricStatus: { clubSpeedMph: "estimated" as const },
    }));
    const { form } = compareClubProgress(rows, prior());
    expect(metric(form, "mishits").currentCount).toBe(0);
    expect(metric(form, "clubSpeed").delta).toBeNull();
  });

  it("removes explicit duplicate swings and prevents sessions/days from overlapping", () => {
    const rows = now(204, 6);
    const duplicate = { ...rows[0]!, id: "reimported", day: "2026-11-19" };
    rows[0]!.canonicalDuplicateConfirmed = true;
    rows[0]!.canonicalSwingId = "same-swing";
    duplicate.canonicalDuplicateConfirmed = true;
    duplicate.canonicalSwingId = "same-swing";
    const overlap = { ...prior()[0]!, id: "overlap-session", sessionId: rows[0]!.sessionId };
    const sameDay = { ...prior()[1]!, id: "overlap-day", day: rows[0]!.day };
    const { form } = compareClubProgress(rows, [...prior(), overlap, duplicate, sameDay]);
    expect(form.baseline.included).toBe(15);
    expect(form.baseline.exclusions).toEqual({
      "Overlapping practice window": 2,
      "Duplicate swing": 1,
    });
  });
});
