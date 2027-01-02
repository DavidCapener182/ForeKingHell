import { expect } from "@playwright/test";
import { test, center, fits } from "./lm-practice";
import { seedSpeedReadings } from "./lm-speed-fixture";

test("The weekly result links measured sessions and keeps planned and missed practice separate", async ({
  page,
  practice,
}) => {
  const db = practice.db;
  const [user] = await db`select user_id from fkh_sessions where id=${practice.sessionId}`;
  const [missed] =
    await db`insert into fkh_practice_plans(user_id,session_type,time_minutes,energy_level,intent,title,generated_summary,status,planned_at) values (${user.user_id},'range',20,'normal','control','Skipped practice','Routine','abandoned',now()-interval '2 days') returning id`;
  await db`insert into fkh_practice_results(user_id,practice_plan_id,completion_status,verdict,next_action) values(${user.user_id},${missed.id},'missed','Missed','Plan a new session')`;
  const [saved] =
    await db`insert into fkh_practice_plans(user_id,session_type,time_minutes,energy_level,intent,title,generated_summary,status,planned_at) values (${user.user_id},'range',25,'normal','control','Wedge practice','Routine','planned',now()-interval '1 day') returning id`;
  await practice.open("/goals");
  const week = page.locator("[data-goal-week]");
  await fits(week);
  await expect(week.getByRole("button")).toHaveCount(7);
  await expect(week.locator('[data-state="measured"]')).toHaveCount(2);
  await expect(week).toContainText("Weekly target reached");
  await expect(week).toContainText("120 measured shots");
  await expect(page.getByRole("link", { name: "Open saved practice" })).toHaveAttribute(
    "href",
    "/practice?planId=" + saved.id,
  );
  for (const [state, detail] of [
    ["missed", "Skipped practice"],
    ["planned", "Wedge practice"],
    ["measured", "60 shots"],
  ]) {
    const mark = week.locator('[data-state="' + state + '"]').first();
    await expect(mark).toHaveAccessibleName(new RegExp("^\\w{3} \\d{1,2} \\w+ · .*" + state, "i"));
    await center(mark);
    await mark.click();
    await expect(week.locator("[data-practice-date]")).toContainText(detail);
    await expect(mark).toHaveAttribute("aria-pressed", "true");
    await fits(week);
  }
  await db`update fkh_sessions set date=date_trunc('day',now())-interval '6 days 1 second' where user_id=${user.user_id} and id!=${practice.sessionId}`;
  await practice.open("/goals");
  await expect(week.locator("[data-week-boundary]")).toContainText("60 shots");
  await expect(week).toContainText("Weekly target reached");
  await db`update fkh_sessions set date=now()+interval '1 day' where user_id=${user.user_id} and id!=${practice.sessionId}`;
  await practice.open("/goals");
  await expect(week).toContainText("1 more to reach your target");
  await expect(week).toContainText("60 measured shots");
});

test("Speed offers one baseline action and carries the chosen club into the log", async ({
  page,
  practice,
}) => {
  await practice.open("/speed");
  const start = page.locator("[data-speed-first]");
  await fits(start);
  await expect(page.getByText("No data", { exact: true }).first()).not.toBeVisible();
  await page.getByRole("button", { name: /Speed club focus/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Pitching Wedge/i })
    .click();
  await expect(start).toContainText(/Pitching Wedge/i);
  const log = start.getByRole("link", { name: "Log speed session" });
  await center(log);
  await log.click();
  await expect(page.getByRole("combobox", { name: "Club used" })).toBeVisible();
  await expect(page.locator('select[name="clubId"] option:checked').first()).toContainText(
    /Pitching Wedge/i,
  );
  await fits(page.locator("#add-speed-session"));
  const club = await page.getByRole("combobox", { name: "Club used" }).inputValue();
  await page.getByRole("textbox", { name: "Maximum-speed swings (mph)" }).fill("67 68 69 70");
  const save = page.getByRole("button", { name: "Save speed session" });
  await center(save);
  await save.click();
  await expect(page.getByRole("link", { name: "Open saved session" })).toBeVisible({
    timeout: 20000,
  });
  await practice.open("/speed?club=" + club);
  const scale = page.locator('[data-speed-scale="No-ball training"]');
  await expect(scale).toContainText("68.5 mph");
  await expect(scale).toContainText("Verified PB · 70.0 mph");
  await expect(page.locator('[data-speed-scale="With ball"]')).toHaveCount(0);
});

test("Speed scales retain independent measured averages, verified PBs and saved targets", async ({
  page,
  practice,
}) => {
  const club = await seedSpeedReadings(practice.db, practice.sessionId);
  await practice.open("/speed?club=" + club);
  const measured = page.locator("[data-speed-measured]");
  await fits(measured);
  const shots = measured.locator('[data-speed-scale="With ball"]');
  const training = measured.locator('[data-speed-scale="No-ball training"]');
  await expect(shots).toContainText("Verified PB · 79.2 mph");
  await expect(training).toContainText("82.5 mph");
  await expect(training).toContainText("Verified PB · 84.0 mph");
  await expect(training).toContainText("Saved target · 86.0 mph");
  await expect(shots).not.toContainText("84.0 mph");
  await expect(training).not.toContainText("79.2 mph");
});
