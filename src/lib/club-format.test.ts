import { describe, expect, it } from "vitest";

import {
  clubSortValue,
  currentBagClubs,
  formatClubIdentityLabel,
  formatCompanionClubType,
  shotFilterClubTypes,
} from "@/lib/club-format";

describe("companion club labels", () => {
  it("keeps full names and compact codes in club order for adjacent gaps", () => {
    const clubs = ["Pitching Wedge", "7 Iron", "Driver", "5w", "4 Hybrid", "SW"];
    const ordered = [...clubs].sort((a, b) => clubSortValue(a) - clubSortValue(b));
    expect(ordered).toEqual(["Driver", "5w", "4 Hybrid", "7 Iron", "Pitching Wedge", "SW"]);
    expect(ordered.map(clubSortValue)).toEqual(
      ["driver", "5w", "4h", "7i", "pw", "sw"].map(clubSortValue),
    );
  });
  it.each([
    ["driver", "Driver"],
    ["7i", "7 Iron"],
    ["3w", "3 Wood"],
    ["4h", "4 Hybrid"],
    ["pw", "Pitching Wedge"],
    ["sw", "Sand Wedge"],
  ])("formats %s as %s", (club, label) => {
    expect(formatCompanionClubType(club)).toBe(label);
  });
});

it("keeps current equipment and standalone generic clubs but hides retired and duplicate entries", () => {
  const clubs = [
    { type: "7i", active: false, brand: "Old" },
    { type: "7i", active: true, brand: "TaylorMade", model: "Qi" },
    { type: "7i", active: true, brand: " " },
    { type: "sw", active: true },
  ];
  expect(currentBagClubs(clubs)).toEqual([clubs[1], clubs[3]]);
});
it("distinguishes clubs sharing the same model", () => {
  expect(formatClubIdentityLabel({ type: "5w", brand: "TaylorMade", model: "Qi4D Max" })).toBe(
    "5W · TaylorMade Qi4D Max",
  );
  expect(formatClubIdentityLabel({ type: "driver", brand: "TaylorMade", model: "Qi4D Max" })).toBe(
    "Driver · TaylorMade Qi4D Max",
  );
});

it("keeps the named Driver and 5W when unused imported club types are retired", () => {
  const current = [
    { type: "driver", active: true, brand: "TaylorMade", model: "Qi4D Max" },
    { type: "5w", active: true, brand: "TaylorMade", model: "Qi4D Max" },
    { type: "9i", active: true, brand: "TaylorMade", model: "Qi" },
  ];
  const retired = ["3w", "5h", "7h", "dr", "driver", "5w"].map((type) => ({
    type,
    active: false,
  }));
  const clubs = [...retired, ...current];
  const before = structuredClone(clubs);

  expect(currentBagClubs(clubs)).toEqual(current);
  expect(shotFilterClubTypes(clubs)).toEqual(["driver", "5w", "9i"]);
  expect(shotFilterClubTypes(clubs, "3w")).toEqual(["driver", "5w", "9i", "3w"]);
  expect(shotFilterClubTypes(clubs, "driver")).toEqual(["driver", "5w", "9i"]);
  expect(shotFilterClubTypes(clubs, "unknown")).toEqual(["driver", "5w", "9i"]);
  expect(clubs).toEqual(before);
});
