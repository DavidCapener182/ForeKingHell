import { expect } from "@playwright/test";
import { test, center, fits } from "./lm-practice";
import { seedRoundHistory } from "./lm-history-fixture";

test("Progress keeps measured distances and sample sizes in step with the chosen metric", async ({
  page,
  practice,
}) => {
  await practice.open("/progress");
  const card = page.locator("[data-measured-change]");
  await fits(card);
  await expect(card).toContainText("2 yd longer carry");
  await expect(card.getByRole("link")).toHaveCount(2);
  await expect(card.getByRole("link").first()).toContainText("150 yd");
  await expect(card.getByRole("link").last()).toContainText("152 yd");
  await expect(card.getByRole("link").last()).toContainText("20 shots");
  await expect(card.getByRole("link").last()).toHaveAttribute("href", /\/sessions\//);
  expect(
    await card.evaluate(
      (el) =>
        el.getBoundingClientRect().top <
        document.querySelector("[data-progress-comparison]")!.getBoundingClientRect().top,
    ),
  ).toBe(true);
  const measure = page.getByRole("button", { name: /Comparison measure/ });
  await center(measure);
  await measure.click();
  await page.getByRole("option", { name: /Control/ }).click();
  await expect(card).toContainText("Average lateral miss");
  await expect(card).not.toContainText("longer carry");
  await fits(card);
});

test("Handicap links each contributing round and separates the estimate from its method", async ({
  page,
  practice,
}) => {
  const { ids } = await seedRoundHistory(practice.db, practice.sessionId);
  await practice.open("/handicap");
  const panel = page.locator("[data-playing-estimate]");
  await fits(panel);
  await expect(panel).toContainText("Data-limited");
  await expect(panel.locator("[data-playing-value]")).toHaveText(/\d+\.\d/);
  await expect(panel).toContainText("Latest 4 of 4 eligible rounds");
  await expect(panel.locator("[data-result-id]")).toHaveCount(4);
  await expect(panel.locator('[aria-current="true"][data-result-id]')).toHaveAttribute(
    "href",
    "/rounds/" + ids[0],
  );
  await center(panel.locator("summary"));
  await panel.locator("summary").click();
  await expect(panel.locator("details")).toContainText("simulator differential");
  await expect(panel.locator("details li")).toHaveCount(4);
  await fits(panel);
});
