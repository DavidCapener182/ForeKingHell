import { describe, it, expect } from "vitest";
import {
  chatSessionFocus,
  sessionEvidence,
  sessionLabel,
  type ChatSession,
} from "./chat-session-focus";
const current: ChatSession = {
  id: "latest",
  clubId: "iron",
  type: "range",
  date: new Date("2027-01-02T00:00Z"),
  clubType: "7i",
  count: 21,
  median: 150,
  low: 144,
  high: 155,
  fileName: "My folder/New Year.csv",
};
const previous = {
  ...current,
  id: "earlier",
  date: new Date("2026-12-30T15:00Z"),
  fileName: "Iron practice.csv",
  median: 152,
};
describe("data chat session questions", () => {
  it("offers neutral comparisons with specific session citations", () => {
    const focus = chatSessionFocus([
      current,
      { ...current, clubType: "driver", clubId: "driver" },
      previous,
    ]);
    expect(focus.map((row) => row.question)).toEqual([
      "What changed in my last two 7-iron sessions?",
      "How consistent was my driver carry in my last session?",
    ]);
    const { citations, lines } = sessionEvidence(focus[0].question, focus);
    expect(citations.map((c) => c.label)).toEqual([
      "New Year · 2 Jan 2027",
      "Iron practice · 30 Dec 2026",
    ]);
    expect(citations.map((c) => c.href)).toEqual(["/sessions/latest", "/sessions/earlier"]);
    expect(lines.map((line) => JSON.parse(line).medianCarryYd)).toEqual([150, 152]);
    expect(lines.join("")).not.toContain("New Year");
    expect(sessionEvidence("What is my handicap?", focus)).toEqual({ citations: [], lines: [] });
    expect(sessionEvidence(focus[1].question, focus).citations).toHaveLength(1);
  });
  it("does not pool clubs, modes, repeated session IDs or sparse samples", () => {
    for (const other of [
      { ...previous, clubId: "replacement" },
      { ...previous, type: "simulator" },
      current,
      { ...previous, count: 2 },
    ]) {
      const focus = chatSessionFocus([current, other]);
      expect(focus[0].question).toContain("median 7-iron");
      expect(focus[0].sessions).toHaveLength(1);
    }
    expect(chatSessionFocus([{ ...current, count: 1 }])[1].question).not.toContain("consistent");
  });
  it("ignores unrecognised clubs and absent measurements", () => {
    expect(chatSessionFocus([])).toEqual([]);
    expect(
      chatSessionFocus([
        { ...current, clubType: "unknown" },
        { ...previous, median: NaN },
      ]),
    ).toEqual([]);
    expect(sessionLabel({ ...current, fileName: null })).toBe("Range practice · 2 Jan 2027");
  });
});
