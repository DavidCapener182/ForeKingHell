import { describe, expect, it } from "vitest";
import { sessionLandingMaps } from "./session-landing-map";

const landing = (carryYd: number | null, sideCarryYd: number | null) => ({
  carryYd,
  sideCarryYd,
  trusted: true,
});

describe("session landing maps", () => {
  it("retains real zeroes and rejects incomplete, excluded and flagged measurements", () => {
    const maps = sessionLandingMaps(
      new Map([
        [
          "empty",
          [
            landing(null, 5),
            landing(200, null),
            landing(100, Infinity),
            landing(-1, 0),
            { ...landing(100, 5), trusted: false },
            { ...landing(240, 0), alignmentFlagged: true },
          ],
        ],
        ["valid", [landing(0, 0), landing(200, 10), landing(230, -10), landing(211, 10.1)]],
      ]),
      "yards",
    );
    expect(maps.has("empty")).toBe(false);
    expect(maps.get("valid")).toMatchObject({ inside: 3, count: 4, target: "10 yd" });
  });
  it("uses a shared, expandable scale and preserves totals in dense groups", () => {
    const points = Array.from({ length: 2000 }, () => landing(240, 3));
    const maps = sessionLandingMaps(
      new Map([
        ["long", [landing(331, -89)]],
        ["short", points],
      ]),
      "metres",
    );
    expect(maps.get("short")).toMatchObject({
      width: "82.3 m",
      height: "320 m",
      target: "9.1 m",
      inside: 2000,
      cells: [{ count: 2000 }],
    });
    expect(maps.get("long")).toMatchObject({
      width: "82.3 m",
      height: "320 m",
      inside: 0,
      cells: [{ x: 0, y: 1, count: 1 }],
    });
  });
});
