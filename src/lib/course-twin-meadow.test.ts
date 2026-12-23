import { describe, expect, it } from "vitest";
import { fairwayMeadow, meadowClearance, clearsTeeView, meadowPatches } from "./course-twin-meadow";
import type { CourseTwinFeature, CourseTwinHole } from "./course-twin-contract";

const strip: CourseTwinFeature = {
  id: "first",
  holeNumber: 1,
  type: "fairway",
  source: "fixture",
  rings: [
    [
      [-10, 0, 0],
      [10, 0, 0],
      [10, 0, 400],
      [-10, 0, 400],
    ],
  ],
};
const hole: CourseTwinHole = {
  holeNumber: 1,
  par: 4,
  yards: 437,
  strokeIndex: null,
  tee: [0, 0, 0],
  green: [0, 0, 400],
  centerline: [],
};
describe("Parkland scenery", () => {
  it("keeps every grass tuft in a stable spatial batch, including west of the origin", () => {
    const a = { x: -1, z: 2 },
      b = { x: 1, z: 2 },
      c = { x: -2, z: 3 },
      d = { x: 1, z: 77 };
    expect(meadowPatches([a, b, c, d])).toEqual([
      ["-1,0", [a, c]],
      ["0,0", [b]],
      ["0,1", [d]],
    ]);
    expect(meadowPatches([])).toEqual([]);
  });
  it("keeps planting off playing surfaces, roads and buildings across grid cells", () => {
    for (const type of ["tee", "green", "fairway", "bunker", "water"] as const) {
      const clear = meadowClearance([{ ...strip, type }], {
        roads: [
          {
            width: 4,
            points: [
              [-80, 0, 45],
              [80, 0, 45],
            ],
          },
        ],
        parking: [],
        buildings: [
          {
            ring: [
              [-40, 1],
              [-20, 1],
              [-20, 10],
              [-40, 10],
            ],
          },
        ],
      });
      expect(clear(-4, 350)).toBe(false);
      expect(clear(-32, 5)).toBe(false);
      expect(clear(40, 46)).toBe(false);
      expect(clear(40, 50)).toBe(true);
    }
  });
  it("adds detail without moving the existing tufts or changing terrain heights", () => {
    const clear = meadowClearance([strip], null);
    const render = (high: boolean) => fairwayMeadow(hole, [strip], clear, (x, z) => x + z, high);
    const low = render(false),
      high = render(true);
    expect(low).toHaveLength(900);
    expect(high.length).toBeGreaterThan(low.length);
    expect(high.length).toBeLessThanOrEqual(2400);
    expect(high.slice(0, low.length)).toEqual(low);
    expect(high.every(({ x, y, z }) => clear(x, z) && y === x + z)).toBe(true);
    expect(
      fairwayMeadow(
        hole,
        [strip],
        () => false,
        () => 0,
        true,
      ),
    ).toEqual([]);
  });
});

it("keeps crowns outside the view behind each tee", () => {
  const oak = { x: 5, z: -13, height: 15, widthScale: 1 };
  expect(clearsTeeView(oak, [hole], 14)).toBe(false);
  expect(clearsTeeView({ ...oak, x: 25 }, [hole], 14)).toBe(true);
});
