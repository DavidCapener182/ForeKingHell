import { expect } from "@playwright/test";
import { test, center, fits } from "./lm-practice";
import { seedRoundHistory } from "./lm-history-fixture";

test("Round trace opens real scores and the hole strip follows the selected nine and map", async ({
  page,
  practice,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const { ids } = await seedRoundHistory(practice.db, practice.sessionId);
  await practice.open("/rounds");
  const trace = page.locator("[data-result-trace]");
  await fits(trace);
  await expect(trace).toContainText("80 (+9)");
  const latest = trace.locator(`[data-result-id="${ids[0]}"]`);
  await expect(latest).toHaveAttribute("aria-current", "true");
  await expect(latest).toHaveAccessibleName(/^\+9 \d{1,2} \w+ \d{4} · .+ · 80 \(\+9\)$/);
  const previous = trace.locator(`[data-result-id="${ids[1]}"]`);
  await previous.focus();
  await expect(trace).toContainText("84 (+13)");
  await expect(previous).toHaveAttribute("href", "/rounds/" + ids[1]);
  await center(latest);
  await latest.click();
  await expect(page).toHaveURL(new RegExp("/rounds/" + ids[0]));
  const review = page.locator("[data-hole-review]");
  await fits(review);
  await expect(review.locator('[data-hole-map="2"]')).toBeVisible();
  const birdie = review.getByRole("button", { name: /^Hole 5,/ });
  await expect(birdie).toHaveAccessibleName(/^Hole 5, 3 strokes, par 4, Birdie$/);
  await center(birdie);
  await birdie.click();
  await expect(review.getByText("Hole 5 · Birdie")).toBeVisible();
  await expect(review.locator('[data-hole-map="5"]')).toBeVisible();
  await expect(birdie.locator("b")).toHaveAttribute("data-result", "under");
  const back = review.getByRole("button", { name: "10–18" });
  if (await back.isVisible()) await back.click();
  const double = review.getByRole("button", { name: /^Hole 16,/ });
  await center(double);
  await double.click();
  await expect(review.locator('[data-hole-map="16"]')).toBeVisible();
  await expect(double.locator("b")).toHaveAttribute("data-result", "over");
  await expect(review.getByText("Hole 16 · Double bogey")).toBeVisible();
  await expect(review.getByText("Scorecard only")).toBeVisible();
  const targets = await review
    .getByRole("button", { name: /^Hole \d+,/ })
    .evaluateAll((items) => items.map((el) => el.getBoundingClientRect().toJSON()));
  expect(targets.length).toBeGreaterThanOrEqual(9);
  for (const [index, rect] of targets.entries()) {
    expect(rect.width).toBeGreaterThanOrEqual(42);
    expect(rect.height).toBeGreaterThanOrEqual(43);
    for (const other of targets.slice(index + 1)) {
      expect(other.left >= rect.right || other.top >= rect.bottom).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});
test("Unmapped rounds keep the recorded scores", async ({ page, practice }) => {
  const { ids } = await seedRoundHistory(practice.db, practice.sessionId);
  await practice.db`update fkh_sessions set course_id=null,tee_set_id=null where id=${ids[0]}`;
  await practice.open("/rounds/" + ids[0]);
  const review = page.locator("[data-hole-review]");
  await fits(review);
  await expect(review.locator("[data-hole-map]")).toHaveCount(0);
  await expect(review).toContainText("No map available");
  await expect(review).toContainText("Double bogey");
});
