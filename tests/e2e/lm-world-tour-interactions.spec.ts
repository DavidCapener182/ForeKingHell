import { test as base, expect, type Locator, type Page } from "@playwright/test";
import postgres from "postgres";
import { prepareFlightPathFixture } from "./flight-path-fixture";
import { hasLocalAuthBypass } from "./helpers";

type PracticeFixture = {
  sessionId: string;
  db: ReturnType<typeof postgres>;
  open: (path: string) => Promise<void>;
};

const test = base.extend<{ practice: PracticeFixture }>({
  practice: async ({ page, baseURL, isMobile }, runTest) => {
    test.skip(!hasLocalAuthBypass, "Uses only disposable, signed-in practice fixtures.");
    const cleanup = await prepareFlightPathFixture(
      page,
      baseURL!,
      true,
      false,
      undefined,
      false,
      true,
    );
    const db = postgres(process.env.DATABASE_URL!, { max: 1, prepare: false });
    try {
      await runTest({
        sessionId: cleanup.sessionId!,
        db,
        open: async (path) => {
          const surface = isMobile ? "companion" : "workbench";
          await page.goto(`/surface/${surface}?next=${encodeURIComponent(path)}`, {
            waitUntil: "domcontentloaded",
          });
          await expect(page).not.toHaveURL(/\/login/);
        },
      });
    } finally {
      await db.end();
      await cleanup();
    }
  },
});

async function center(control: Locator) {
  await control.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
}

async function fits(control: Locator) {
  await expect(control).toBeVisible();
  await expect
    .poll(() =>
      control.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
    )
    .toBe(true);
}

async function dragRight(page: Page, slider: Locator) {
  await center(slider);
  const rect = (await slider.boundingBox())!;
  const y = rect.y + rect.height / 2;
  await page.mouse.move(rect.x + rect.width * 0.5, y);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.85, y, { steps: 8 });
  await page.mouse.up();
}

test("Shot Patterns keeps a pin while stepping and closing the selected shot", async ({
  page,
  practice,
  isMobile,
}) => {
  await practice.open("/today?panel=patterns&chart=dispersion");
  const point = page
    .locator(
      isMobile ? "[data-mobile-dispersion-layout] circle[role=button]" : "[data-today-shot-point]",
    )
    .last();
  await expect(point).toBeVisible();
  await center(point);
  await point.click();
  const navigator = page.getByRole("region", { name: "Compare swings" });
  await navigator.getByRole("button", { name: "Pin swing" }).click();
  const previous = navigator.getByRole("button", { name: "Previous swing" });
  await previous.click();
  const comparison = navigator.locator("[data-swing-comparison]");
  await fits(comparison);
  await expect(comparison.locator("tbody tr")).toHaveCount(2);
  await navigator.getByRole("button", { name: "Unpin", exact: true }).click();
  await expect(comparison).toHaveCount(0);
  await navigator.getByRole("button", { name: "Pin swing" }).click();
  await navigator.getByRole("button", { name: "Next swing" }).click();
  await expect(comparison).toBeVisible();
  await previous.click();
  await expect(comparison).toHaveCount(0);
  await page
    .getByRole("button", { name: isMobile ? "Close shot details" : "Close selected shot details" })
    .first()
    .click();
  await expect(page.locator("[data-pinned-landing]").first()).toBeVisible();
  const filters = page
    .locator(isMobile ? '[aria-label="Chart club"]' : '[aria-label="Shot chart club filters"]')
    .first();
  if (!isMobile && !(await filters.isVisible())) {
    await page
      .locator("summary")
      .filter({ hasText: /Chart controls/ })
      .first()
      .click();
  }
  const driver = filters
    .locator("button")
    .filter({ hasText: /Driver/i })
    .first();
  await center(driver);
  await driver.click();
  await expect(page.locator("[data-pinned-landing]")).toHaveCount(0);
  await filters
    .locator("button")
    .filter({ hasText: /All clubs/ })
    .first()
    .click();
  await expect(page.getByRole("button", { name: "Unpin", exact: true })).toHaveCount(0);
  await expect(page.locator("[data-pinned-landing]")).toHaveCount(0);
});

test("My Bag keeps typed, stepped, dragged and club targets in sync", async ({
  page,
  practice,
}) => {
  await practice.open("/bag?tab=distances");
  const tool = page.locator("[data-bag-target]");
  await fits(tool);
  const slider = tool.getByRole("slider");
  const field = tool.getByRole("textbox", { name: /Target carry/ });
  await center(field);
  await field.fill("150");
  await field.press("Enter");
  await expect(slider).toHaveValue("150");
  await tool.getByRole("button", { name: /Increase target/ }).click();
  await expect(field).toHaveValue("155");
  const min = Number(await slider.getAttribute("min"));
  const max = Number(await slider.getAttribute("max"));
  await slider.press("End");
  await expect(field).toHaveValue(String(max));
  await expect(tool.getByRole("button", { name: /Increase target/ })).toBeDisabled();
  await field.fill(String(Math.round((min + max) / 2)));
  await field.press("Enter");
  await dragRight(page, slider);
  expect(Number(await field.inputValue())).toBeGreaterThan(min + (max - min) * 0.7);
  const row = tool.getByRole("button", { name: /Set target to .* carry/ }).last();
  await center(row);
  await row.click();
  await expect(row).toHaveAttribute("data-closest", "true");
  await expect(tool.getByRole("status")).toContainText("On target");
  await fits(tool);
  const selected = await field.inputValue();
  const planner = tool.getByRole("link", { name: /Plan alternatives/ });
  await center(planner);
  await planner.click();
  await expect(page.locator("#target-distance-yards")).toHaveValue(selected);
  await expect(page.locator("#bag-target-planner")).toBeInViewport();
});

test("My Bag hands a metric target to the full planner without rounding to a new distance", async ({
  page,
  practice,
}) => {
  await practice.db`update fkh_users set preferred_units='metres'
    where id=(select user_id from fkh_sessions where id=${practice.sessionId})`;
  await practice.open("/bag?tab=distances");
  const tool = page.locator("[data-bag-target]");
  const entry = tool.getByRole("textbox", { name: "Target carry in m" });
  await expect(entry).toHaveValue("137");
  await center(entry);
  await entry.fill("142");
  await entry.press("Escape");
  await expect(entry).toHaveValue("137");
  await entry.fill("142");
  await entry.press("Enter");
  const plan = tool.getByRole("link", { name: "Plan alternatives for 142 m" });
  await center(plan);
  await plan.click();
  await expect(page.locator("#target-distance-yards")).toHaveValue("142");
  await expect(page.locator("#bag-target-planner")).toBeInViewport();
});

test("Import compares only the selected upload's full shots and links the exact miss", async ({
  page,
  practice,
}) => {
  const { db, sessionId } = practice;
  // A shot either side of midnight still belongs to this upload.
  const [widest] =
    await db`update fkh_shots set side_carry_yd=-14, shot_at=date_trunc('day',now()) - interval '1 minute'
    where session_id=${sessionId} and shot_number=22 returning id,club_type`;
  await db`update fkh_shots set shot_category='pitch', side_carry_yd=50 where session_id=${sessionId} and shot_number=23`;
  await practice.open("/import/result?sessionId=" + sessionId);
  const change = page.locator("[data-import-changes]");
  await expect(change).toBeVisible();
  await change.getByRole("combobox").selectOption(widest.club_type);
  await fits(change);
  await expect(change).toContainText("20 earlier · 19 in this import");
  await expect(change).toContainText("Inside ±10 yd");
  await expect(change).toContainText("Average carry");
  const summary = change.locator("summary");
  await center(summary);
  await summary.click();
  await expect(change.locator("tbody tr")).toHaveCount(39);
  const link = change.getByRole("link", { name: /Review widest miss · 14 yd L/ });
  await expect(link).toHaveAttribute("href", `/shots?sessionId=${sessionId}&shotId=${widest.id}`);
  await center(link);
  await link.click();
  await expect(page.locator("[data-single-shot-evidence]")).toContainText("exact shot");
});

test("A round is not an earlier practice baseline", async ({ page, practice }) => {
  const { db, sessionId } = practice;
  await db`update fkh_sessions set type='real_round' where id<>${sessionId}
    and user_id=(select user_id from fkh_sessions where id=${sessionId})`;
  await practice.open("/import/result?sessionId=" + sessionId);
  const change = page.locator("[data-import-changes]");
  await expect(change).toContainText("Building a baseline");
  await expect(change).toContainText("0 earlier · 20 in this import");
  await expect(change).not.toContainText("Average miss");
  await expect(change).not.toContainText("Average carry");
});

test("A flagged import waits for review before claiming a change", async ({ page, practice }) => {
  const { db, sessionId } = practice;
  await db`update fkh_shots set review_status='suggested_exclusion' where session_id=${sessionId} and shot_number=21`;
  await practice.open("/import/result?sessionId=" + sessionId);
  await expect(page.getByRole("main")).toContainText(/review/i);
  await expect(page.locator("[data-import-changes]")).toHaveCount(0);
});

test("Best Shots distinguishes carry and total while achievements replay the original gain", async ({
  page,
  practice,
}) => {
  test.slow();
  const { db, sessionId } = practice;
  const [owner] =
    await db`select user_id, club_id from fkh_shots where session_id=${sessionId} and shot_number=21`;
  const { user_id: userId, club_id: clubId } = owner;
  await db`update fkh_clubs set type='7i' where user_id=${userId} and id=${clubId}`;
  await db`update fkh_shots set club_type='7i' where user_id=${userId} and club_id=${clubId}`;
  // A later runner-up, a tie and an excluded maximum must never replace the earlier PB.
  await db`update fkh_shots set
    carry_yd = case shot_number when 21 then 158 when 23 then 160 when 24 then 159 when 25 then 160 when 26 then 207 else carry_yd end,
    total_yd = case shot_number when 21 then 161 when 23 then 165 when 24 then 167 when 25 then 170 when 26 then 222 else total_yd end,
    review_status = case when shot_number=26 then 'user_excluded' else review_status end
    where user_id=${userId} and session_id=${sessionId} and club_id=${clubId}`;
  await practice.open("/bag/longest?club=7i&metric=carry");
  const pair = page.locator("[data-personal-best]");
  await expect(pair).toContainText("Previous best · Shot 21");
  await expect(pair).toContainText("Best · Shot 23");
  await expect(pair).toContainText("160 yd");
  await practice.open("/bag/longest?club=7i&metric=total");
  await expect(pair).toContainText("Previous best · Shot 24");
  await expect(pair).toContainText("Best · Shot 25");
  await pair.getByRole("button", { name: /Compare the two/ }).click();
  await fits(pair.locator("[data-swing-comparison]"));
  await expect(pair.getByRole("columnheader", { name: "Total" })).toBeVisible();

  // The original achievement was earned in the earlier session, before these new records.
  await practice.open("/achievements?achievement=club_7i_pb_carry#achievement-club_7i_pb_carry");
  const modal = page.getByRole("dialog").filter({ has: pair });
  await fits(modal);
  await expect.poll(async () => (await modal.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await expect(modal).toContainText("149 yd");
  await expect(modal).toContainText("148 yd");
  await modal.getByRole("button", { name: /Compare the two/ }).click();
  await fits(modal.locator("[data-swing-comparison]"));
  await modal.getByRole("button", { name: /Replay the reveal/ }).click();
  await expect(modal.getByText("1 yd beyond your previous best")).toBeInViewport();
  await db`update fkh_shots set review_status='user_excluded' where user_id=${userId}
    and session_id<>${sessionId} and club_id=${clubId} and shot_number=21`;
  await page.reload();
  const saved = page.getByRole("dialog").filter({ hasText: "Best at unlock" });
  await expect(saved).toContainText("148 yd");
  await expect(saved).toContainText("149 yd");
  await expect(saved.locator("[data-personal-best]")).toHaveCount(0);
  await expect(saved.getByRole("button", { name: /Compare the two/ })).toHaveCount(0);
});

test("Course Twin still reveals both club plans by keyboard, buttons and drag with motion reduced", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Essential only", exact: true }).click();
  const open = page.getByRole("button", { name: "Explore the example plan", exact: true });
  await center(open);
  await open.click();
  const view = page
    .getByRole("dialog", { name: "Course Twin example plan" })
    .locator("[data-course-reveal]");
  await fits(view);
  const slider = view.getByRole("slider", { name: "Reveal the shot plan" });
  await expect(slider).toHaveValue("65");
  await slider.press("Home");
  await expect(slider).toHaveValue("0");
  await slider.press("End");
  await expect(slider).toHaveValue("100");
  await view.getByRole("button", { name: "3 Wood" }).click();
  await expect(view).toContainText("218 yd carry");
  await view.getByRole("button", { name: "Split" }).click();
  await expect(slider).toHaveValue("50");
  await dragRight(page, slider);
  expect(Number(await slider.inputValue())).toBeGreaterThan(80);
});
