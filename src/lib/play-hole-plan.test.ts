import { describe, expect, it } from "vitest";
import type { CourseTwinFeature, CourseTwinManifest } from "./course-twin-contract";
import { playHoles } from "./play-hole-plan";

const tee = {
  holeNumber: 1,
  par: 4,
  yards: 367,
  teeLat: 0,
  teeLng: 0,
  greenLat: 0,
  greenLng: 0.003,
  centerlineGeojson: {
    coordinates: [
      [0, 0],
      [0.001, 0.0003],
      [0.003, 0],
    ] as [number, number][],
  },
};
const origin: CourseTwinManifest["origin"] = {
  latitude: 0,
  longitude: 0,
  elevationM: 0,
  coordinateSystem: "LOCAL_ENU_METRES",
};
const mapped: CourseTwinFeature = {
  id: "fairway",
  holeNumber: 1,
  type: "fairway",
  source: "OSM",
  rings: [
    [
      [12, 0, 5],
      [15, 0, -5],
      [150, 0, 0],
    ],
  ],
};
describe("Play hole book", () => {
  it("uses only the current hole and mapped course surfaces, excluding estimates and invalid polygons", () => {
    const [hole] = playHoles([tee], {
      origin,
      features: [
        mapped,
        { ...mapped, type: "green", holeNumber: 2 },
        { ...mapped, type: "bunker", holeNumber: null },
        { ...mapped, type: "water", source: "Estimated" },
        { ...mapped, type: "rough", source: "prototype" },
        {
          ...mapped,
          type: "trees",
          rings: [
            [
              [NaN, 0, 2],
              [2, 0, 3],
              [5, 0, 6],
            ],
          ],
        },
      ],
    });
    expect(hole.plan?.shapes).toEqual({
      fairway: expect.stringMatching(/^M.*Z$/),
      bunker: expect.stringMatching(/^M.*Z$/),
    });
    expect(hole.plan?.bends).toBe(true);
    expect(hole.plan?.tee[0]).toBeLessThan(hole.plan!.green[0]);
    expect(hole.plan?.tee[1]).toEqual(hole.plan?.green[1]);
  });
  it("respects a partial scorecard, preserves saved pars and never substitutes a different tee's map", () => {
    const card = [
      { holeNumber: 12, score: null },
      { holeNumber: 1, score: 4, par: 5 },
    ];
    const holes = playHoles([tee, { ...tee, holeNumber: 2 }], null, card);
    expect(holes).toMatchObject([
      { holeNumber: 1, par: 5, score: 4, yards: 367, plan: { shapes: {} } },
      { holeNumber: 12, score: null, plan: null },
    ]);
    expect(card[0].holeNumber).toBe(12);
  });
  it("safely omits a broken route and leaves missing geography unillustrated", () => {
    const holes = playHoles(
      [
        { ...tee, greenLng: 0 },
        { ...tee, holeNumber: 2, teeLat: NaN },
        {
          ...tee,
          holeNumber: 3,
          centerlineGeojson: {
            coordinates: [
              [0, 0],
              [NaN, 5],
              [0, 1],
            ],
          },
        },
      ],
      null,
    );
    expect(holes[0].plan).toBeNull();
    expect(holes[1].plan).toBeNull();
    expect(holes[2].plan?.bends).toBe(false);
    expect(holes[2].plan?.route).not.toContain("NaN");
  });
});
