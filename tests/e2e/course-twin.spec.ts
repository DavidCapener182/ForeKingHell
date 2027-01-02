import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";
import postgres from "postgres";

import { prepareFlightPathFixture } from "./flight-path-fixture";
import {
  hasLocalAuthBypass,
  authStorageState,
  expectPageReady,
  hasAuthenticatedE2e,
  skipWhenNoAuth,
} from "./helpers";

test.describe("Course Twin", () => {
  test.skip(!hasAuthenticatedE2e, "Set PLAYWRIGHT_AUTH_STATE to run Course Twin checks.");
  test.use(authStorageState ? { storageState: authStorageState } : {});
  const localFixtures = new WeakMap<Page, (() => Promise<void>) & { sessionId?: string }>();
  test.beforeEach(async ({ page }, info) => {
    if (
      /playable twin|persisted My Bag|manual putt|chip landing|every mobile control|desktop Course Twin/.test(
        info.title,
      )
    ) {
      localFixtures.set(
        page,
        await prepareFlightPathFixture(
          page,
          String(info.project.use.baseURL),
          true,
          false,
          info.title.includes("persisted My Bag")
            ? undefined
            : "4de11156-16fd-4a36-84e0-fadda53456b0",
        ),
      );
    }
  });
  test.afterEach(async ({ page }) => {
    await localFixtures.get(page)?.();
  });

  test("serves and browser-renders every verified first-wave package", async ({
    browser,
    page,
  }, info) => {
    test.setTimeout(360_000);
    test.skip(
      !["chromium", "firefox", "webkit"].includes(info.project.name),
      "The package sweep creates identical desktop contexts; run once per browser engine.",
    );
    skipWhenNoAuth();
    const cleanup = await prepareFlightPathFixture(page, String(info.project.use.baseURL), true);
    try {
      const report = JSON.parse(
        readFileSync(
          resolve("tools/course-twin-builder/catalog/uk-first-wave-packages.json"),
          "utf8",
        ),
      ) as {
        completed: number;
        packageGenerationComplete: boolean;
        manualVisualQaComplete: boolean;
        packages: Array<{
          courseId: string;
          slug: string;
          qualityGrade: string;
          mappedHoles: number;
          assets: Array<{ fileName: string; byteLength: number }>;
        }>;
      };
      expect(report.packageGenerationComplete).toBe(true);
      expect(report.manualVisualQaComplete).toBe(true);
      expect(report.completed).toBeGreaterThanOrEqual(20);
      expect(report.completed).toBeLessThanOrEqual(50);

      for (const entry of report.packages) {
        const response = await page.request.get(`/api/course-twins/${entry.courseId}/manifest`);
        expect(response.status(), `${entry.slug} manifest`).toBe(200);
        await expect(response.json()).resolves.toMatchObject({
          course: { id: entry.courseId },
          quality: { grade: entry.qualityGrade, mappedHoles: entry.mappedHoles },
        });
        for (const asset of entry.assets) {
          const assetResponse = await page.request.get(
            `/course-twins/${entry.slug}/${asset.fileName}`,
          );
          expect(assetResponse.status(), `${entry.slug}/${asset.fileName}`).toBe(200);
          expect((await assetResponse.body()).byteLength).toBe(asset.byteLength);
        }
      }

      const storageState = await page.context().storageState();
      const baseURL = String(info.project.use.baseURL);
      for (const entry of report.packages) {
        const context = await browser.newContext({
          baseURL,
          storageState,
          viewport: { width: 1440, height: 1000 },
          serviceWorkers: "block",
        });
        const renderPage = await context.newPage();
        const courseRequestFailures: string[] = [];
        const coursePaths = [
          `/play/${entry.courseId}`,
          `/api/course-twins/${entry.courseId}`,
          `/course-twins/${entry.slug}/`,
        ];
        renderPage.on("response", (response) => {
          const pathname = new URL(response.url()).pathname;
          if (response.status() >= 400 && coursePaths.some((path) => pathname.startsWith(path))) {
            courseRequestFailures.push(`${response.status()} ${pathname}`);
          }
        });
        renderPage.on("requestfailed", (request) => {
          const pathname = new URL(request.url()).pathname;
          const errorText = request.failure()?.errorText;
          if (
            !new Set(["net::ERR_ABORTED", "NS_BINDING_ABORTED", "cancelled"]).has(
              errorText ?? "",
            ) &&
            coursePaths.some((path) => pathname.startsWith(path))
          ) {
            courseRequestFailures.push(`network ${pathname}: ${errorText}`);
          }
        });
        const terrainResponse = renderPage.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === `/course-twins/${entry.slug}/terrain.f32` &&
            response.status() === 200,
        );
        try {
          // Verify packaged imagery without depending on optional live satellite enrichment.
          await renderPage.goto(`/play/${entry.courseId}?quality=balanced`, {
            waitUntil: "domcontentloaded",
            timeout: 90_000,
          });
          await renderPage
            .getByRole("button", { name: "Open Course Twin settings", exact: true })
            .click();
          await expect(
            renderPage
              .getByText(new RegExp(`Grade ${entry.qualityGrade}`))
              .filter({ visible: true })
              .first(),
          ).toBeVisible();
          await renderPage
            .getByRole("button", { name: "Close course controls", exact: true })
            .filter({ visible: true })
            .click();
          await expect(renderPage.locator("canvas")).toBeVisible();
          await (await terrainResponse).finished();
          await expect
            .poll(
              () =>
                renderPage.evaluate(() => {
                  const gameWindow = window as typeof window & {
                    render_game_to_text?: () => string;
                  };
                  const state = JSON.parse(gameWindow.render_game_to_text?.() ?? "{}");
                  return state.terrain?.status ?? null;
                }),
              { message: `${entry.slug} terrain readiness` },
            )
            .toBe("ready");
          expect(courseRequestFailures, entry.slug).toEqual([]);
        } finally {
          await context.close();
        }
      }
    } finally {
      await cleanup();
    }
  });

  test("opens the playable twin from course and round entry points with authenticated API boundaries", async ({
    page,
  }, testInfo) => {
    test.setTimeout(180_000);
    skipWhenNoAuth();

    await page.goto("/course-twins", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await expectPageReady(page, /Course Twin/i);
    await expect(
      page.getByRole("link", { name: "Course Twin", exact: true }).first(),
    ).toBeVisible();
    const bootleCard = page
      .locator('[data-slot="card"]')
      .filter({ hasText: "Aintree Golf Centre" });
    await expect(bootleCard).toBeVisible();
    const bootleTwinLink = bootleCard.getByRole("link", {
      name: "Open Course Twin",
      exact: true,
    });
    await expect(bootleTwinLink).toBeVisible();
    const bootleTwinHref = await bootleTwinLink.getAttribute("href");
    const listedCourseId = bootleTwinHref?.match(/^\/play\/([0-9a-f-]+)$/)?.[1];
    expect(listedCourseId).toBeTruthy();
    await page.goto(`/courses/${listedCourseId}/holes`, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    await expectPageReady(page, /Aintree Golf Centre/i);

    const pilotLink = page.getByRole("link", { name: "Open Course Twin", exact: true });
    await expect(pilotLink).toBeVisible();
    const pilotHref = await pilotLink.getAttribute("href");
    expect(pilotHref).toMatch(/^\/play\/[0-9a-f-]+$/);
    const courseId = pilotHref?.split("/").at(-1);
    expect(courseId).toBeTruthy();

    const manifestResponse = await page.request.get(`/api/course-twins/${courseId}/manifest`);
    expect(manifestResponse.status()).toBe(200);
    await expect(manifestResponse.json()).resolves.toMatchObject({
      schemaVersion: 1,
      course: { id: courseId },
      quality: { grade: "B", verified: false },
      supportedModes: ["flyover", "replay", "strategy", "play", "live", "explore"],
    });

    const replayResponse = await page.request.get(`/api/course-twins/${courseId}/replay`);
    expect([200, 404]).toContain(replayResponse.status());
    if (replayResponse.status() === 404) {
      await expect(replayResponse.json()).resolves.toEqual({ error: "No eligible replay found" });
    }

    const missingCourseId = "00000000-0000-4000-8000-000000000000";
    for (const endpoint of ["manifest", "replay"]) {
      const missingResponse = await page.request.get(
        `/api/course-twins/${missingCourseId}/${endpoint}`,
      );
      expect(missingResponse.status()).toBe(404);
      await expect(missingResponse.json()).resolves.toEqual({ error: "Course Twin not found" });
    }

    await page.goto(`${pilotHref}?quality=balanced`);
    await expect(page).toHaveURL(new RegExp(`/play/${courseId}\\?quality=balanced$`));
    await expect(page.locator("canvas").filter({ visible: true }).first()).toBeVisible();
    await expect
      .poll(() => readTerrainStatus(page), { message: "Aintree terrain readiness" })
      .toBe("ready");
    await expect(
      page.getByRole("radio", { name: "Plan", exact: true }).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("radio", { name: "Play", exact: true }).filter({ visible: true }).first(),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Open Course Twin settings" })
      .filter({ visible: true })
      .last()
      .click();
    await expect(
      page.getByRole("button", { name: "Live" }).filter({ visible: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Explore" }).filter({ visible: true }).first().click();
    await expect.poll(() => readRuntimeMode(page)).toBe("explore");
    await page
      .getByRole("button", { name: "Open Course Twin settings" })
      .filter({ visible: true })
      .last()
      .click();
    await expect(
      page.getByRole("button", { name: "Walk" }).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Cart" }).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Start group session" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Join as spectator" })).toBeVisible();
    if (testInfo.project.name === "chromium") {
      await page.getByRole("button", { name: "Competition" }).click();
      await page.getByRole("button", { name: "Public lobby" }).click();
      await page.getByRole("button", { name: "Start group session" }).click();
      await expect(page.getByText("Verified competition room")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(/Public lobby.*You joined as host/)).toBeVisible();
      await expect(page.getByText(/1 golfer\(s\) · 0 spectator\(s\) connected/)).toBeVisible();
      await expect
        .poll(async () => {
          return page.evaluate(() => {
            const state = JSON.parse(
              (
                window as typeof window & { render_game_to_text?: () => string }
              ).render_game_to_text?.() ?? "{}",
            );
            return state.exploration?.groupSession?.inviteCode ?? null;
          });
        })
        .toMatch(/^[A-Z2-9]{8}$/);

      const group = await readGroupSession(page);
      expect(group).toMatchObject({
        role: "host",
        competition: true,
        visibility: "public",
        sharedRoundVersion: 1,
        sharedEventCount: 0,
      });
      const publicRooms = await page.request.get(`/api/course-twins/${courseId}/rooms/public`);
      expect(publicRooms.status()).toBe(200);
      await expect(publicRooms.json()).resolves.toMatchObject({
        rooms: expect.arrayContaining([expect.objectContaining({ id: group.roomId })]),
      });
      await page.getByLabel("Group chat message").fill("Course Twin browser chat verified");
      await page.getByRole("button", { name: "Send message" }).click();
      await expect(page.getByText("Course Twin browser chat verified")).toBeVisible({
        timeout: 10_000,
      });
      await page.context().grantPermissions(["microphone"], { origin: new URL(page.url()).origin });
      await page.getByRole("button", { name: "Enable voice" }).click();
      await expect(page.getByRole("button", { name: "Voice on" })).toBeVisible({
        timeout: 10_000,
      });
      const sharedResult = await page.request.post(
        `/api/course-twins/rooms/${group.roomId}/shared-round/events`,
        {
          data: {
            expectedVersion: group.sharedRoundVersion,
            event: {
              type: "round.abandoned",
              clientEventId: crypto.randomUUID(),
              payload: { reason: "Course Twin shared-round E2E" },
            },
          },
        },
      );
      expect(sharedResult.status()).toBe(201);
      const shared = await sharedResult.json();
      expect(shared.room.finalEventHash).toMatch(/^[0-9a-f]{64}$/);
      const ledger = await page.request.get(
        `/api/course-twins/rooms/${group.roomId}/shared-round/events`,
      );
      expect(ledger.status()).toBe(200);
      await expect(ledger.json()).resolves.toMatchObject({
        events: [{ sequence: 1, previousHash: null, eventType: "round.abandoned" }],
      });
    }

    await page.getByRole("button", { name: "Cart" }).filter({ visible: true }).click();
    const beforeCart = await readExplorationPosition(page);
    await page.keyboard.down("ArrowUp");
    try {
      await expect.poll(() => readExplorationPosition(page)).not.toEqual(beforeCart);
    } finally {
      await page.keyboard.up("ArrowUp");
    }
    if (testInfo.project.name === "chromium") {
      await page.getByRole("button", { name: "Leave group" }).click();
      await expect(page.getByRole("button", { name: "Start group session" })).toBeVisible({
        timeout: 30_000,
      });
    }

    const bootleSessionId = localFixtures.get(page)?.sessionId;
    expect(bootleSessionId).toBeTruthy();
    await page.goto(`/rounds/${bootleSessionId}`, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    await expectPageReady(page, /Round review|Aintree Golf Centre/i);

    const replayPilotLink = page.getByRole("link", {
      name: "Open 3D replay",
      exact: true,
    });
    await expect(replayPilotLink).toBeVisible();
    await expect(replayPilotLink).toHaveAttribute(
      "href",
      /^\/play\/[0-9a-f-]+\?sessionId=[0-9a-f-]+$/,
    );
    const replayHref = await replayPilotLink.getAttribute("href");
    await page.goto(`${replayHref}&quality=balanced`);
    await expect(page).toHaveURL(/\/play\/[0-9a-f-]+\?sessionId=[0-9a-f-]+&quality=balanced$/);
    await page
      .getByRole("button", { name: "Open replay selection" })
      .filter({ visible: true })
      .click();
    await expect(
      page.getByRole("button", { name: "View shot 1", exact: true }).first(),
    ).toBeVisible();
  });

  test("opens the existing Aintree course as a nine-hole Grade B twin", async ({ page }) => {
    test.setTimeout(120_000);
    skipWhenNoAuth();
    const aintreeCourseId = "4de11156-16fd-4a36-84e0-fadda53456b0";

    const manifestResponse = await page.request.get(
      `/api/course-twins/${aintreeCourseId}/manifest`,
    );
    expect(manifestResponse.status()).toBe(200);
    await expect(manifestResponse.json()).resolves.toMatchObject({
      course: { id: aintreeCourseId, name: "Aintree Golf Centre" },
      quality: { grade: "B", mappedHoles: 9, verified: false },
    });

    await page.goto("/course-twins", {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    await expectPageReady(page, /Course Twin/i);
    await expect(page.getByRole("heading", { name: "Course Twin", exact: true })).toBeVisible();
    const aintreeCard = page
      .locator('[data-slot="card"]')
      .filter({ hasText: "Aintree Golf Centre" });
    await expect(aintreeCard).toBeVisible();
    await expect(aintreeCard.getByText("Grade B")).toBeVisible();
    await aintreeCard.getByRole("link", { name: "Open Course Twin" }).click();
    await expect(page).toHaveURL(`/play/${aintreeCourseId}`);
    await expectPageReady(page, /Aintree Golf Centre/i);
    await expect(
      page.getByRole("table", { name: /Aintree Golf Centre Course Twin holes/ }).getByRole("row", {
        name: /^9\s/,
      }),
    ).toBeAttached();
    await expect(page.locator("canvas")).toBeVisible();
  });

  test("keeps a readable low-power 2D fallback without loading WebGL", async ({ page }) => {
    test.setTimeout(120_000);
    skipWhenNoAuth();
    const aintreeCourseId = "4de11156-16fd-4a36-84e0-fadda53456b0";
    await page.setViewportSize({ width: 320, height: 568 });

    await page.goto(
      `/surface/companion?next=${encodeURIComponent(`/play/${aintreeCourseId}?quality=2d`)}`,
      {
        waitUntil: "domcontentloaded",
        timeout: 90_000,
      },
    );
    await expectPageReady(page, /Aintree Golf Centre/i);

    const fallback = page.getByRole("region", { name: "2D Course Twin", exact: true });
    await expect(fallback).toBeVisible();
    await expect(fallback.getByText("Course Twin · map view", { exact: true })).toBeVisible();
    await expect(fallback.getByRole("img", { name: "Hole 1 estimated outline" })).toBeVisible();
    await expect(fallback.getByRole("link", { name: "Club strategy", exact: true })).toBeVisible();
    const enable3d = fallback.getByRole("button", { name: "Open balanced 3D course view" });
    await expect(enable3d).toBeVisible();
    for (let hole = 1; hole <= 9; hole++) {
      await expect(
        fallback.getByRole("heading", { name: `Hole ${hole}`, exact: true }),
      ).toBeVisible();
      await expect(
        fallback.getByRole("heading", { name: `Hole ${hole}`, exact: true }),
      ).toBeInViewport();
      if (hole < 9)
        await fallback
          .getByRole("navigation", { name: "Hole navigation" })
          .getByRole("button", { name: "Next", exact: true })
          .click();
    }
    await expect(
      fallback
        .getByRole("navigation", { name: "Hole navigation" })
        .getByRole("button", { name: "Next", exact: true }),
    ).toBeDisabled();
    await expect(enable3d).toBeInViewport();
    const layout = await fallback.evaluate((element) => ({
      bodyMode: document.body.dataset.mobileImmersive,
      mainViewport: element.closest("main")?.dataset.courseTwinViewport,
      pageWidth: document.documentElement.scrollWidth,
    }));
    expect(layout).toMatchObject({ bodyMode: "course-twin", mainViewport: "true" });
    expect(layout.pageWidth).toBeLessThanOrEqual(320);
    await expect(page.locator("canvas")).toHaveCount(0);
  });

  test("keeps Course Twin full-screen with every mobile control inside the viewport", async ({
    page,
  }, testInfo) => {
    test.setTimeout(420_000);
    test.skip(testInfo.project.name !== "chromium", "The viewport matrix runs once in Chromium.");
    skipWhenNoAuth();

    const courseId = "4de11156-16fd-4a36-84e0-fadda53456b0";
    const mobileViewports = [
      { width: 320, height: 568, maxBottomStackRatio: 0.34 },
      { width: 390, height: 844, maxBottomStackRatio: 0.23 },
      { width: 430, height: 932, maxBottomStackRatio: 0.23 },
      { width: 844, height: 390, maxBottomStackRatio: 0.32 },
    ] as const;

    // Compact shot controls are shown for an active round; a clean account
    // otherwise correctly sees the taller round setup form.
    const createRound = await page.request.post(`/api/course-twins/${courseId}/rounds`, {
      data: {
        mode: "play",
        holeCount: 9,
        startingHole: 1,
        rules: {
          windSpeedMph: 0,
          windDirectionDeg: 0,
          greenRule: "automatic_putts",
          mulligansAllowed: true,
          competition: false,
        },
      },
    });
    expect(createRound.status()).toBe(201);

    await page.setViewportSize(mobileViewports[0]);
    await page.goto(`/play/${courseId}?quality=balanced`, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    await expectPageReady(page, /Aintree Golf Centre/i);

    for (const viewport of mobileViewports) {
      await page.setViewportSize(viewport);
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          }),
      );
      await expect(page).toHaveURL(new RegExp(`/play/${courseId}(?:\\?|$)`));

      const immersiveViewport = page.locator("[data-course-twin-viewport]");
      const stage = page.locator("[data-course-twin-stage]");
      const canvas = stage.locator("canvas");
      const exit = page.getByRole("link", { name: "Exit Course Twin" });
      const mobileChrome = page.locator("[data-course-twin-mobile-chrome]");
      const course = mobileChrome.getByRole("button", { name: "Open Course Twin settings" });
      const details = mobileChrome.getByRole("button", { name: "Open advanced controls" });
      const modeDock = page.locator("[data-course-twin-mode-dock]");
      const actionTray = page.locator("[data-course-twin-action-tray]");

      await expect(immersiveViewport).toBeVisible();
      await expect(stage).toBeVisible();
      await expect(canvas).toBeVisible({ timeout: 30_000 });
      await expect(exit).toBeVisible();
      await expect(course).toBeVisible();
      await expect(details).toBeVisible();
      await expect(modeDock).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Mobile primary" })).toHaveCount(0);
      await expect(page.getByRole("banner", { name: "Mobile app bar" })).toHaveCount(0);

      const layout = await readImmersiveCourseTwinLayout(page);
      expect(layout.pageHeight).toBeLessThanOrEqual(viewport.height + 2);
      expect(layout.pageWidth).toBeLessThanOrEqual(viewport.width + 2);
      expect(layout.scrollX).toBe(0);
      expect(layout.scrollY).toBe(0);
      expectBoxFillsViewport(layout.viewport, viewport);
      expectBoxFillsViewport(layout.stage, viewport);
      expectBoxFillsViewport(layout.canvas, viewport);
      expectBoxInsideViewport(layout.exit, viewport, 44);
      expectBoxInsideViewport(layout.course, viewport, 44);
      expectBoxInsideViewport(layout.details, viewport, 44);
      expectBoxInsideViewport(layout.modeDock, viewport);
      expect(layout.modeDockScrollWidth).toBeLessThanOrEqual(layout.modeDockClientWidth + 1);
      expect(layout.modes.map((item) => item.label)).toEqual(["Plan", "Replay", "Play"]);
      for (const modeControl of layout.modes) {
        expectBoxInsideViewport(modeControl.box, viewport, 44);
      }

      for (const label of ["Plan", "Replay", "Play"]) {
        const modeControl = modeDock.getByRole("radio", { name: label, exact: true });
        await expect(modeControl).toBeVisible();
      }

      if (viewport.width === 320) {
        // Scrubbing the tour must not advance the round or leave the shot HUD trapped.
        const plan = modeDock.getByRole("radio", { name: "Plan", exact: true });
        await plan.click();
        const fly = page.getByRole("button", { name: "Flyover", exact: true });
        await expect(fly).toBeVisible({ timeout: 30_000 });
        await fly.click();
        const tour = page.getByRole("region", { name: "Hole flyover" });
        await expect(tour).toBeInViewport({ ratio: 1 });
        const slider = tour.getByRole("slider", { name: "Flyover position" });
        await slider.press("End");
        await expect(slider).toHaveValue("1000");
        await expect(tour.getByRole("button", { name: "Replay flyover" })).toBeVisible();
        const light = tour.getByRole("button", { name: "Golden hour" });
        const daylight = await light.getAttribute("aria-pressed");
        await light.click();
        await expect(light).toHaveAttribute("aria-pressed", daylight === "true" ? "false" : "true");
        await light.click();
        await tour.getByRole("button", { name: "Exit flyover" }).click();
        await expect(fly).toBeFocused();
        await expect(plan).toHaveAttribute("aria-checked", "true");
      }

      const playMode = modeDock.getByRole("radio", { name: "Play", exact: true });
      if ((await playMode.getAttribute("aria-checked")) !== "true") await playMode.click();
      await expect(playMode).toHaveAttribute("aria-checked", "true");
      await expect(actionTray).toBeVisible();
      await expect(
        actionTray.getByRole("combobox", { name: "Club and median carry in yards" }),
      ).toBeVisible();
      const shotLabel = actionTray.locator("[data-course-twin-shot-label]");
      await expect(shotLabel).toBeVisible();
      await expect(shotLabel).toContainText(/Saved swing|Scaled swing/);

      const compactLayout = await readCompactPlayLayout(page);
      expectBoxInsideViewport(compactLayout.actionTray, viewport);
      expectBoxInsideViewport(compactLayout.modeDock, viewport);
      expect(compactLayout.bottomStackRatio).toBeLessThanOrEqual(viewport.maxBottomStackRatio);
      expect(compactLayout.actionTrayScrollHeight).toBeLessThanOrEqual(
        compactLayout.actionTrayClientHeight + 1,
      );
      expect(compactLayout.actionTrayScrollWidth).toBeLessThanOrEqual(
        compactLayout.actionTrayClientWidth + 1,
      );
      expect(compactLayout.modeDockScrollHeight).toBeLessThanOrEqual(
        compactLayout.modeDockClientHeight + 1,
      );
      expect(compactLayout.modeDockScrollWidth).toBeLessThanOrEqual(
        compactLayout.modeDockClientWidth + 1,
      );
      expect(compactLayout.shotLabelVisible).toBe(true);
      expect(compactLayout.shotLabelText).toMatch(/Saved swing|Scaled swing/);
      expect(compactLayout.interactiveControls.length).toBeGreaterThan(0);
      for (const control of compactLayout.interactiveControls) {
        expectBoxInsideViewport(control.box, viewport, 44, 44);
        expectBoxInsideBox(control.box, compactLayout.actionTray);
      }

      if (viewport.width === 390) {
        const shotControls = page.locator("[data-course-twin-shot-controls]");
        await playMode.click();
        await expect(shotControls).toBeVisible();
        await expect(shotControls.getByRole("button", { name: /^Play / }).first()).toBeInViewport({
          ratio: 1,
        });
        await page.keyboard.press("Escape");
        await expect(shotControls).toBeHidden();
        await expect(playMode).toBeFocused();
        await details.click();
        await expect(shotControls).toBeVisible();
        await expect(page.getByRole("dialog")).toBeVisible();
        const closeDetails = page.getByRole("button", { name: "Close analysis controls" });
        await expect(closeDetails).toBeFocused();
        await expect
          .poll(async () => {
            const box = await readLocatorBox(page.getByRole("dialog"));
            return box.y + box.height;
          })
          .toBeLessThanOrEqual(viewport.height + 1);
        expectBoxInsideViewport(await readLocatorBox(page.getByRole("dialog")), viewport);
        await page.keyboard.press("Escape");
        await expect(shotControls).toBeHidden();
        await expect(details).toBeFocused();

        await course.click();
        const primaryControls = page.locator("[data-course-twin-primary-controls]");
        await expect(primaryControls).toBeVisible();
        await primaryControls.getByRole("button", { name: "Explore", exact: true }).click();
        await expect.poll(() => readRuntimeMode(page)).toBe("explore");
        const exploreMovement = page.getByRole("group", { name: "Explore movement" });
        await expect(exploreMovement).toBeVisible();
        await expect(exploreMovement.getByRole("button", { name: "Forward" })).toBeVisible();
      }
    }

    await Promise.all([
      page.waitForURL(/\/course-twins$/),
      page.getByRole("link", { name: "Exit Course Twin" }).click({ noWaitAfter: true }),
    ]);

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(`/play/${courseId}?quality=balanced`, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    // The resumed round opens a modal. The underlying page is deliberately inert.
    const resumedPanel = page.getByRole("dialog", { name: "Shot controls" });
    await expect(resumedPanel).toBeVisible({ timeout: 30_000 });
    await expect(resumedPanel.getByRole("button", { name: /^Play / }).first()).toBeInViewport({
      ratio: 1,
    });
    await expect(page.locator("[data-desktop-workbench-hydrated]")).toHaveAttribute(
      "data-desktop-workbench-hydrated",
      "true",
    );
    await expect(page.getByRole("link", { name: "Exit Course Twin" })).toBeHidden();
    await expect(page.locator("[data-course-twin-mobile-chrome]")).toBeHidden();
    await expect(page.locator("[data-course-twin-action-tray]")).toBeHidden();
    await expect(page.locator("[data-course-twin-mode-dock]")).toBeHidden();
    await expect(page.locator("[data-course-twin-shot-label]")).toBeHidden();
    await expect(page.locator("[data-course-twin-stage] canvas")).toBeVisible({ timeout: 30_000 });
    const desktopMetrics = await page.evaluate(() => {
      const root = document.documentElement;
      const viewport = document.querySelector<HTMLElement>("[data-course-twin-viewport]");
      return {
        pageWidth: root.scrollWidth,
        viewportWidth: window.innerWidth,
        viewportPosition: viewport ? getComputedStyle(viewport).position : null,
      };
    });
    expect(desktopMetrics.pageWidth).toBeLessThanOrEqual(desktopMetrics.viewportWidth + 2);
    expect(desktopMetrics.viewportPosition).not.toBe("fixed");
  });

  test("keeps desktop Course Twin controls unobstructed", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    test.skip(testInfo.project.name !== "chromium", "The desktop HUD check runs once in Chromium.");
    skipWhenNoAuth();

    const courseId = "4de11156-16fd-4a36-84e0-fadda53456b0";
    await page.setViewportSize({ width: 1792, height: 1029 });
    await page.goto(`/play/${courseId}?quality=balanced`, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    await expectPageReady(page, /Aintree Golf Centre/i);

    const visibleModeDock = page.locator("[data-course-twin-runtime-mode-dock]:visible");
    await expect(visibleModeDock).toHaveCount(1);

    const openAnalysis = page
      .getByRole("button", { name: /Open (replay selection|advanced controls)/ })
      .filter({ visible: true });
    await expect(openAnalysis).toHaveCount(1);
    await openAnalysis.click();

    const shotControls = page.locator("[data-course-twin-shot-controls]");
    await expect(shotControls).toBeVisible();

    const controlSurfaces = {
      shotControls,
      holeHud: page.locator("[data-course-twin-hole-hud]:visible"),
      modeDock: visibleModeDock,
      currentPlan: page.locator("[data-course-twin-current-plan]"),
      holeNav: page.locator("[data-course-twin-hole-nav]"),
    };
    const boxes = {
      shotControls: await readLocatorBox(controlSurfaces.shotControls),
      holeHud: await readLocatorBox(controlSurfaces.holeHud),
      modeDock: await readLocatorBox(controlSurfaces.modeDock),
      currentPlan: await readLocatorBox(controlSurfaces.currentPlan),
      holeNav: await readLocatorBox(controlSurfaces.holeNav),
    };

    expectBoxesNotToOverlap(boxes.shotControls, boxes.holeHud);
    expectBoxesNotToOverlap(boxes.shotControls, boxes.modeDock);
    expectBoxesNotToOverlap(boxes.shotControls, boxes.currentPlan);
    expectBoxesNotToOverlap(boxes.shotControls, boxes.holeNav);
    expectBoxesNotToOverlap(boxes.holeHud, boxes.modeDock);
    expectBoxesNotToOverlap(boxes.holeHud, boxes.currentPlan);
    expectBoxesNotToOverlap(boxes.modeDock, boxes.currentPlan);
    expectBoxesNotToOverlap(boxes.currentPlan, boxes.holeNav);
    expectBoxesNotToOverlap(
      boxes.currentPlan,
      await readLocatorBox(page.locator("[data-course-twin-desktop-nav]")),
    );
  });

  test("starts Bootle's 18-hole My Bag round from the phone controls", async ({ page }, info) => {
    test.setTimeout(120_000);
    test.skip(!hasLocalAuthBypass, "Requires a disposable local golfer.");
    const courseId = "9beb5429-67e4-4f4e-a187-adbe0df74b62";
    localFixtures.set(
      page,
      await prepareFlightPathFixture(page, String(info.project.use.baseURL), true),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(
      `/surface/companion?next=${encodeURIComponent(`/play/${courseId}?mode=play&quality=balanced`)}`,
      { waitUntil: "domcontentloaded" },
    );
    await expectPageReady(page, /Bootle Golf Course/i);
    await page.getByRole("button", { name: "Set up round" }).click();
    const start = page.getByRole("button", { name: "Start 18-hole My Bag round" });
    await expect(start).toBeEnabled();
    await start.click();
    await expect
      .poll(() => readRoundLedger(page))
      .toMatchObject({
        mode: "play",
        status: "in_progress",
        holeCount: 18,
        currentHole: 1,
      });
    const tray = page.locator("[data-course-twin-action-tray]");
    const play = tray.getByRole("button", { name: /^Play / });
    await expect(play).toBeEnabled({ timeout: 30_000 });
    const label = tray.locator("[data-course-twin-shot-label]");
    await expect(label).toContainText("Saved swing");
    await expect(tray.getByRole("button", { name: "Full", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await play.click();
    await expect(label).toContainText(/#\d+/);
    await expect(label).not.toContainText("Scaled");
    await expect.poll(async () => (await readRoundLedger(page)).version).toBeGreaterThan(1);
  });

  test("offers Plan on a planning-only course without starting an unsupported round", async ({
    page,
  }, info) => {
    test.skip(!hasLocalAuthBypass, "Requires a disposable local golfer.");
    const courseId = "4cdf3280-af61-44a4-9b7d-5953042f1cd9";
    localFixtures.set(
      page,
      await prepareFlightPathFixture(page, String(info.project.use.baseURL), true),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(
      "/surface/companion?next=" +
        encodeURIComponent("/play/" + courseId + "?mode=play&quality=balanced"),
      { waitUntil: "domcontentloaded" },
    );
    await expectPageReady(page, /Blackwell Golf Club/i);
    const tray = page.locator("[data-course-twin-action-tray]");
    await expect(tray).toContainText("My Bag unavailable");
    await expect(page.getByRole("button", { name: "Set up round" })).toHaveCount(0);
    await tray.getByRole("button", { name: "Open Plan" }).click();
    await expect.poll(() => readRuntimeMode(page)).toBe("strategy");
  });

  test("limits My Bag swings to the last three months on start and resume, independent of Plan", async ({
    page,
    isMobile,
    hasTouch,
  }, info) => {
    test.setTimeout(120_000);
    test.skip(!hasLocalAuthBypass, "Requires the disposable local flight-path fixture.");
    const fixture = await prepareFlightPathFixture(page, String(info.project.use.baseURL));
    const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
    const courseId = "9beb5429-67e4-4f4e-a187-adbe0df74b62";
    const path = `/api/course-twins/${courseId}/rounds`;
    try {
      // All three were imported together, but only one was hit in the eligible window.
      await sql`update fkh_shots set shot_at = case shot_number
        when 1 then now() - interval '4 months'
        when 2 then now() - interval '70 days'
        else now() + interval '1 day' end
        where session_id = ${fixture.sessionId!}`;
      const created = await page.request.post(path, {
        data: {
          mode: "play",
          holeCount: 18,
          startingHole: 1,
          rules: {
            windSpeedMph: 0,
            windDirectionDeg: 0,
            greenRule: "automatic_putts",
            mulligansAllowed: true,
            competition: false,
          },
        },
      });
      expect(created.status()).toBe(201);
      const round = await created.json();
      expect(round.playShots).toMatchObject([{ shotNumber: 2, kind: "full", clubType: "7 Iron" }]);

      // This golfer has a single playable swing, too little data for Plan.
      const surface = isMobile ? "companion" : "workbench";
      const route = `/play/${courseId}?mode=strategy&quality=2d`;
      await page.goto(`/surface/${surface}?next=${encodeURIComponent(route)}`, {
        waitUntil: "domcontentloaded",
      });
      const play3d = page.getByRole("button", { name: "Play 3D", exact: true });
      if (hasTouch) await play3d.tap();
      else await play3d.click();
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === "/play/" + courseId &&
          url.searchParams.get("quality") === "balanced" &&
          url.searchParams.get("mode") === "play",
      );
      const controls = page.locator(
        isMobile ? "[data-course-twin-action-tray]" : "[data-course-twin-shot-controls]",
      );
      const play = controls.getByRole("button", { name: "Play shot · 7 Iron", exact: true });
      await expect(play).toBeEnabled({ timeout: 30_000 });
      await expect(play).toBeInViewport({ ratio: 1 });
      const saved = page.waitForResponse(
        (response) =>
          response.url().endsWith(`/api/course-twins/rounds/${round.id}/events`) &&
          response.request().postDataJSON().event.type === "shot.accepted",
      );
      if (hasTouch) await play.tap();
      else await play.click();
      expect((await saved).status()).toBe(201);
      await expect.poll(async () => (await readRoundLedger(page))?.version).toBe(round.version + 1);

      // The swing expires before the next visit. Keep the saved result and show
      // the player what to do instead of offering a button that cannot fire.
      await sql`update fkh_shots set shot_at = now() - interval '4 months'
        where session_id = ${fixture.sessionId!} and shot_number = 2`;
      const resumed = await page.request.get(path);
      expect(resumed.status()).toBe(200);
      expect(await resumed.json()).toMatchObject({
        id: round.id,
        playShots: [],
        summary: { acceptedShots: [{ shotNumber: 1, clubType: "7 Iron" }] },
      });
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(controls.getByRole("link", { name: /Import/ })).toHaveAttribute(
        "href",
        "/import",
        { timeout: 30_000 },
      );
      await expect(play).toHaveCount(0);
      expect((await readRoundLedger(page)).version).toBe(round.version + 1);
    } finally {
      await sql.end();
      await fixture();
    }
  });

  test("tees off once after resuming the back nine on TPC Sawgrass 11", async ({
    page,
    isMobile,
    hasTouch,
  }, info) => {
    test.setTimeout(120_000);
    test.skip(!hasLocalAuthBypass, "Requires a disposable local golfer.");
    const courseId = "25c03168-562f-4651-8a48-c0111babc752";
    localFixtures.set(
      page,
      await prepareFlightPathFixture(page, String(info.project.use.baseURL), true),
    );
    const round = await setUpGreenApproach(page, courseId, "green", "automatic_putts", 10);
    await page.goto(`/play/${courseId}?mode=play&quality=balanced`, {
      waitUntil: "domcontentloaded",
    });
    await expect
      .poll(() => readRoundLedger(page), { timeout: 30_000 })
      .toMatchObject({
        currentHole: 11,
        sync: "ready",
      });
    await page.reload({ waitUntil: "domcontentloaded" });
    const controls = page.locator(
      isMobile ? "[data-course-twin-action-tray]" : "[data-course-twin-shot-controls]",
    );
    const play = controls.getByRole("button", { name: "Play shot · Driver", exact: true });
    await expect(play).toBeEnabled({ timeout: 30_000 });
    await expect
      .poll(() => readRoundLedger(page))
      .toMatchObject({ id: round.id, currentHole: 11, sync: "ready" });
    if (hasTouch) await play.tap();
    else await play.click();
    await expect
      .poll(
        async () => {
          const saved = await page.request.get(`/api/course-twins/rounds/${round.id}`);
          return (await saved.json()).summary.acceptedShots;
        },
        { timeout: 30_000 },
      )
      .toMatchObject([
        { holeNumber: 10, shotNumber: 1 },
        { holeNumber: 11, shotNumber: 1, clubType: "Driver" },
      ]);
  });

  test("starts, resumes and safely abandons a persisted My Bag round", async ({
    page,
    isMobile,
    hasTouch,
  }) => {
    test.setTimeout(180_000);
    skipWhenNoAuth();
    const courseId = "4de11156-16fd-4a36-84e0-fadda53456b0";

    const existingResponse = await page.request.get(`/api/course-twins/${courseId}/rounds`);
    expect(existingResponse.status()).toBe(200);
    const existing = await existingResponse.json();
    if (existing?.id) {
      const abandonResponse = await page.request.post(
        `/api/course-twins/rounds/${existing.id}/events`,
        {
          data: {
            expectedVersion: existing.version,
            event: {
              type: "round.abandoned",
              clientEventId: crypto.randomUUID(),
              payload: { reason: "Course Twin E2E cleanup" },
            },
          },
        },
      );
      expect([200, 201]).toContain(abandonResponse.status());
    }

    await page.goto(`/play/${courseId}?quality=balanced`, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    await expectPageReady(page, /Aintree Golf Centre/i);
    const modeDock = page.locator(
      isMobile ? "[data-course-twin-mode-dock]" : "[data-course-twin-runtime-mode-dock]:visible",
    );
    const playMode = modeDock.getByRole("radio", { name: "Play", exact: true });
    await playMode.click();
    if (isMobile) await page.getByRole("button", { name: "Set up round" }).click();
    await expect(page.getByText("Start My Bag test round")).toBeVisible();
    const front = page.getByRole("button", { name: "Front 9" });
    const back = page.getByRole("button", { name: "Back 9" });
    await back.click();
    await expect(back).toHaveAttribute("aria-pressed", "true");
    await expect(front).toHaveAttribute("aria-pressed", "false");
    await front.click();
    await expect(front).toHaveAttribute("aria-pressed", "true");
    await expect(back).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: "8 mph" }).click();
    await page.getByRole("button", { name: "From W" }).click();
    await page.getByRole("button", { name: "Start 9-hole My Bag round" }).click();
    const open = page.getByRole("button", {
      name: isMobile ? "Open advanced controls" : "Open shot controls",
    });
    if (isMobile) {
      await expect(
        page.locator("[data-course-twin-action-tray]").getByRole("button", { name: /^Play shot/ }),
      ).toBeEnabled({ timeout: 30_000 });
      await open.click();
    }
    await expect(page.getByText("Course Twin strategy sandbox")).toBeVisible({ timeout: 30_000 });

    await expect
      .poll(() => readRoundLedger(page))
      .toMatchObject({
        mode: "play",
        status: "in_progress",
        holeCount: 9,
        currentHole: 1,
        rules: { windSpeedMph: 8, windDirectionDeg: 270 },
      });
    const round = await readRoundLedger(page);
    expect(round).toBeTruthy();

    await expect
      .poll(
        async () => {
          const response = await page.request.get(`/api/course-twins/${courseId}/rounds`);
          if (!response.ok()) return null;
          const persisted = await response.json();
          return persisted?.id ?? null;
        },
        { timeout: 30_000 },
      )
      .toBe(round.id);

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect
      .poll(() => readRoundLedger(page), { timeout: 30_000 })
      .toMatchObject({
        id: round.id,
        status: "in_progress",
        sync: "ready",
      });
    const resumed = await readRoundLedger(page);
    expect(resumed.id).toBe(round.id);
    expect(resumed.version).toBe(round.version);
    const panel = page.locator("[data-course-twin-shot-controls]");
    const takeShot = panel.getByRole("button", { name: /^Play shot/ }).first();
    if (isMobile) await open.click();
    await expect(takeShot).toBeInViewport({ ratio: 1, timeout: 30_000 });
    await panel.getByRole("button", { name: "Close analysis controls" }).click();
    await expect(open).toBeInViewport({ ratio: 1 });
    await playMode.click();
    await expect(takeShot).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await open.click();
    await expect(takeShot).toBeInViewport({ ratio: 1 });
    expect((await readRoundLedger(page)).version).toBe(round.version);

    const invalidResult = await page.request.post(`/api/course-twins/rounds/${resumed.id}/events`, {
      data: {
        expectedVersion: resumed.version,
        event: {
          type: "hole.completed",
          clientEventId: crypto.randomUUID(),
          payload: {
            holeNumber: 1,
            par: 3,
            yards: 390,
            strokes: 2,
            putts: 2,
            penalties: 1,
            fairwayHit: null,
            gir: null,
          },
        },
      },
    });
    expect(invalidResult.status()).toBe(422);

    if (hasLocalAuthBypass) {
      // The fixture's 7 Iron has twenty distinct saved rows, numbered 21–40.
      await panel.getByRole("button", { name: "Select 7 Iron for virtual shot" }).click();
      const play = panel.getByRole("button", { name: "Play shot · 7 Iron", exact: true });
      if (hasTouch) await play.tap();
      else await play.click();
      if (isMobile)
        await expect(page.locator("[data-course-twin-shot-label]")).toContainText(
          /7 Iron · .*#\d+/,
        );
      else await expect(page.getByText(/Saved shot · .+#\d+/)).toBeVisible();
      await page.getByRole("button", { name: "Skip to finish" }).click();
      await open.click();
      await expect(panel.getByText("Saved shot", { exact: true })).toBeVisible();
      await expect
        .poll(async () => (await readRoundLedger(page)).version)
        .toBeGreaterThan(resumed.version);
      const result = await page.request.get(`/api/course-twins/rounds/${resumed.id}`);
      const { summary } = await result.json();
      expect(summary.acceptedShots).toHaveLength(1);
      const draw = await page.evaluate(
        () =>
          JSON.parse(
            (
              window as typeof window & { render_game_to_text?: () => string }
            ).render_game_to_text?.() ?? "{}",
          ).virtualRound.sampledShot,
      );
      const index = draw.recordedNumber - 21;
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(20);
      const side = [-5, 6, 0][index % 3];
      const carry = 150 + (index % 6);
      expect(draw).toMatchObject({
        scaled: false,
        carryYd: carry,
        sideYd: side,
        spinAxisDeg: side,
      });
      expect(summary.acceptedShots[0]).toMatchObject({
        clubType: "7 Iron",
        source: "modelled",
        metrics: {
          carryYd: carry,
          ballSpeedMph: 105,
          clubSpeedMph: 105 / 1.4,
          launchAngleDeg: 18,
          launchDirectionDeg: side / 5,
          spinRate: 4500,
          spinAxis: side,
          recordedFlight: { sideCarryYd: side, apexFt: 85 },
        },
      });
    }

    const abandonResult = await page.request.post(`/api/course-twins/rounds/${resumed.id}/events`, {
      data: {
        expectedVersion: (await readRoundLedger(page)).version,
        event: {
          type: "round.abandoned",
          clientEventId: crypto.randomUUID(),
          payload: { reason: "Course Twin E2E completed" },
        },
      },
    });
    expect([200, 201]).toContain(abandonResult.status());
    await expect(
      page.request.get(`/api/course-twins/${courseId}/rounds`).then((response) => response.json()),
    ).resolves.toBeNull();
  });

  for (const greenRule of ["manual_putts", "automatic_putts"] as const) {
    test(`reviews a chip landing on mobile without scoring it twice (${greenRule})`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      test.skip(!hasLocalAuthBypass, "The synthetic approach requires an isolated local golfer.");
      const courseId = "4de11156-16fd-4a36-84e0-fadda53456b0";
      const manual = greenRule === "manual_putts";
      const viewport = manual ? { width: 320, height: 568 } : { width: 568, height: 320 };
      const round = await setUpGreenApproach(page, courseId, "fairway", greenRule);
      const attempts: string[] = [];
      if (!manual) {
        // The server commits the hole but the response is lost on the phone.
        // Retrying must reuse that save, without playing or scoring it again.
        await page.route(`**/api/course-twins/rounds/${round.id}/events`, async (route) => {
          const { event } = route.request().postDataJSON();
          if (event.type === "hole.completed") {
            attempts.push(event.clientEventId);
            if (attempts.length === 1) {
              const response = await route.fetch();
              expect(response.ok()).toBe(true);
              await route.fulfill({
                status: 503,
                json: { error: "Connection lost after saving." },
              });
              return;
            }
          }
          await route.continue();
        });
      }
      await page.setViewportSize(viewport);
      await page.goto(
        `/surface/companion?next=${encodeURIComponent(`/play/${courseId}?mode=play&quality=balanced`)}`,
        { waitUntil: "domcontentloaded" },
      );
      await expectPageReady(page, /Aintree Golf Centre/i);
      const controls = page.locator("[data-course-twin-action-tray]");
      const shots = controls.getByRole("group", { name: "Shot type" });
      await expect(shots.getByRole("button")).toHaveText(["Full", "Half", "Pitch", "Chip"], {
        timeout: 30000,
      });
      await expect(shots.getByRole("button", { name: "Chip" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      for (const kind of ["Full", "Half", "Pitch", "Chip"]) {
        const choice = shots.getByRole("button", { name: kind });
        await expect(choice).toBeInViewport({ ratio: 1 });
        await choice.click();
        await expect(choice).toHaveAttribute("aria-pressed", "true");
      }
      await controls.getByRole("button", { name: "Play shot · Pitching Wedge" }).click();
      const watch = controls.getByRole("button", { name: /Watch landing/ });
      await expect(controls.locator("[data-course-twin-shot-label]")).toContainText(
        /Scaled .*#\d+/,
      );
      await expect(watch).toBeVisible({ timeout: 30000 });
      expectBoxInsideViewport(await readLocatorBox(watch), viewport);
      await watch.click();
      const pause = controls.getByRole("button", { name: /Pause/ });
      await expect(controls.locator("[data-course-twin-shot-phase]")).toContainText("0.55×");
      await expect(page.getByRole("button", { name: "Follow ball" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      if (manual) {
        await pause.click();
        await controls.getByRole("button", { name: /Resume/ }).click();
        await controls.getByRole("button", { name: "Skip to finish" }).click();
        await controls.getByRole("button", { name: "Line up putt" }).click();
        await expect(controls.getByLabel("Putt aim")).toBeVisible();
        await expect(controls.getByLabel("Putt pace")).toHaveValue("100");
        await expect(controls.getByText(/Approx\..*cm|Approx\..*Level/)).toBeVisible();
        await expect.poll(async () => (await readManualPutting(page))?.status).toBe("ready");
      } else {
        // Let the whole slow-motion replay finish, including the settling
        // delay. The hole can advance only on completion, never mid-roll.
        await expect(controls.locator("[data-course-twin-shot-phase]")).toContainText("Rolling", {
          timeout: 10000,
        });
        expect((await readRoundLedger(page)).currentHole).toBe(1);
        await controls.getByRole("button", { name: "Retry save" }).click({ timeout: 35000 });
        await expect
          .poll(async () => (await readRoundLedger(page))?.currentHole, { timeout: 35_000 })
          .toBe(2);
        expect(attempts).toHaveLength(2);
        expect(attempts[0]).toEqual(attempts[1]);
      }
      const saved = await page.request.get(`/api/course-twins/rounds/${round.id}`);
      expect(saved.status()).toBe(200);
      const { summary } = await saved.json();
      expect(summary.acceptedShots).toHaveLength(2);
      const chip = summary.acceptedShots[1];
      expect(chip).toMatchObject({
        clubType: "Pitching Wedge",
        shotNumber: 2,
        result: { finalSurface: "green" },
      });
      expect(chip.metrics.totalYd).toBeGreaterThan(chip.metrics.carryYd);
      expect(chip.metrics.totalYd).toBeCloseTo(
        Math.hypot(chip.totalEnd[0] - chip.start[0], chip.totalEnd[2] - chip.start[2]) / 0.9144,
        2,
      );
      expect(summary.scorecard).toHaveLength(manual ? 0 : 1);
      if (!manual) expect(summary.scorecard[0].strokes).toBe(2 + summary.scorecard[0].putts);
    });
  }

  test("plays and persists an opt-in manual putt from the mapped Grade B green", async ({
    page,
    isMobile,
    hasTouch,
  }) => {
    test.setTimeout(180_000);
    skipWhenNoAuth();
    const courseId = "4de11156-16fd-4a36-84e0-fadda53456b0";

    const existingResponse = await page.request.get(`/api/course-twins/${courseId}/rounds`);
    expect(existingResponse.status()).toBe(200);
    const existing = await existingResponse.json();
    if (existing?.id) {
      const cleanup = await page.request.post(`/api/course-twins/rounds/${existing.id}/events`, {
        data: {
          expectedVersion: existing.version,
          event: {
            type: "round.abandoned",
            clientEventId: crypto.randomUUID(),
            payload: { reason: "Course Twin manual-putt E2E setup" },
          },
        },
      });
      expect([200, 201]).toContain(cleanup.status());
    }

    const round = await setUpGreenApproach(page, courseId, "green", "manual_putts");
    await page.goto(`/play/${courseId}?quality=balanced`, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    const controls = page.locator(
      isMobile ? "[data-course-twin-action-tray]" : "[data-course-twin-shot-controls]",
    );
    if (isMobile) {
      await expect(controls.getByLabel("Putt aim")).toBeVisible({ timeout: 30_000 });
      await expect(controls.getByText(/Putt 1 · .*ft to cup/i)).toBeAttached();
      await expect(controls.getByText(/Approx\./)).toBeVisible();
    } else {
      await expect(page.getByRole("dialog", { name: "Shot controls" })).toBeVisible({
        timeout: 30_000,
      });
      const puttStatus = controls.getByText(/Approximate green · putt 1/i);
      await puttStatus.scrollIntoViewIfNeeded();
      await expect(puttStatus).toBeVisible({ timeout: 30_000 });
      await expect(controls.getByText(/ft to the cup/i)).toBeVisible();
    }
    const putt = controls.getByRole("button", { name: "Play putt" });
    await expect(putt).toBeEnabled({ timeout: 30_000 });
    await expect(putt).toBeInViewport({ ratio: 1 });
    await expect.poll(async () => (await readManualPutting(page))?.status).toBe("ready");
    if (hasTouch) await putt.tap();
    else await putt.click();
    await expect
      .poll(async () => (await readRoundLedger(page))?.currentHole, { timeout: 30_000 })
      .toBe(2);
    await expect(controls.getByRole("button", { name: /^Play shot/ }).first()).toBeInViewport({
      ratio: 1,
      timeout: 30_000,
    });

    const persistedResponse = await page.request.get(`/api/course-twins/rounds/${round.id}`);
    expect(persistedResponse.status()).toBe(200);
    await expect(persistedResponse.json()).resolves.toMatchObject({
      currentHole: 2,
      summary: {
        acceptedPutts: [{ holeNumber: 1, puttNumber: 1, holed: true }],
        scorecard: [{ holeNumber: 1, strokes: 2, putts: 1 }],
      },
    });

    const activeResponse = await page.request.get(`/api/course-twins/${courseId}/rounds`);
    const active = await activeResponse.json();
    if (active?.id) {
      const abandonResponse = await page.request.post(
        `/api/course-twins/rounds/${active.id}/events`,
        {
          data: {
            expectedVersion: active.version,
            event: {
              type: "round.abandoned",
              clientEventId: crypto.randomUUID(),
              payload: { reason: "Course Twin manual-putt E2E completed" },
            },
          },
        },
      );
      expect([200, 201]).toContain(abandonResponse.status());
    }
  });
});

/** Place the local golfer on the green for a short putt or just outside
 * its edge for a chip. The app then plays and persists the actual stroke. */
async function setUpGreenApproach(
  page: Page,
  courseId: string,
  lie: "fairway" | "green",
  greenRule: "automatic_putts" | "manual_putts",
  startingHole: 1 | 10 = 1,
) {
  const manifestResponse = await page.request.get(`/api/course-twins/${courseId}/manifest`);
  expect(manifestResponse.status()).toBe(200);
  const manifest = (await manifestResponse.json()) as {
    holes: Array<{
      holeNumber: number;
      tee: [number, number, number];
      green: [number, number, number];
    }>;
  };
  const hole = manifest.holes.find((candidate) => candidate.holeNumber === startingHole);
  expect(hole).toBeTruthy();

  const strategyResponse = await page.request.get(
    `/api/course-twins/${courseId}/strategy?holeNumber=${startingHole}`,
  );
  expect(strategyResponse.status()).toBe(200);
  const strategy = (await strategyResponse.json()) as {
    recommended: { clubId: string; clubType: string };
  };
  expect(strategy.recommended?.clubId).toBeTruthy();

  const createResponse = await page.request.post(`/api/course-twins/${courseId}/rounds`, {
    data: {
      mode: "play",
      holeCount: 9,
      startingHole,
      rules: {
        windSpeedMph: 0,
        windDirectionDeg: 0,
        greenRule,
        mulligansAllowed: true,
        competition: false,
      },
    },
  });
  expect(createResponse.status()).toBe(201);
  const round = await createResponse.json();
  const green = hole!.green;
  const distance = Math.hypot(hole!.tee[0] - green[0], hole!.tee[2] - green[2]);
  const greenStart: [number, number, number] =
    lie === "green"
      ? [green[0] + 0.45, green[1], green[2]]
      : [
          green[0] + (21 * (hole!.tee[0] - green[0])) / distance,
          green[1],
          green[2] + (21 * (hole!.tee[2] - green[2])) / distance,
        ];
  const yards = Math.hypot(greenStart[0] - hole!.tee[0], greenStart[2] - hole!.tee[2]) / 0.9144;
  const shotResponse = await page.request.post(`/api/course-twins/rounds/${round.id}/events`, {
    data: {
      expectedVersion: round.version,
      event: {
        type: "shot.accepted",
        clientEventId: crypto.randomUUID(),
        payload: {
          holeNumber: startingHole,
          shotNumber: 1,
          clubId: strategy.recommended.clubId,
          clubType: strategy.recommended.clubType,
          source: "modelled",
          start: hole!.tee,
          carryEnd: greenStart,
          totalEnd: greenStart,
          metrics: {
            carryYd: yards,
            totalYd: yards,
            ballSpeedMph: 128,
            clubSpeedMph: null,
            launchAngleDeg: 16,
            launchDirectionDeg: 0,
            spinRate: 5100,
            spinAxis: 0,
          },
          result: {
            finalSurface: lie,
            penalty: null,
            bounceCount: 2,
          },
        },
      },
    },
  });
  expect(shotResponse.status()).toBe(201);

  return round;
}

async function readExplorationPosition(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const state = JSON.parse(
      (window as typeof window & { render_game_to_text?: () => string }).render_game_to_text?.() ??
        "{}",
    );
    return state.exploration?.position ?? null;
  });
}

async function readRoundLedger(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const state = JSON.parse(
      (window as typeof window & { render_game_to_text?: () => string }).render_game_to_text?.() ??
        "{}",
    );
    return state.roundLedger ?? null;
  });
}

async function readManualPutting(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const state = JSON.parse(
      (window as typeof window & { render_game_to_text?: () => string }).render_game_to_text?.() ??
        "{}",
    );
    return state.manualPutting ?? null;
  });
}

async function readGroupSession(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const state = JSON.parse(
      (window as typeof window & { render_game_to_text?: () => string }).render_game_to_text?.() ??
        "{}",
    );
    return state.exploration?.groupSession ?? null;
  });
}

async function readTerrainStatus(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const state = JSON.parse(
      (window as typeof window & { render_game_to_text?: () => string }).render_game_to_text?.() ??
        "{}",
    );
    return state.terrain?.status ?? null;
  });
}

async function readRuntimeMode(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const state = JSON.parse(
      (window as typeof window & { render_game_to_text?: () => string }).render_game_to_text?.() ??
        "{}",
    );
    return state.mode ?? null;
  });
}

type ElementBox = { x: number; y: number; width: number; height: number };
type TestViewport = { width: number; height: number };

async function readImmersiveCourseTwinLayout(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    window.scrollTo({ top: 500, left: 500, behavior: "instant" });
    const root = document.documentElement;
    const requiredElement = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) throw new Error(`Missing immersive Course Twin element: ${selector}`);
      return element;
    };
    const box = (element: Element) => {
      const rectangle = element.getBoundingClientRect();
      return {
        x: rectangle.x,
        y: rectangle.y,
        width: rectangle.width,
        height: rectangle.height,
      };
    };
    const modeDock = requiredElement("[data-course-twin-mode-dock]");
    return {
      pageHeight: root.scrollHeight,
      pageWidth: root.scrollWidth,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      viewport: box(requiredElement("[data-course-twin-viewport]")),
      stage: box(requiredElement("[data-course-twin-stage]")),
      canvas: box(requiredElement("[data-course-twin-stage] canvas")),
      exit: box(requiredElement("[data-course-twin-exit]")),
      course: box(
        requiredElement(
          '[data-course-twin-mobile-chrome] button[aria-label="Open Course Twin settings"]',
        ),
      ),
      details: box(
        requiredElement(
          '[data-course-twin-mobile-chrome] button[aria-label="Open advanced controls"]',
        ),
      ),
      modeDock: box(modeDock),
      modeDockClientWidth: modeDock.clientWidth,
      modeDockScrollWidth: modeDock.scrollWidth,
      modes: Array.from(modeDock.querySelectorAll("button")).map((button) => ({
        label: button.textContent?.trim() ?? "",
        box: box(button),
      })),
    };
  });
}

async function readCompactPlayLayout(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const requiredElement = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) throw new Error(`Missing compact Course Twin element: ${selector}`);
      return element;
    };
    const box = (element: Element) => {
      const rectangle = element.getBoundingClientRect();
      return {
        x: rectangle.x,
        y: rectangle.y,
        width: rectangle.width,
        height: rectangle.height,
      };
    };
    const isVisible = (element: HTMLElement) => {
      const style = getComputedStyle(element);
      const rectangle = element.getBoundingClientRect();
      return (
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        Number(style.opacity) !== 0 &&
        rectangle.width > 0 &&
        rectangle.height > 0
      );
    };
    const actionTray = requiredElement("[data-course-twin-action-tray]");
    const modeDock = requiredElement("[data-course-twin-mode-dock]");
    const shotLabel = requiredElement("[data-course-twin-shot-label]");
    const actionTrayBox = box(actionTray);
    const modeDockBox = box(modeDock);
    const stackTop = Math.min(actionTrayBox.y, modeDockBox.y);
    const stackBottom = Math.max(
      actionTrayBox.y + actionTrayBox.height,
      modeDockBox.y + modeDockBox.height,
    );

    return {
      actionTray: actionTrayBox,
      modeDock: modeDockBox,
      bottomStackHeight: stackBottom - stackTop,
      bottomStackRatio: (stackBottom - stackTop) / window.innerHeight,
      actionTrayClientHeight: actionTray.clientHeight,
      actionTrayScrollHeight: actionTray.scrollHeight,
      actionTrayClientWidth: actionTray.clientWidth,
      actionTrayScrollWidth: actionTray.scrollWidth,
      modeDockClientHeight: modeDock.clientHeight,
      modeDockScrollHeight: modeDock.scrollHeight,
      modeDockClientWidth: modeDock.clientWidth,
      modeDockScrollWidth: modeDock.scrollWidth,
      shotLabelVisible: isVisible(shotLabel),
      shotLabelText: shotLabel.textContent?.trim() ?? "",
      interactiveControls: Array.from(
        actionTray.querySelectorAll<HTMLElement>("button, select, input, a[href]"),
      )
        .filter(isVisible)
        .map((element) => ({
          tagName: element.tagName.toLowerCase(),
          box: box(element),
        })),
    };
  });
}

async function readLocatorBox(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("Course Twin control surface is not visible.");
  return box;
}

function expectBoxesNotToOverlap(left: ElementBox, right: ElementBox) {
  const overlapWidth = Math.max(
    0,
    Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x),
  );
  const overlapHeight = Math.max(
    0,
    Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y),
  );
  expect(overlapWidth * overlapHeight).toBe(0);
}

function expectBoxInsideViewport(
  box: ElementBox,
  viewport: TestViewport,
  minimumHeight = 0,
  minimumWidth = 0,
) {
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.y).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
  expect(box.height).toBeGreaterThanOrEqual(minimumHeight);
  expect(box.width).toBeGreaterThanOrEqual(minimumWidth);
}

function expectBoxInsideBox(inner: ElementBox, outer: ElementBox) {
  expect(inner.x).toBeGreaterThanOrEqual(outer.x - 1);
  expect(inner.y).toBeGreaterThanOrEqual(outer.y - 1);
  expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 1);
  expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height + 1);
}

function expectBoxFillsViewport(box: ElementBox, viewport: TestViewport) {
  expect(Math.abs(box.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.y)).toBeLessThanOrEqual(1);
  expect(box.width).toBeGreaterThanOrEqual(viewport.width - 2);
  expect(box.height).toBeGreaterThanOrEqual(viewport.height - 2);
}
