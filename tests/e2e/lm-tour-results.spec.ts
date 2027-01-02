import { expect } from "@playwright/test";
import { center, fits, test } from "./lm-practice";

test("Rank survives filtering and the shot minimum stays separate from the challenge score", async ({
  practice,
  page,
}) => {
  const { db, sessionId } = practice;
  const [viewer] = await db`select user_id from fkh_sessions where id=${sessionId}`;
  const [other] =
    await db`insert into fkh_users(name,privacy_settings_json) values ('Second golfer','{"allowLeaderboard":true}') returning id`;
  try {
    await db`insert into fkh_friendships (user_a_id,user_b_id) values (least(${viewer.user_id}::uuid,${other.id}::uuid),greatest(${viewer.user_id}::uuid,${other.id}::uuid))`;
    await db`insert into fkh_user_profiles(user_id,username,display_name,leaderboard_visibility) values (${other.id},${"p" + other.id.slice(0, 12)},'Second golfer','friends')`;
    await db`insert into fkh_xp_ledger(user_id,amount,reason,dedupe_key) values (${other.id},530,'test',${other.id})`;
    await practice.open("/leaderboard");
    const standing = page.locator("[data-personal-standing]");
    await fits(standing);
    await expect(standing).toContainText("#2");
    await expect(standing).toContainText("XP behind #1");
    await expect(standing).not.toContainText("since opening");
    const controls = page.locator("[data-leaderboard-player-controls]");
    const filters = controls.getByRole("button", { name: /Filters/ });
    await filters.click();
    const sheet = page.getByRole("dialog", { name: "Leaderboard filters" });
    await sheet.getByRole("textbox", { name: "Search golfers" }).fill("Second golfer");
    await sheet.getByRole("button", { name: "Apply filters" }).click();
    await expect(controls.getByRole("status")).toContainText("1 golfer");
    await expect(standing).toBeHidden();
    await db`insert into fkh_xp_ledger(user_id,amount,reason,dedupe_key) values (${viewer.user_id},4000,'test',${viewer.user_id})`;
    await practice.open("/leaderboard");
    await expect(standing).toContainText("+1 · Up from #2");
    await practice.open("/leaderboard?period=monthly");
    await expect(standing).toContainText("#1");
    await expect(standing).not.toContainText("since opening");
    const [challenge] =
      await db`insert into fkh_challenges(creator_user_id,title,visibility,starts_at,ends_at) values(${viewer.user_id},'Measured challenge','private',now()-interval '1 day',now()+interval '3 days') returning id`;
    await db`insert into fkh_challenge_entries(challenge_id,user_id) values(${challenge.id},${viewer.user_id})`;
    await practice.open("/challenges");
    const row = page.locator("[data-challenge-row]").filter({ hasText: "Measured challenge" });
    await fits(row);
    await expect(row.locator("[data-challenge-qualification]")).toContainText("Qualified");
    await expect(row.locator("[data-challenge-scoring]")).toContainText("Unscored");
    await expect(row.getByRole("progressbar")).toHaveCount(0);
    await expect(row.getByRole("link", { name: "Import qualifying evidence" })).toHaveAttribute(
      "href",
      "/import?challengeId=" + challenge.id,
    );
  } finally {
    await db`delete from fkh_users where id=${other.id}`;
  }
});

test("Events keep the Open action beside the entry and preserve course search", async ({
  practice,
  page,
}) => {
  const [tournament] =
    await practice.db`insert into fkh_tournaments(created_by_user_id,title,visibility,starts_at,ends_at,status) select user_id,'New Year Series','private',now()-interval '1 day',now()+interval '4 days','open' from fkh_sessions where id=${practice.sessionId} returning id`;
  await practice.open("/tournaments");
  const directory = page.locator("[data-tournament-directory]");
  await fits(directory);
  await directory.getByRole("button", { name: "Filters", exact: true }).click();
  await directory.getByLabel("Search events").fill("New Year Series");
  await directory.getByRole("button", { name: "Apply filters" }).click();
  const fixture = directory.locator("[data-tournament-event-row]");
  await expect(fixture).toHaveCount(1);
  await fits(fixture);
  await expect(fixture).toContainText("Not entered");
  const link = fixture.getByRole("link", { name: /Open New Year/ });
  await expect(link).toHaveAttribute("href", "/tournaments/" + tournament.id);
  await center(fixture);
  await expect(link).toBeInViewport({ ratio: 0.98 });
  await fixture.locator("summary").click();
  await expect(fixture.getByText("Visibility")).toBeVisible();
  await directory.getByRole("tab", { name: /Completed/ }).click();
  await expect(page).toHaveURL(/tab=completed/);
  await expect(page).toHaveURL(/q=New\+Year\+Series/);
});
