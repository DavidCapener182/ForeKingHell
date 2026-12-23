import { describe, expect, it } from "vitest";

import {
  browserCourseTwinDeviceSignals,
  CourseTwinFrameBudget,
  courseTwinFilmPixelLimit,
  courseTwinRenderQuality,
  courseTwin2dUrl,
} from "@/lib/course-twin-performance";

const capableDesktop = {
  reducedMotion: false,
  saveData: false,
  effectiveType: "4g",
  deviceMemoryGb: 8,
  hardwareConcurrency: 8,
  viewportWidth: 1440,
};

describe("Course Twin render policy", () => {
  it("keeps the selected replay hole and session when switching to 2D", () => {
    const url = new URL(
      courseTwin2dUrl(
        "https://example.test/play/course?sessionId=measured&quality=high&hole=1",
        7,
        "replay",
        "measured-shot",
      ),
    );
    expect(url.pathname).toBe("/play/course");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      sessionId: "measured",
      quality: "2d",
      hole: "7",
      mode: "replay",
      shot: "measured-shot",
    });
    expect(new URL(courseTwin2dUrl(url.toString(), 9, "play")).searchParams.get("mode")).toBe(
      "strategy",
    );
    expect(new URL(courseTwin2dUrl(url.toString(), 9, "play")).searchParams.has("shot")).toBe(
      false,
    );
  });
  it("uses high quality on capable desktops and balanced quality on mobile", () => {
    expect(courseTwinRenderQuality(capableDesktop)).toBe("high");
    expect(courseTwinRenderQuality({ ...capableDesktop, viewportWidth: 390 })).toBe("balanced");
  });

  it("caps offscreen memory by physical pixels and honours motion and power limits", () => {
    const phone = { ...capableDesktop, viewportWidth: 390 };
    expect(courseTwinFilmPixelLimit(phone, true)).toBe(1_100_000);
    expect(courseTwinFilmPixelLimit(capableDesktop, true)).toBe(3_200_000);
    expect(courseTwinFilmPixelLimit(capableDesktop, false)).toBe(1_100_000);
    for (const override of [
      { saveData: true },
      { reducedMotion: true },
      { deviceMemoryGb: 4 },
      { hardwareConcurrency: 4 },
    ]) {
      expect(courseTwinFilmPixelLimit({ ...phone, ...override }, true)).toBe(0);
    }
  });

  it("falls back after sustained slow frames without penalising isolated stalls or resumes", () => {
    const budget = new CourseTwinFrameBudget();
    for (let i = 0; i < 360; i++) budget.sample(i % 75 === 0 ? 0.15 : 1 / 60);
    budget.sample(30);
    expect(budget.exceeded).toBe(false);
    for (let i = 0; i < 100; i++) budget.sample(1 / 18);
    expect(budget.exceeded).toBe(true);
  });

  it("keeps the film pass after a slow first load but releases it on an overloaded GPU", () => {
    const budget = new CourseTwinFrameBudget();
    for (let i = 0; i < 14; i++) budget.sample(0.2);
    for (let i = 0; i < 160; i++) budget.sample(1 / 60);
    expect(budget.exceeded).toBe(false);
    for (let i = 0; i < 28; i++) budget.sample(0.3);
    expect(budget.exceeded).toBe(true);
  });

  it("uses the 2D fallback for reduced motion, data saver and constrained phones", () => {
    expect(courseTwinRenderQuality({ ...capableDesktop, reducedMotion: true })).toBe("fallback");
    expect(courseTwinRenderQuality({ ...capableDesktop, saveData: true })).toBe("fallback");
    expect(
      courseTwinRenderQuality({
        ...capableDesktop,
        viewportWidth: 390,
        deviceMemoryGb: 4,
        hardwareConcurrency: 4,
      }),
    ).toBe("fallback");
  });

  it("supports deterministic acceptance-test and user overrides", () => {
    expect(courseTwinRenderQuality({ ...capableDesktop, override: "2d" })).toBe("fallback");
    expect(courseTwinRenderQuality({ ...capableDesktop, override: "balanced" })).toBe("balanced");
    expect(courseTwinRenderQuality({ ...capableDesktop, override: "high" })).toBe("high");
  });

  it("provides deterministic neutral signals during server rendering", () => {
    expect(browserCourseTwinDeviceSignals()).toEqual({
      override: null,
      reducedMotion: false,
      saveData: false,
      effectiveType: null,
      deviceMemoryGb: null,
      hardwareConcurrency: null,
      viewportWidth: 1024,
    });
  });
});
