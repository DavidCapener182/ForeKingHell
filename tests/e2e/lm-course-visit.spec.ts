import { expect } from "@playwright/test";
import { test, center, fits } from "./lm-practice";
import { seedRoundHistory } from "./lm-history-fixture";

test("The library separates completed scores and available tees, with a mapped hole revisit", async ({
  page,
  practice,
}) => {
  const { venue, ids } = await seedRoundHistory(practice.db, practice.sessionId);
  await practice.open("/courses");
  const card = page.locator(`[data-library-course="${venue.course}"]`);
  await fits(card);
  await expect(card.getByRole("link").first()).toHaveAccessibleName(/Course Twin · Hole \d+/);
  const score = card.locator("[data-course-score]");
  await expect(score).toContainText("80");
  await expect(score).toContainText("Best of 4");
  await expect(score).toContainText(venue.tee_name);
  await expect(score.getByRole("link").first()).toHaveAttribute("href", "/rounds/" + ids[0]);
  const next = page
    .locator("[data-course-tees]")
    .filter({ has: page.locator("[data-course-routing]") })
    .first();
  await expect(next).toContainText("Available tees");
  await expect(next.getByRole("link", { name: /View all mapped/ })).toHaveAttribute(
    "href",
    /\/courses\/.+\/holes/,
  );
  await practice.open("/course-twins");
  const twin = page.locator(`[data-course-twin="${venue.course}"]`);
  await fits(twin);
  await expect(twin.getByRole("link", { name: /Round plan for/ })).toHaveAttribute(
    "href",
    "/play/" + venue.course + "?mode=plan",
  );
  const focus = twin.getByRole("button", { name: "Revisit hole 2" });
  await center(focus);
  await focus.click();
  const map = twin.locator("[data-twin-layout]");
  await fits(map);
  await expect(map.getByRole("img")).toHaveAccessibleName(/hole 2 highlighted/);
  await expect(twin.getByRole("link", { name: "Open hole 2" })).toHaveAttribute(
    "href",
    "/play/" + venue.course + "?hole=2",
  );
  await expect(map.getByRole("link")).toHaveAttribute(
    "href",
    "/play/" + venue.course + "?quality=2d&hole=2",
  );
  await expect(twin.getByText(/Grade [A-D]/).first()).toBeVisible();
  const all = twin.getByRole("button", { name: "See all holes" });
  await center(all);
  await all.click();
  await expect(map.getByRole("img")).not.toHaveAccessibleName(/highlighted/);
  const back = twin.getByRole("button", { name: "Course view" });
  await center(back);
  await back.click();
  await expect(map).toHaveCount(0);
  await expect(twin.getByRole("link", { name: "Open Course Twin" })).toHaveAttribute(
    "href",
    "/play/" + venue.course,
  );
  await center(focus);
  await focus.click();
  const open = map.getByRole("link");
  await center(open);
  await open.click();
  await expect(page.getByRole("heading", { name: "Hole 2", exact: true }).first()).toBeVisible({
    timeout: 30000,
  });
});
