import { test as base, expect, type Locator, type Page } from "@playwright/test";
import postgres from "postgres";
import { prepareFlightPathFixture } from "./flight-path-fixture";
import { hasLocalAuthBypass } from "./helpers";

type PracticeFixture = {
  sessionId: string;
  db: ReturnType<typeof postgres>;
  open: (path: string) => Promise<void>;
};

export const test = base.extend<{ practice: PracticeFixture }>({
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

export async function center(control: Locator) {
  await control.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
}

export async function fits(control: Locator) {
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

export async function dragRight(page: Page, slider: Locator) {
  await center(slider);
  const rect = (await slider.boundingBox())!;
  const y = rect.y + rect.height / 2;
  await page.mouse.move(rect.x + rect.width * 0.5, y);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.85, y, { steps: 8 });
  await page.mouse.up();
}
