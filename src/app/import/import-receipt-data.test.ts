import { describe, expect, it } from "vitest";
import { parseRapsodoCsv } from "@/lib/rapsodo/parser";
import { importReceiptData } from "./import-receipt-data";

function file(id = "a") {
  const rawCsvText =
    "Club Type,Carry Distance (yd),Total Distance (yd),Ball Speed,Launch Angle,Side Carry (yd)\n7 Iron,151,158,116,18.1,-4\nDriver,232,251,147,13.4,12";
  return {
    id,
    fileName: id + ".csv",
    fileSizeBytes: rawCsvText.length,
    rawCsvText,
    parsed: parseRapsodoCsv(rawCsvText),
  };
}
describe("launch monitor preview receipt", () => {
  it("counts each row once and excludes labels and totals", () => {
    const f = file();
    const [first] = f.parsed.rawRows;
    for (const [i, rowType] of (
      ["preamble", "header", "summary", "unknown", "shot"] as const
    ).entries()) {
      f.parsed.rawRows.push({ ...first, rowNumber: i + 4, rowType });
    }
    expect(importReceiptData([f, file("b")])).toEqual({
      names: ["a.csv", "b.csv"],
      clubs: ["7 Iron", "Driver"],
      ready: 4,
      review: 2,
      skipped: [{ fileName: "a.csv", rows: [7, 8] }],
      unresolved: 0,
    });
  });
  it("uses the current correction without clearing independent warnings", () => {
    const f = file();
    const [first, second] = f.parsed.shots;
    first.clubType = "unknown";
    first.warnings = ["Club type was missing or could not be normalised."];
    second.clubIdentityProvenance = "inferred";
    second.warnings = ["Distance missing", "Missing unit"];
    expect(importReceiptData([f])).toMatchObject({ ready: 0, review: 2, unresolved: 2, clubs: [] });
    expect(importReceiptData([f], () => ({ club: "pw" }))).toMatchObject({
      ready: 1,
      review: 1,
      unresolved: 0,
      clubs: ["Pitching Wedge"],
    });
  });
  it("keeps unmapped shots in the review count and scopes by file", () => {
    expect(
      importReceiptData([file(), file("b")], (f) => ({ needsMapping: f.id === "a" })),
    ).toMatchObject({ ready: 2, review: 2 });
  });
});
