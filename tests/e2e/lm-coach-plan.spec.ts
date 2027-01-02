import { expect } from "@playwright/test";
import { test, center, fits } from "./lm-practice";

test("Coach shows only measured stock positions and carries the exact drill to practice", async ({
  practice,
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await practice.db`update fkh_shots set side_carry_yd=null where user_id=(select user_id from fkh_sessions where id=${practice.sessionId}) and shot_number%5=0`;
  await practice.open("/coach");
  const pattern = page.locator("[data-coach-pattern]");
  await fits(pattern);
  await expect(pattern.locator("[data-measured-shot]")).toHaveCount(32);
  await expect(pattern).toContainText("32 of 40");
  const form = page.locator("[data-primary-diagnosis] form");
  const club = await form.locator("input[name=clubId]").inputValue();
  const create = form.getByRole("button", { name: "Save this drill as a practice draft" });
  await center(create);
  await create.click();
  await expect(page).toHaveURL(/practice\?planId=/);
  const id = new URL(page.url()).searchParams.get("planId")!;
  const [plan] =
    await practice.db`select status, facility_json from fkh_practice_plans where id=${id}`;
  expect(plan.status).toBe("planned");
  expect(plan.facility_json.generation.coachHandoff.clubId).toBe(club);
  const [target] =
    await practice.db`select success_criteria from fkh_practice_blocks where practice_plan_id=${id} and scoring_rules_json->>'metric'='coach_target'`;
  const strip = page.locator("[data-practice-sequence]");
  await fits(strip);
  const main = strip.getByRole("button", { name: /Main priority/i }).first();
  await center(main);
  await main.click();
  await expect(main).toHaveAttribute("aria-pressed", "true");
  await expect(strip).toContainText(target.success_criteria);
  expect(errors).toEqual([]);
});

test("Practice previews the first and next block without saving a plan", async ({
  practice,
  page,
  isMobile,
}) => {
  await practice.open("/practice?time=45&balls=80");
  const sequence = page.locator("[data-practice-sequence]");
  await fits(sequence);
  await expect(sequence).toContainText("Warm-up");
  await expect(sequence).toContainText("Target");
  const blocks = sequence.getByRole("group").getByRole("button");
  await expect(blocks.first()).toHaveAccessibleName(/^Block 1 Warm-up 10 balls,/);
  const second = blocks.nth(1);
  await center(second);
  await second.click();
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await expect(sequence).toContainText("Block 2");
  if (isMobile) {
    await expect(page.locator('[data-practice-block="1"]')).toHaveAttribute("aria-pressed", "true");
  } else {
    await sequence.getByRole("button", { name: "Edit selected block" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
  }
  const current =
    await practice.db`select id from fkh_practice_plans where user_id=(select user_id from fkh_sessions where id=${practice.sessionId})`;
  expect(current).toHaveLength(0);
});
