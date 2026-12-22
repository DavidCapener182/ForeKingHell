import { describe, expect, it } from "vitest";
import { formatUnlockDate, unlockDayKey } from "./unlock-date";

describe("achievement dates", () => {
  it("uses a consistent London day for the calendar, badge and ledger", () => {
    const bst = "2026-06-29T23:04:00Z";
    expect(unlockDayKey(new Date(bst))).toBe("2026-06-30");
    expect(formatUnlockDate(bst)).toBe("30 Jun, 00:04");
    expect(formatUnlockDate(bst, true)).toBe("00:04");
    expect(formatUnlockDate("2026-12-22T19:44:00Z")).toBe("22 Dec, 19:44");
  });
  it("does not invent a date for missing evidence", () => {
    expect(formatUnlockDate(null)).toBe("--");
    expect(formatUnlockDate("not recorded")).toBe("--");
  });
});
