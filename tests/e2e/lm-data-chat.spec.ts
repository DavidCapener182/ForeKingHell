import { expect } from "@playwright/test";
import { test, fits } from "./lm-practice";
import { chatSessionFocus, sessionEvidence } from "../../src/lib/ai/chat-session-focus";

test("Data Chat suggests a real comparison and can open both named evidence sources", async ({
  page,
  practice,
}) => {
  const { db, sessionId } = practice;
  const [current, previous] =
    await db`select s.id,s.date,s.file_name as "fileName",s.type,h.club_type as "clubType",h.club_id as "clubId",count(*)::int as count,percentile_cont(0.5) within group (order by h.carry_yd) as median,min(h.carry_yd) as low,max(h.carry_yd) as high from fkh_sessions s join fkh_shots h on s.id=h.session_id where s.user_id=(select user_id from fkh_sessions where id=${sessionId}) and h.club_type='7 Iron' group by s.id,h.club_type,h.club_id order by s.date desc`;
  const focus = chatSessionFocus([current, previous] as Parameters<typeof chatSessionFocus>[0]);
  const first = "What changed in my last two 7-iron sessions?";
  const result = sessionEvidence(first, focus);
  const messages: string[] = [];
  await page.route("**/api/ai/data-chat", async (route) => {
    messages.push(route.request().postDataJSON().message);
    await route.fulfill({
      json: {
        answer: "Compare these two sets of 20 shots.",
        confidence: "medium",
        tips: [],
        drills: [],
        followUpQuestions: [],
        generatedAt: new Date().toISOString(),
        creditsCharged: 0,
        creditsRemaining: 1000,
        citations: result.citations,
      },
    });
  });
  await practice.open("/data-chat");
  await expect(page.locator('[data-data-chat-ready="true"]')).toBeVisible();
  await expect(page.locator("[data-chat-session-summary]")).toContainText("40 shots");
  const input = page.getByRole("textbox", { name: "Ask about your golf data" });
  await expect(input).toBeEnabled();
  await expect(page.locator("label[for=data-chat-question]")).toBeVisible();
  const starters = page.locator("[data-data-chat-starters]");
  await expect(starters).toContainText("How consistent was my driver carry in my last session?");
  const firstChoice = starters.getByText(first, { exact: true });
  await expect(firstChoice).toBeInViewport({ ratio: 0.8 });
  const viewport = page.viewportSize();
  if (viewport && viewport.width > viewport.height && viewport.height <= 500) {
    await page.setViewportSize({ width: 568, height: 320 });
    await expect(firstChoice).toBeInViewport({ ratio: 0.8 });
    const send = page.getByRole("button", { name: "Ask analyst", exact: true });
    await expect(send).toBeInViewport({ ratio: 1 });
    const nav = page.getByRole("navigation", { name: "Mobile primary" });
    await expect
      .poll(async () => {
        const button = await send.boundingBox();
        const bar = await nav.boundingBox();
        return !!button && !!bar && button.y + button.height <= bar.y;
      })
      .toBe(true);
    await page.setViewportSize(viewport);
    await expect(firstChoice).toBeInViewport({ ratio: 0.8 });
  }
  await firstChoice.click();
  const answer = page.locator('[data-chat-role="assistant"]');
  await expect(answer.locator("[data-chat-sessions]")).toContainText("Supporting sessions");
  await expect(answer.locator("[data-session-evidence]")).toHaveCount(2);
  await fits(answer);
  for (const cite of result.citations) {
    const control = answer.getByRole("button", { name: "Open evidence: " + cite.label });
    await expect(control).toContainText(cite.detail);
    await control.click();
    const source = page.locator("[data-active-evidence]:visible");
    await expect(source).toContainText(cite.label);
    await expect(source.getByRole("link", { name: "Open source record" })).toHaveAttribute(
      "href",
      cite.href,
    );
    const close = page.getByRole("button", { name: "Close evidence", exact: true });
    if ((page.viewportSize()?.width ?? 0) < 1024) await close.click();
  }
  expect(messages).toEqual([first]);
  await input.fill("What should I practise?");
  await expect(input).toHaveValue("What should I practise?");
});

test("excluded shots, a new player and a locked account do not get spurious suggestions", async ({
  page,
  practice,
}) => {
  const { db, sessionId } = practice;
  const [viewer] = await db`select user_id from fkh_sessions where id=${sessionId}`;
  await db`update fkh_shots set review_status='user_excluded' where user_id=${viewer.user_id} and session_id!=${sessionId}`;
  await practice.open("/data-chat");
  const summary = page.locator("[data-chat-session-summary]");
  await expect(summary).toContainText("1 session");
  await expect(page.locator("[data-data-chat-starters]")).not.toContainText("last two");
  await db`update fkh_shots set review_status='user_excluded' where user_id=${viewer.user_id}`;
  await page.reload();
  await expect(page.locator("[data-data-chat-starters]")).toContainText("What should I practise?");
  await expect(summary).toHaveCount(0);
  await db`delete from fkh_entitlements where user_id=${viewer.user_id} and source='e2e-fixture'`;
  await page.reload();
  await expect(page.getByText("Pro access required", { exact: true })).toBeVisible();
  await expect(page.locator("[data-data-chat-starters]")).toHaveCount(0);
  await expect(page.locator("#data-chat-question")).toHaveCount(0);
});
