import { expect } from "@playwright/test";
import { center, fits, test } from "./lm-practice";

test("Dashboard keeps the pinned measurements, units and carry gaps in sync", async ({
  page,
  practice,
}) => {
  await practice.open("/dashboard");
  const stats = page.locator("[data-pinned-stats]");
  await fits(stats);
  const sessions = page.getByRole("group", { name: "Inspect session points" });
  await expect(sessions.getByRole("button")).toHaveCount(2);
  await fits(sessions);
  const db = practice.db;
  const [row] = await db`select count(*)::int as shots from fkh_shots where user_id =
    (select user_id from fkh_sessions where id = ${practice.sessionId})`;
  await expect(stats.locator("dd").first()).toHaveText(String(row.shots));
  await expect(stats.getByRole("link")).toHaveCount(4);
  const chart = page.getByRole("region", { name: "Stock carry by club" });
  await fits(chart);
  const carry = chart.getByRole("tab", { name: "Carry", exact: true });
  const gaps = chart.getByRole("tab", { name: "Gaps", exact: true });
  await expect(chart.locator("li strong")).toHaveCount(3);
  const numbers = (await chart.locator("li strong").allInnerTexts()).map(parseFloat);
  await center(carry);
  await carry.focus();
  await page.keyboard.press("ArrowRight");
  await expect(gaps).toHaveAttribute("aria-selected", "true");
  await expect(chart.locator("li strong")).toHaveText(
    numbers
      .slice(1)
      .map(
        (value, i) =>
          (numbers[i] - value).toLocaleString("en-GB", { maximumFractionDigits: 1 }) + " yd",
      ),
  );
  await expect(chart.locator("li a").first()).toHaveAttribute("href", "/bag");
  await page.keyboard.press("ArrowLeft");
  await expect(chart.locator("li a").first()).toHaveAttribute("href", /^\/bag\/.+\/analytics$/);

  await db`update fkh_users set preferred_units = 'metres', dashboard_pins = '["clubs","handicap"]'
    where id = (select user_id from fkh_sessions where id = ${practice.sessionId})`;
  await page.reload();
  await expect(stats.getByRole("link")).toHaveCount(2);
  await expect(stats.getByRole("link").first()).toHaveAttribute("href", "/bag");
  await expect(stats.getByRole("link").last()).toHaveAttribute("href", "/handicap");
  const metres = (yards: number) =>
    (yards * 0.9144).toLocaleString("en-GB", { maximumFractionDigits: 1 }) + " m";
  await expect(chart.locator("li strong")).toHaveText(numbers.map(metres));
  await center(gaps);
  await gaps.click();
  await expect(chart.locator("li strong")).toHaveText(
    numbers.slice(1).map((value, i) => metres(numbers[i] - value)),
  );
  await fits(chart);
});

test("Dashboard section links and the compact menu reach the same destinations by keyboard", async ({
  page,
  practice,
}) => {
  await practice.open("/dashboard");
  const nav = page.getByRole("navigation", { name: "Dashboard sections" });
  await fits(nav);
  const search = page.getByRole("button", { name: "Open command palette" });
  if (await search.isVisible()) {
    await fits(search.locator("span").first());
    await expect(search).toContainText("Search");
  }
  const ids = await nav
    .locator("a")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")!.slice(1)));
  expect(ids).toEqual([
    "bag-view",
    "club-progress",
    "practice",
    "driver-speed",
    "delivery",
    "readiness",
    "current-work",
  ]);
  const locations = await page.evaluate(
    (ids) => ids.map((id) => document.getElementById(id)!.getBoundingClientRect().top),
    ids,
  );
  expect(locations).toEqual([...locations].sort((a, b) => a - b));
  const more = nav.getByRole("button", { name: "More dashboard sections" });
  if (await more.isVisible()) {
    await more.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem")).toHaveCount(4);
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await page.keyboard.press("Enter");
    await page.getByRole("menuitem", { name: "Club delivery" }).press("Enter");
    // A hash can change before the menu finishes closing and restores focus.
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(page.locator("#delivery")).toBeFocused();
  } else {
    const link = nav.getByRole("link", { name: "Club delivery" });
    await link.focus();
    await page.keyboard.press("Enter");
  }
  await expect(page).toHaveURL(/#delivery$/);
  await expect(page.locator("#delivery h2").first()).toBeInViewport();
  await expect(nav.locator('a[href="#delivery"]')).toHaveAttribute("aria-current", "location");
  await fits(page.locator("#delivery"));
  if ((await more.isVisible()) && (await page.evaluate(() => navigator.maxTouchPoints > 0))) {
    await more.tap();
    await page.getByRole("menuitem", { name: "Round readiness" }).tap();
    await expect(page.locator("#readiness")).toBeFocused();
    await expect(page.locator("#readiness h2")).toBeInViewport();
  }
});
