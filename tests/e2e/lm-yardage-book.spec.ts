import { expect } from "@playwright/test";
import { center, fits, test } from "./lm-practice";

test("Play follows the saved tee and reviews holes without changing the round", async ({
  page,
  practice,
}) => {
  const db = practice.db;
  const [course] =
    await db`select c.name, c.id as course, t.id as tee from fkh_courses c join fkh_tee_sets t on t.course_id=c.id
   where c.visibility='shared' and (select count(*) from fkh_holes where tee_set_id=t.id)=18 order by c.name limit 1`;
  await practice.open("/play?courseId=" + course.course + "&teeSetId=" + course.tee);
  const book = page.locator("[data-hole-book]");
  await fits(book);
  await expect(book.locator('[data-hole-map="1"]')).toBeVisible();
  const second = book.getByRole("button", { name: /^Hole 2\b/ });
  await center(second);
  await second.click();
  await expect(book.locator('[data-hole-map="2"]')).toBeVisible();
  await expect(book.getByRole("link", { name: "Hole 2 strategy" })).toHaveAttribute(
    "href",
    new RegExp("teeSetId=" + course.tee + "&hole=2"),
  );
  await db`update fkh_sessions set type='real_round', play_context='on_course', round_status='in_progress', course_id=${course.course}, tee_set_id=${course.tee},course_name=${course.name},
    scorecard_json=(select jsonb_agg(jsonb_build_object('holeNumber',hole_number,'par',par,'yards',yards,'score',
    case when hole_number <= 5 then par + (case when hole_number=2 then -1 when hole_number=3 then 0 else 1 end) end) order by hole_number)
    from fkh_holes where tee_set_id=${course.tee}) where id=${practice.sessionId}`;
  await practice.open("/play");
  const active = page.locator("[data-active-round]");
  await fits(active);
  await expect(active).toContainText("+2");
  await expect(book.locator('[data-hole-map="6"]')).toBeVisible();
  await expect(book.locator('[aria-current="step"]')).toHaveAttribute("aria-pressed", "true");
  const resume = active.getByRole("link", { name: "Continue Round" });
  await expect(resume).toHaveAttribute("href", "/rounds/" + practice.sessionId);
  const back = book.getByRole("button", { name: "10–18" });
  await center(back);
  await back.click();
  await book.getByRole("button", { name: /^Hole 12\b/ }).click();
  await expect(book.locator('[data-hole-map="12"]')).toBeVisible();
  await expect(book.getByRole("link", { name: /hole 12 strategy/i })).toHaveAttribute(
    "href",
    new RegExp("hole=12&teeSetId=" + course.tee),
  );
  await book.getByRole("button", { name: "Back to 6" }).click();
  await expect(book.locator('[data-hole-map="6"]')).toBeVisible();
  await db`update fkh_sessions set tee_set_id=null where id=${practice.sessionId}`;
  await page.reload();
  await expect(book).toContainText("No map available");
  await expect(resume).toBeVisible();
});
test("The 3D bag rotates, preserves individual club evidence and keeps page scrolling available", async ({
  page,
  practice,
  hasTouch,
}) => {
  const db = practice.db;
  await db`insert into fkh_clubs (user_id,type,normalized_club_key)
    select user_id, extra, extra from fkh_sessions, unnest(array['3w','4h','4i','5i','6i','8i','9i','gw','sw','lw','putter']) as extra where id=${practice.sessionId}`;
  await practice.open("/dashboard");
  const bag = page.locator("[data-dashboard-bag]");
  const scene = bag.locator("[data-bag-scene]");
  await page.getByRole("link", { name: "3D bag", exact: true }).click();
  await fits(bag);
  await expect(scene).toHaveAttribute("data-bag-scene", "ready", { timeout: 20000 });
  await expect(bag.getByRole("button", { name: "Driver" })).toHaveAttribute("aria-pressed", "true");
  await expect(bag).toContainText("Stock confidence");
  const canvas = scene.locator("canvas");
  await expect(canvas).toHaveCSS("touch-action", /pan-y/);
  await center(canvas);
  // An orthographic camera scales the heads with the height of the canvas.
  // Tap the three wood to the right of the raised driver on a full rack.
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2 + box.height * 0.054;
  const y = box.y + box.height * 0.244;
  if (hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect(bag.getByRole("button", { name: "3 Wood" })).toHaveAttribute("aria-pressed", "true");
  const marker = scene.getByText("3W", { exact: true }).first();
  const start = await marker.evaluate((el) => el.style.left);
  await center(canvas);
  const rect = (await canvas.boundingBox())!;
  await page.mouse.move(rect.x + rect.width * 0.4, rect.y + rect.height * 0.55);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.65, rect.y + rect.height * 0.55, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => marker.evaluate((el) => el.style.left)).not.toEqual(start);
  const rotate = scene.getByRole("button", { name: "Rotate bag left" });
  await rotate.focus();
  await page.keyboard.press("Enter");
  const iron = bag.getByRole("button", { name: "7 Iron" });
  await center(iron);
  await iron.click();
  await expect(bag.getByRole("heading", { name: "7 Iron" })).toBeVisible();
  await expect(bag).toContainText("Last 12 carries");
  await expect(bag.getByRole("link", { name: "View club analytics" })).toHaveAttribute(
    "href",
    /\/bag\/[^/]+\/analytics/,
  );
  await center(bag.getByRole("button", { name: "Putter" }));
  await bag.getByRole("button", { name: "Putter" }).click();
  await expect(bag).toContainText("Putting is tracked separately");
  await expect(bag).not.toContainText("Stock confidence");
  await fits(bag);
});

test("The bag remains usable without WebGL and disambiguates duplicate clubs", async ({
  page,
  practice,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof original>
    ) {
      if (args[0] === "webgl2") return null;
      return original.apply(this, args);
    } as typeof original;
  });
  await practice.db`insert into fkh_clubs (user_id,type,model,normalized_club_key)
    select user_id, '7i', 'Second iron', 'second-iron' from fkh_sessions where id=${practice.sessionId}`;
  await practice.open("/dashboard");
  const bag = page.locator("[data-dashboard-bag]");
  await page.getByRole("link", { name: "3D bag", exact: true }).click();
  await expect(bag.locator('[data-bag-scene="flat"]')).toBeVisible();
  await bag.getByRole("button", { name: /7 Iron · Second iron/ }).click();
  await expect(bag).toContainText("No qualifying full swings");
  await bag.getByRole("button", { name: /7 Iron · Club/ }).click();
  await expect(bag).toContainText("Stock confidence");
  await fits(bag);
});
test("My Bag magnifies the nearest two ranges and adjusts both planners by one unit", async ({
  page,
  practice,
}) => {
  await practice.open("/bag?tab=distances");
  const tool = page.locator("[data-bag-target]");
  const zoom = tool.locator("[data-carry-zoom]");
  await fits(zoom);
  await expect(zoom.locator("[data-in-range]")).toHaveCount(2);
  await expect(zoom).toContainText(/7 Iron/i);
  await expect(zoom).not.toContainText(/Driver/);
  const plus = zoom.getByRole("button", { name: "One yard longer" });
  await center(plus);
  await plus.click();
  await expect(tool.getByRole("slider")).toHaveValue("151");
  const plan = tool.getByRole("link", { name: /Plan alternatives/ });
  await center(plan);
  await plan.click();
  const full = page.locator("[data-target-distance-selector] [data-carry-zoom]");
  await fits(full);
  const minus = full.getByRole("button", { name: "One yard shorter" });
  await center(minus);
  await minus.click();
  await expect(page.locator("#target-distance-yards")).toHaveValue("150");
});
test("Strokes Gained separates rounds, pending shots, zero and signed hole totals", async ({
  page,
  practice,
}) => {
  const db = practice.db;
  await db`insert into fkh_strokes_gained_shot_events
     (user_id,session_id,shot_id,category,start_lie,end_lie,start_distance_yd,end_distance_yd,hole_number,stroke_number,strokes_gained)
     select user_id,session_id,id,'approach','fairway','bunker',148,22,shot_number-20,2,
       case shot_number when 21 then .42 when 22 then .0 when 23 then null when 24 then -.88 else -.14 end
     from fkh_shots where session_id=${practice.sessionId} and shot_number between 21 and 25`;
  await db`insert into fkh_strokes_gained_shot_events(user_id,session_id,category,start_lie,end_lie,hole_number,stroke_number,strokes_gained)
    select user_id,id,'approach','rough','green',1,3,-.65 from fkh_sessions where
      user_id=(select user_id from fkh_sessions where id=${practice.sessionId}) and id<>${practice.sessionId}`;
  await practice.open("/strokes-gained?category=approach");
  const chart = page.locator("[data-scoring-holes]");
  await fits(chart);
  const detail = chart.locator("[data-hole-details]");
  await expect(detail).toContainText("Hole 4");
  await expect(detail).toContainText("7 Iron");
  await expect(detail).toContainText("-0.88 strokes");
  await expect(detail).toContainText("148 yd · Fairway");
  await expect(detail).toContainText("22 yd · Bunker");
  const gain = chart.getByRole("button", { name: /^Hole 1\b/ });
  await center(gain);
  await gain.click();
  await expect(detail).toContainText("+0.42 strokes");
  await chart.getByRole("button", { name: /^Hole 2\b/ }).click();
  await expect(detail).toContainText("0.00 strokes");
  await chart.getByRole("button", { name: /^Hole 3\b/ }).click();
  await expect(detail).toContainText("Pending");
  await chart.getByLabel("Round for hole breakdown").selectOption({ index: 1 });
  await expect(detail).toContainText("-0.65 strokes");
  await expect(detail).not.toContainText("7 Iron");
  await fits(chart);
});
test("Session history keeps only reviewed landings and preserves selection", async ({
  page,
  practice,
  isMobile,
}) => {
  const db = practice.db;
  await db`update fkh_sessions set data_confidence_json='{"alignment":"misaligned"}' where
    user_id=(select user_id from fkh_sessions where id=${practice.sessionId}) and id<>${practice.sessionId}`;
  await db`update fkh_shots set review_status='user_excluded' where session_id=${practice.sessionId} and shot_number=1`;
  await db`update fkh_shots set side_carry_yd=null where session_id=${practice.sessionId} and shot_number=2`;
  await db`update fkh_shots set side_carry_yd=34 where session_id=${practice.sessionId} and shot_number=3`;
  await practice.open("/sessions");
  const row = page.locator('[data-session-id="' + practice.sessionId + '"]');
  await fits(row);
  const mini = row.locator("[data-session-dispersion]");
  await expect(mini).toHaveAttribute("data-session-dispersion", "58");
  await expect(mini).toContainText("57 of 58");
  await expect(page.locator("[data-session-dispersion]")).toHaveCount(1);
  await expect(page.locator("[data-session-id]").last()).toContainText("No measured landings");
  await center(mini);
  await mini.click();
  if (isMobile) {
    await expect(page).toHaveURL(new RegExp("/sessions/" + practice.sessionId));
    // The URL changes before the streamed review has loaded. Keep its user
    // and shots alive until the destination has actually rendered.
    await expect(page.locator("[data-practice-session-review]")).toBeVisible();
  } else {
    await expect(row).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-selected-session-preview]")).toBeVisible();
  }
});

test("Trophy cabinet opens earned evidence and filters the full catalogue", async ({
  page,
  practice,
}) => {
  await practice.open("/achievements");
  const cabinet = page.locator("[data-trophy-cabinet]");
  const tiers = cabinet.locator("[data-trophy-tier-filter]");
  const trophy = cabinet.locator("[data-trophy-detail]");
  await fits(cabinet);
  await fits(tiers);
  await expect(tiers.locator("[data-earned]")).toHaveCount(5);
  await expect(trophy).toBeVisible({ timeout: 20000 });
  await center(trophy);
  const first = await trophy.getAttribute("data-trophy-detail");
  await cabinet.getByRole("button", { name: "Next trophy" }).click();
  await expect(trophy).not.toHaveAttribute("data-trophy-detail", first!);
  await cabinet.getByRole("button", { name: "Previous trophy" }).click();
  await expect(trophy).toHaveAttribute("data-trophy-detail", first!);
  const title = await trophy.locator("span span").first().innerText();
  await trophy.click();
  const detail = page.getByRole("dialog", { name: title });
  await fits(detail);
  await expect(detail).toContainText("Unlocked");
  await page.keyboard.press("Escape");
  const bronze = tiers.getByLabel(/Show Bronze achievements/);
  await center(bronze);
  await bronze.click();
  await expect(bronze).toHaveAttribute("data-state", "on");
  await expect(trophy).toContainText("Bronze");
  const link = cabinet.getByRole("link", { name: "View Bronze achievements" });
  await center(link);
  await link.click();
  const catalogue = page.locator("#award-catalogue");
  await expect(catalogue).toBeInViewport();
  const items = catalogue.locator("[data-achievement-catalogue-item]");
  await expect(items.first()).toBeVisible();
  await expect(items.filter({ hasNotText: "Bronze" })).toHaveCount(0);
  await center(bronze);
  await bronze.click();
  await expect(bronze).toHaveAttribute("data-state", "off");
});

test("Dashboard anchor supports mobile Back and Forward without losing either scroll position", async ({
  page,
  practice,
  isMobile,
}) => {
  test.skip(!isMobile, "Checks the mobile navigation history.");
  await practice.open("/dashboard");
  await expect(page.locator("[data-mobile-nav-hydrated=true]")).toBeVisible();
  const link = page.getByRole("link", { name: "3D bag", exact: true });
  await center(link);
  const position = () => page.evaluate(() => window.scrollY).catch(() => -1);
  const departure = await position();
  await link.click();
  const scene = page.locator("[data-bag-scene]");
  await expect(scene).toBeInViewport();
  await expect(scene).toHaveAttribute("data-bag-scene", "ready");
  const arrival = await position();
  expect(arrival).toBeGreaterThan(departure);
  await page.goBack();
  await page.waitForURL(/dashboard$/);
  await expect.poll(position).toBeCloseTo(departure, 0);
  await page.goForward();
  await page.waitForURL(/dashboard#bag-view/);
  await expect.poll(position).toBeCloseTo(arrival, 0);
});
