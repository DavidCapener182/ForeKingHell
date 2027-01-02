import { expect } from "@playwright/test";
import { test, fits } from "./lm-practice";

const csv =
  "Club Type,Carry Distance (yd),Total Distance (yd),Ball Speed,Launch Angle,Side Carry (yd)\n7 Iron,151,158,116,18.1,-4\nDriver,232,251,147,13.4,12";
const name = "a-long-session-name-from-the-launch-monitor-2026-december.csv";
test("one upload action, a row receipt and no write until explicit save", async ({
  page,
  practice,
  isMobile,
}) => {
  const { db, sessionId } = practice;
  const count = async () =>
    (
      await db`select count(*) as n from fkh_sessions where user_id=(select user_id from fkh_sessions where id=${sessionId})`
    )[0].n;
  const before = await count();
  await practice.open("/import");
  if (isMobile) {
    await page.getByRole("link", { name: "Choose CSV files", exact: true }).click();
    await expect(page.getByRole("button", { name: "Choose CSV from Files" })).toBeEnabled();
  } else {
    await expect(page.getByRole("link", { name: "Choose CSV files", exact: true })).toHaveCount(0);
    const choose = page.getByRole("button", { name: "Choose CSV files", exact: true });
    await expect(choose).toBeEnabled();
    await choose.focus();
    const fileChooser = page.waitForEvent("filechooser");
    await choose.press("Enter");
    await (await fileChooser).setFiles([]);
  }
  const drop = page.locator("[data-csv-dropzone]:visible").first();
  await drop.evaluate(
    (el, { csv, name }) => {
      const dt = new DataTransfer();
      dt.items.add(new File([csv], name, { type: "text/csv" }));
      el.dispatchEvent(
        new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }),
      );
    },
    { csv, name },
  );
  const receipt = page.locator("[data-import-receipt]:visible");
  await expect(receipt).toContainText("Preview · Not saved");
  await expect(receipt).toContainText(name);
  await expect(receipt).toContainText("7 Iron · Driver");
  await expect(receipt.locator("[data-shots-ready]")).toHaveText("2");
  await expect(receipt.locator("[data-rows-to-check]")).toHaveText("0");
  await fits(receipt);
  const link = receipt.getByRole("link");
  await expect(link).toHaveAttribute("href", isMobile ? "#quick-review" : "#import-settings");
  await link.click();
  await expect(page).toHaveURL(isMobile ? /#quick-review$/ : /#import-settings$/);
  expect(await count()).toBe(before);
  if (isMobile) {
    await fits(page.locator("[data-import-sticky-footer]"));
    await page.getByRole("button", { name: "Change file", exact: true }).click();
    await page.locator("#companion-csv-file").setInputFiles({
      name,
      mimeType: "text/csv",
      buffer: Buffer.from(csv.replace("Driver", "Unknown")),
    });
    await expect(receipt.locator("[data-rows-to-check]")).toHaveText("1");
    const save = page.getByRole("button", { name: "Save and build review" });
    await expect(save).toBeDisabled();
    await receipt.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(page.locator("[data-import-sticky-footer]")).toHaveCSS("position", "static");
    await receipt.getByRole("link", { name: "Confirm clubs" }).click();
    await page.locator("[data-uncertain-club-mappings] [role=combobox]").click();
    await page.getByRole("option", { name: "Driver", exact: true }).click();
    await expect(receipt.locator("[data-rows-to-check]")).toHaveText("0");
    await expect(save).toBeEnabled();
    await expect(receipt).toContainText("7 Iron · Driver");
  } else {
    await page.getByRole("button", { name: "Confirm settings", exact: true }).click();
    await expect(receipt.getByRole("link")).toHaveAttribute("href", /#import-(warnings|save)/);
    await page.getByRole("button", { name: "Clear batch" }).click();
    await expect(receipt).toHaveCount(0);
    await page
      .locator("#csv-file")
      .setInputFiles({ name: "not-a-csv.txt", mimeType: "text/plain", buffer: Buffer.from(csv) });
    await expect(page.locator("[data-import-upload-table] [role=alert]")).toContainText(
      "not-a-csv.txt",
    );
  }
  expect(await count()).toBe(before);
});

test("the sample cannot be saved or mixed into a measured upload", async ({ page, practice }) => {
  await practice.open("/import?source=sample");
  const receipt = page.locator("[data-import-receipt]:visible");
  await expect(receipt).toContainText("Sample · Preview only");
  await expect(page.locator("#csv-file")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Save import", exact: true })).toBeDisabled();
  await page.getByRole("link", { name: "Upload your own CSV", exact: true }).click();
  await expect(page).toHaveURL(/source=csv/);
  await expect(receipt).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Choose CSV (files|from Files)$/ })).toBeEnabled();
});
