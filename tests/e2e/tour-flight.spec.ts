import { expect, test } from "@playwright/test";

for (const width of [320, 390, 768, 1440]) {
  test(`sample bag stays usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 380 ? 568 : 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await page.getByRole("button", { name: "Essential only" }).click();
    const bag = page.getByRole("group", { name: "Sample bag" });
    for (const [club, carry] of [
      ["7 Iron", "158"],
      ["Wedge", "96"],
      ["Driver", "242"],
    ]) {
      const button = bag.getByRole("button", { name: club, exact: true });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(bag.locator("[aria-pressed=true]")).toHaveCount(1);
      await expect(bag.locator("[aria-live]")).toContainText(carry);
    }
    await bag.getByRole("button", { name: "Replay sample flight" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width + 1,
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(bag.getByRole("button", { name: "Replay sample flight" })).toBeHidden();
    await expect(bag.locator("[aria-live]")).toContainText("242");
  });
}

test("new golfers can switch to password sign-in without losing their destination", async ({
  page,
}) => {
  await page.goto("/login?mode=join&next=%2Fbag");
  await page.getByRole("button", { name: "Essential only" }).click();
  await expect(page.locator("#magic-email")).toBeVisible();
  await expect(page.locator("#password")).toHaveCount(0);
  await page.getByRole("link", { name: "Sign in with your password" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fbag/);
  const password = page.locator("#password");
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(password).toHaveAttribute("type", "password");
});
