import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PracticePlannerContext } from "@/lib/practice-planner";
import type { TodayPracticeData, TodayPracticeShot } from "@/lib/today-session-data";
import { buildMobileTodayReview, practiceDateKey } from "@/lib/mobile-today-review";

vi.mock("@/components/app/today-club-trends-panel", () => ({
  TodayClubTrendsPanel: () => <section data-club-progress>Shared session progress</section>,
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/today-round-data", () => ({ getTodayRound: vi.fn(async () => null) }));
vi.mock("@/lib/today-shot-detail-data", () => ({ getTodayShotDetailRows: async () => [] }));
vi.mock("@/lib/today-progress-data", () => ({ getTodayProgressHistory: vi.fn(async () => []) }));

// The shared async evidence panel has its own metric and rendering tests.
vi.mock("@/components/analysis/driver-development-panel", () => ({
  DriverDevelopmentPanel: () => <div>Driver development evidence</div>,
}));
vi.mock("@/lib/current-user", () => ({ requireCurrentUserId: async () => "owner" }));
vi.mock("@/lib/practice-planner", () => ({
  getPracticePlannerContext: vi.fn(),
  getCurrentPracticePlanSummary: vi.fn(async () => null),
}));
vi.mock("@/lib/today-session-data", () => ({ getTodayPracticeData: vi.fn() }));
vi.mock("@/lib/today-activity-data", () => ({ getTodayActivity: async () => [] }));
vi.mock("@/db/client", () => ({
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () =>
          Object.assign(Promise.resolve([]), { orderBy: () => ({ limit: async () => [] }) }),
      }),
    }),
  }),
}));
vi.mock("@/components/app/lazy-mobile-shot-pattern-charts", () => ({
  LazyMobileShotPatternCharts: () => <div>Interactive shot patterns</div>,
}));
import { getPracticePlannerContext } from "@/lib/practice-planner";
import { getTodayPracticeData } from "@/lib/today-session-data";
import { getTodayProgressHistory } from "@/lib/today-progress-data";
import TodayCompanionPage from "./today-companion-page";
import { getTodayRound, type TodayRound } from "@/lib/today-round-data";

const now = new Date("2026-09-06T16:30:00Z");
function practice(): TodayPracticeData {
  const rawShots = Array.from(
    { length: 63 },
    (_, index) =>
      ({
        id: `shot-${index}`,
        sessionId: `session-${Math.floor(index / 21) + 1}`,
        sessionType: "range",
        source: "rapsodo",
        fileName: `upload-${Math.floor(index / 21) + 1}.csv`,
        shotAt: now,
        sessionDate: now,
        clubType: index < 3 ? "5w" : "7i",
        carryYd: 147.5,
        sideCarryYd: 2,
        apexFt: 70,
        ballSpeedMph: 105,
        launchAngleDeg: 18,
      }) as TodayPracticeShot,
  );
  const snapshot = {
    shotCount: 58,
    carryAverageYd: 147.5,
    totalAverageYd: 156,
    offlineAverageYd: 8,
    straightRate: 65,
    playableRate: 80,
    bigMissRate: 5,
    carryStdDevYd: 7,
    carryRobustStdDevYd: 6,
    ballSpeedAverageMph: 105,
    smashAverage: 1.32,
  };
  return {
    dateKey: "2026-09-06",
    dateLabel: "Sunday, 6 September 2026",
    sessions: [1, 2, 3].map((n) => ({
      id: `session-${n}`,
      label: `upload-${n}.csv`,
      type: "range",
      shotCount: 21,
    })),
    clubs: [
      { type: "5w", label: "5w", shotCount: 3, cleanShotCount: 3 },
      { type: "7i", label: "7i", shotCount: 60, cleanShotCount: 58 },
    ],
    rawShots,
    shots: rawShots.slice(0, 61),
    comparisonShots: rawShots.slice(0, 61),
    previousComparisonShots: [],
    overall: {
      verdict: "better",
      title: "Better than your previous baseline",
      summary: "Improved control",
      today: snapshot,
      previous: snapshot,
    },
    clubComparisons: [
      {
        clubType: "7i",
        clubLabel: "7i",
        today: snapshot,
        previous: { ...snapshot, shotCount: 50 },
        carryDeltaYd: 6,
        verdict: "better",
        summary: "offline down 2 yd / carry +6 yd",
        score: 2,
      },
    ],
    dataCleaning: { importedShotCount: 63, cleanShotCount: 61, excludedShotCount: 2 },
  } as unknown as TodayPracticeData;
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "test-only");
  vi.setSystemTime(now);
  vi.mocked(getTodayPracticeData).mockResolvedValue(practice());
  vi.mocked(getTodayProgressHistory).mockResolvedValue([]);
  vi.mocked(getPracticePlannerContext).mockResolvedValue({
    latestPractice: {
      sessionId: "session-1",
      dateLabel: "Sunday, 6 September 2026",
      biggestOpportunity: "5w",
      clubs: [{ clubType: "5w", label: "5w", shotCount: 3, score: 0 }],
    },
    bag: { clubs: [], issues: [] },
    progress: { priorities: [] },
    trainingLoad: { statusLabel: "High", highRecentLoad: true },
    scoring: {},
    speed: null,
  } as unknown as PracticePlannerContext);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("mobile post-practice review", () => {
  it("renders the combined day before planning, without a low-confidence recommendation replacing the review", async () => {
    const html = renderToStaticMarkup(await TodayCompanionPage({}));
    expect(getTodayPracticeData).toHaveBeenCalledWith({
      date: undefined,
      scope: "day",
      practiceOnly: false,
      includeClubProgress: false,
    });
    expect(html).toContain("Practice complete · Today");
    expect(html).not.toContain("data-today-progress-report");
    expect(html).toContain("data-today-highlight");
    expect(html).toContain("Shot pattern");
    expect(html).toContain("63 of 63 within ±10 yd");
    expect(html).toContain("panel=patterns&amp;chart=dispersion");
    expect(html).not.toContain("Interactive shot patterns");
    expect(html).not.toContain("Club comparison and history");
    expect(html).toContain("Next practice");
    expect(getTodayProgressHistory).not.toHaveBeenCalled();
    const analysis = renderToStaticMarkup(
      await TodayCompanionPage({ searchParams: Promise.resolve({ panel: "analysis" }) }),
    );
    expect(analysis).toContain("Interactive shot patterns");
    expect(analysis).toContain("data-today-workspace-tabs");
    expect(analysis).toContain('aria-label="Practice totals"');
    const review = buildMobileTodayReview(practice(), now)!;
    expect(review.summary).toBe("3 sessions · 63 shots · 2 clubs");
    expect(review.trustedCount).toBe(61);
    expect(review.excludedCount).toBe(2);
    expect(review.sessions.map((session) => session.href)).toEqual([
      "/sessions/session-1",
      "/sessions/session-2",
      "/sessions/session-3",
    ]);
    expect(review.clubs.find((club) => club.type === "7i")?.comparison?.today.carryAverageYd).toBe(
      147.5,
    );
    const hero = html.slice(0, html.indexOf('id="today-practice-review"'));
    expect(hero).not.toContain("Build 20 min practice");
    expect(hero).not.toContain("3 trusted shots");
    expect(hero).not.toContain("Review ready confidence");
  });

  it("keeps interactive charts and club history on Flight with the selected date", async () => {
    const html = renderToStaticMarkup(
      await TodayCompanionPage({
        searchParams: Promise.resolve({
          date: "2026-09-06",
          panel: "patterns",
          chart: "dispersion",
        }),
      }),
    );
    expect(getTodayPracticeData).toHaveBeenCalledWith(
      expect.objectContaining({
        date: "2026-09-06",
        includeClubProgress: true,
        includePreviousComparison: false,
        practiceOnly: false,
      }),
    );
    expect(getPracticePlannerContext).not.toHaveBeenCalled();
    expect(getTodayProgressHistory).not.toHaveBeenCalled();
    expect(html).toContain("6 Sept 2026");
    expect(html).toContain("Interactive shot patterns");
    expect(html).not.toContain("data-today-highlight");
  });

  it("shows the normal recommendation when there are no shots today", async () => {
    const data = practice();
    data.rawShots = [];
    vi.mocked(getTodayPracticeData).mockResolvedValue(data);
    const html = renderToStaticMarkup(await TodayCompanionPage({}));
    expect(html).toContain("For your next session");
    expect(html).toContain("Build 20 min practice");
    expect(html).not.toContain("Practice complete · Today");
  });

  it("keeps the latest practice review after London midnight with a separate next-practice action", async () => {
    vi.setSystemTime(new Date("2026-09-06T23:05:00Z"));
    const html = renderToStaticMarkup(await TodayCompanionPage({}));
    expect(getTodayPracticeData).toHaveBeenCalledTimes(1);
    expect(html).toContain("Your latest practice");
    expect(html).toContain("Sunday, 6 September 2026");
    expect(html).toContain("Dispersion &amp; ball flight");
    expect(html).toContain("Next practice");
    expect(html).not.toContain("Practice complete · Today");
    expect(html).not.toContain("For your next session");
  });

  it("keeps excluded uploads reviewable without claiming measured improvement", () => {
    const data = practice();
    data.shots = [];
    data.comparisonShots = [];
    data.clubComparisons = [];
    const review = buildMobileTodayReview(data, now);
    expect(review?.sessions).toHaveLength(3);
    expect(review?.state.reason).toContain("no comparable trusted full shots");
    expect(review?.state.reason).not.toContain("Better");
  });

  it("acknowledges an upload with too little evidence without calling it an improvement", () => {
    const data = practice();
    data.overall.verdict = "new";
    expect(buildMobileTodayReview(data, now)?.state.reason).toContain(
      "not enough comparable evidence",
    );
  });

  it("reports a loading failure instead of implying there was no practice today", async () => {
    vi.mocked(getTodayPracticeData).mockRejectedValue(new Error("unavailable"));
    const html = renderToStaticMarkup(await TodayCompanionPage({}));
    expect(html).toContain("Today’s review couldn’t load");
    expect(html).toContain('href="/sessions"');
    expect(html).not.toContain("Practice complete · Today");
  });

  it("keeps the saved review available when only the history comparison fails", async () => {
    vi.mocked(getTodayProgressHistory).mockRejectedValue(new Error("History unavailable"));
    const html = renderToStaticMarkup(await TodayCompanionPage({}));
    const trends = renderToStaticMarkup(
      await TodayCompanionPage({ searchParams: Promise.resolve({ panel: "trends" }) }),
    );
    expect(trends).toContain("Practice comparison couldn’t load");
    expect(html).toContain("Dispersion &amp; ball flight");
    expect(html).toContain("Practice complete · Today");
  });

  it("opens a selected earlier practice without labelling it as completed today", async () => {
    const data = practice();
    data.dateKey = "2026-09-05";
    data.dateLabel = "Saturday, 5 September 2026";
    vi.mocked(getTodayPracticeData).mockResolvedValue(data);
    const html = renderToStaticMarkup(
      await TodayCompanionPage({ searchParams: Promise.resolve({ date: "2026-09-05" }) }),
    );
    expect(getTodayPracticeData).toHaveBeenCalledWith({
      date: "2026-09-05",
      scope: "day",
      practiceOnly: false,
      includeClubProgress: false,
    });
    expect(html).toContain("date=2026-09-05&amp;panel=trends");
    await TodayCompanionPage({
      searchParams: Promise.resolve({ date: "2026-09-05", panel: "trends" }),
    });
    expect(getTodayProgressHistory).toHaveBeenCalledWith({ beforeDateKey: "2026-09-05" });
    expect(html).toContain("Practice review · Saturday, 5 September 2026");
    expect(html).not.toContain("Practice complete · Today");
    expect(html).toContain("Dispersion &amp; ball flight");
  });

  it("does not present yesterday or a future day as practice completed today", () => {
    expect(buildMobileTodayReview({ ...practice(), dateKey: "2026-09-05" }, now)).toBeNull();
    expect(buildMobileTodayReview({ ...practice(), dateKey: "2026-09-07" }, now)).toBeNull();
    expect(buildMobileTodayReview(null, now)).toBeNull();
  });

  it("uses the London practice day across BST midnight and winter dates", () => {
    expect(practiceDateKey(new Date("2026-09-05T23:30:00Z"))).toBe("2026-09-06");
    expect(practiceDateKey(new Date("2026-12-05T23:30:00Z"))).toBe("2026-12-05");
  });
});

describe("mobile round review", () => {
  it("leads with the scored round and keeps practice views reachable", async () => {
    vi.mocked(getTodayRound).mockResolvedValueOnce({
      session: {
        id: "round",
        date: new Date("2026-09-11T11:00:00Z"),
        type: "real_round",
        courseName: "Ellesmere Port",
        notes: null,
        scorecardJson: [{ holeNumber: 1, par: 4, score: 5, putts: 2 }],
      },
      tee: null,
    } as TodayRound);
    const html = renderToStaticMarkup(await TodayCompanionPage({}));
    expect(html).not.toContain("data-club-progress");
    expect(html).toContain("data-today-round");
    expect(html).toContain("Ellesmere Port");
    expect(html).toContain("panel=analysis");
    expect(html).toContain("panel=trends");
    expect(html).toContain("Practice &amp; progress");
    expect(html).toContain('id="today-practice-progress"');
    expect(getTodayPracticeData).toHaveBeenCalled();
    expect(getPracticePlannerContext).toHaveBeenCalled();
  });
  it("does not invent a measured-practice date for a round-only account", async () => {
    vi.mocked(getTodayRound).mockResolvedValueOnce({
      session: {
        id: "round",
        date: now,
        type: "real_round",
        courseName: "Ellesmere Port",
        notes: null,
        scorecardJson: [{ holeNumber: 1, par: 4, score: 5 }],
      },
      tee: null,
    } as TodayRound);
    const data = practice();
    data.rawShots = [];
    vi.mocked(getTodayPracticeData).mockResolvedValue(data);
    const html = renderToStaticMarkup(await TodayCompanionPage({}));
    expect(html).toContain("No measured practice recorded yet.");
    expect(html).not.toContain("Your latest measured practice");
  });
});
