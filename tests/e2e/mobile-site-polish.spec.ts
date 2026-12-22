import { expect, test, type Page } from "@playwright/test";
import { prepareFlightPathFixture } from "./flight-path-fixture";
import { hasLocalAuthBypass } from "./helpers";

test.describe("Phone navigation and golf tools", () => {
  test.skip(!hasLocalAuthBypass, "Requires the isolated local golfer fixture.");
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });

  async function openPage(page: Page, path: string) {
    await page.goto("/surface/companion?next=" + encodeURIComponent(path));
    const bar = page.getByRole("banner", { name: "Mobile app bar" });
    await expect(bar).toHaveAttribute("data-mobile-nav-hydrated", "true");
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      .toBe(true);
    return page.getByRole("main");
  }

  test("shows the longest carry on Home and opens the same landings in Flight", async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: "dark" });
    const cleanup = await prepareFlightPathFixture(page, String(info.project.use.baseURL), true);
    try {
      const main = await openPage(page, "/today");
      const highlight = main.locator("[data-today-highlight]");
      await expect(highlight).toContainText("245 yd");
      await expect(highlight).toContainText("Driver");
      await expect(main.locator("[data-mobile-shot-pattern]")).toHaveCount(0);
      await highlight.getByRole("button", { name: "View flight" }).tap();
      await expect(highlight.locator("[data-shot-flight]")).toContainText("Illustrative flight");
      await highlight.getByRole("button", { name: "Close flight" }).tap();
      const spread = main.getByRole("link", { name: /Shot pattern/ });
      await expect(spread).toContainText("60 of 60 within ±10 yd");
      await spread.tap();
      await expect(page).toHaveURL(/panel=patterns&chart=dispersion/);
      const landing = main.locator("[data-mobile-dispersion-layout] circle[role=button]");
      await expect(landing).toHaveCount(60);
      const clubs = main.getByRole("radiogroup", { name: "Chart club" });
      await clubs.getByRole("radio", { name: "Driver" }).tap();
      await expect(landing).toHaveCount(20);
      await main.getByRole("radio", { name: "Flight", exact: true }).tap();
      await expect(main.locator("[data-mobile-flight-layout]")).toContainText("20 flights");
      await main.getByText("Chart settings", { exact: true }).tap();
      await main.getByRole("radio", { name: "Analysis", exact: true }).tap();
      await expect(main.locator("[data-mobile-flight-layout] image")).toHaveCount(0);
      await page.goBack();
      await expect(highlight).toBeVisible();
    } finally {
      await cleanup();
    }
  });

  test("switches practice views with the chart ahead of its settings on a narrow phone", async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: "dark" });
    const cleanup = await prepareFlightPathFixture(page, String(info.project.use.baseURL), true);
    try {
      const main = await openPage(page, "/today");
      const tabs = page.getByRole("navigation", { name: "Practice views" });
      const view = (name: string) => tabs.getByRole("link", { name, exact: true });
      await view("Dispersion & ball flight").tap();
      await expect(main.locator("[data-mobile-flight-layout]")).toBeVisible();
      await view("Club trends").tap();
      await expect(view("Club trends")).toHaveAttribute("aria-current", "page");
      await view("Practice review").tap();
      const review = main.locator("[data-today-practice-review]");
      await expect(
        review.locator("[data-mobile-dispersion-layout] circle[role=button]"),
      ).toHaveCount(60);
      await expect(review.getByText("Chart settings", { exact: true })).toBeVisible();
      await expect(review.getByRole("radio", { name: "Analysis", exact: true })).toBeHidden();
      const clubs = review.getByRole("radiogroup", { name: "Chart club" });
      await expect(clubs).toBeVisible();
      expect(await clubs.evaluate((row) => row.scrollWidth - row.clientWidth)).toBeLessThanOrEqual(
        1,
      );
      await view("Summary").tap();
      await expect(page).toHaveURL(/\/today$/);
      await expect(main.getByRole("button", { name: "View flight" })).toBeVisible();
      await expect(main.locator("[data-mobile-shot-pattern]")).toHaveCount(0);
    } finally {
      await cleanup();
    }
  });

  test("keeps unsaved settings and reveals the selected friend tab", async ({ page }, info) => {
    test.setTimeout(120_000);
    const cleanup = await prepareFlightPathFixture(page, String(info.project.use.baseURL));
    try {
      const main = await openPage(page, "/settings");
      const general = main.getByRole("button", { name: /^General\b/ }).first();
      await general.tap();
      const name = main.getByLabel("Display name", { exact: true });
      await name.fill("Unsent draft");
      await page
        .getByRole("banner", { name: "Mobile app bar" })
        .getByRole("link", { name: "Back to Settings" })
        .tap();
      await general.tap();
      await expect(name).toHaveValue("Unsent draft");

      await openPage(page, "/friends");
      const choose = main.getByRole("combobox", { name: "Choose from Friend sections" });
      await choose.selectOption("blocked");
      await expect(page).toHaveURL(/tab=blocked/);
      const blocked = main.getByRole("tab", { name: /^Blocked/ });
      await expect(blocked).toHaveAttribute("aria-selected", "true");
      await expect(blocked).toBeInViewport({ ratio: 0.98 });
      await choose.selectOption("friends");
      await expect(main.getByRole("tab", { name: /^Friends/ })).toBeInViewport({ ratio: 0.98 });
    } finally {
      await cleanup();
    }
  });

  test("finds a club, pages through measured shots and masks provider credentials", async ({
    page,
  }, info) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    const cleanup = await prepareFlightPathFixture(
      page,
      String(info.project.use.baseURL),
      true,
      false,
      undefined,
      false,
      true,
      false,
      true,
    );
    try {
      const main = await openPage(page, "/quick-bag");
      await expect(
        main.locator('[aria-label="Quick Bag"][data-quick-bag-hydrated="true"]'),
      ).toBeVisible();
      await main.getByRole("spinbutton", { name: "Target distance", exact: true }).fill("150");
      await expect(main.locator("[data-quick-bag-best-match]")).toContainText("7 Iron");
      await openPage(page, "/today?panel=patterns");
      const clubs = main.getByRole("radiogroup", { name: "Chart club" });
      const all = clubs.getByRole("radio", { name: "All clubs" });
      await expect(all).toBeChecked();
      await expect(all).toBeInViewport({ ratio: 0.98 });
      const driver = clubs.getByRole("radio", { name: "Driver" });
      await driver.tap();
      await expect(driver).toBeChecked();
      await all.tap();
      await expect(all).toBeChecked();

      await openPage(page, "/shots");
      const pager = main.getByRole("navigation", { name: "Jump to another shot page" });
      await expect(pager).toContainText("Shots 1–50 of 120");
      await pager.getByRole("link", { name: "Go to shot page 2" }).tap();
      await expect(pager).toContainText("Shots 51–100 of 120");
      await pager.getByRole("link", { name: "Go to shot page 1" }).tap();
      await expect(pager).toContainText("Shots 1–50 of 120");

      await openPage(page, "/strokes-gained");
      await expect(main.locator('[data-mobile-art="putting"]')).toContainText("Putting");
      await openPage(page, "/rapsodo");
      const input = main.getByLabel("Password", { exact: true });
      const reveal = main.getByRole("button", { name: "Show password" });
      await expect(input).toHaveAttribute("type", "password");
      await input.fill("local-fixture");
      await reveal.tap();
      await expect(input).toHaveAttribute("type", "text");
      await expect(reveal).toHaveAttribute("aria-pressed", "true");
      await reveal.tap();
      await expect(input).toHaveAttribute("type", "password");
      await expect(input).toHaveValue("local-fixture");
    } finally {
      await cleanup();
    }
  });
});
