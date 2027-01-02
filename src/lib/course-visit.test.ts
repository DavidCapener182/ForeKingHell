import { describe, it, expect } from "vitest";
import { courseVisit, courseRouting } from "./course-visit";

const tees = [
  { name: "Gold", id: "one" },
  { name: "Silver", id: "two" },
];
function round(id: string, day: number, delta = 0) {
  return {
    id,
    type: "real_round",
    roundStatus: "complete",
    teeSetId: "one",
    date: new Date(Date.UTC(2026, 11, day)),
    scorecardJson: Array.from({ length: 9 }, (_, i) => ({
      holeNumber: i + 1,
      par: 4,
      score: i === 2 ? 4 + delta : 4,
    })),
  };
}
describe("Course cards", () => {
  it("compares the same holes, tees and scoring context even when scores were entered in a different order", () => {
    const newest = round("latest", 2, 2);
    const earlier = round("earlier", 1, 1);
    earlier.scorecardJson.reverse();
    const back = round("back", 1);
    back.scorecardJson.forEach((h) => (h.holeNumber += 9));
    const differentPar = round("changed", 1);
    differentPar.scorecardJson[0].par = 3;
    const data = courseVisit(
      [
        earlier,
        { ...round("sim", 1), type: "simulator" },
        back,
        newest,
        { ...round("other", 1), teeSetId: "two" },
        differentPar,
        { ...round("partial", 3), roundStatus: "in_progress" },
      ],
      tees,
    );
    expect(data).toMatchObject({
      id: "latest",
      score: 38,
      toPar: 2,
      tee: "Gold",
      best: { score: 37, id: "earlier", count: 2 },
      revisit: { number: 3, over: 2 },
    });
  });
  it("never assigns a best to an unknown tee, or a costly hole without a dropped shot", () => {
    expect(courseVisit([{ ...round("x", 1), teeSetId: null }], tees)).toMatchObject({
      tee: null,
      best: null,
      revisit: null,
    });
    expect(courseVisit([round("unscored", 1, -4)], tees)).toBeNull();
    const duplicate = round("duplicate", 1);
    duplicate.scorecardJson[2].holeNumber = 1;
    expect(courseVisit([duplicate], tees)).toBeNull();
  });
  it("only projects valid, complete layouts and highlights the recorded hole", () => {
    const holes = Array.from({ length: 9 }, (_, i) => ({
      holeNumber: i + 1,
      teeLat: 52,
      teeLng: -4 + i * 0.001,
      greenLat: 52.001,
      greenLng: -4 + i * 0.001,
      centerlineGeojson: { coordinates: [] },
    }));
    const diagram = courseRouting(holes, 3)!;
    expect(diagram.routes.split("M").slice(1)).toHaveLength(9);
    expect(diagram.focus?.line).toEqual("M" + diagram.routes.split("M")[3]);
    expect(courseRouting(holes, 15)?.focus).toBeNull();
    expect(courseRouting(holes.slice(1))).toBeNull();
    holes[3].teeLat = NaN;
    expect(courseRouting(holes)).toBeNull();
  });
});
