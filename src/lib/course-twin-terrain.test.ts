import { describe, expect, it } from "vitest";

import { courseTwinGreenContours } from "./course-twin-green-contours";
import type { CourseTwinTerrainAsset } from "@/lib/course-twin-contract";
import {
  createCourseTwinTerrainSampler,
  decodeCourseTwinHeightmap,
} from "@/lib/course-twin-terrain";

const asset: CourseTwinTerrainAsset = {
  url: "/terrain.f32",
  encoding: "float32_le_relative_metres",
  width: 2,
  height: 2,
  localBounds: { minX: -10, maxX: 10, minZ: -20, maxZ: 20 },
  geographicBounds: {
    minLatitude: 53,
    maxLatitude: 54,
    minLongitude: -3,
    maxLongitude: -2,
  },
  minElevationM: 10,
  maxElevationM: 40,
  sha256: "test",
};

describe("Course Twin terrain package", () => {
  it("decodes little-endian floats and rejects truncated packages", () => {
    const source = new Float32Array([0, 10, 20, 30]);
    expect([...decodeCourseTwinHeightmap(source.buffer, asset)]).toEqual([0, 10, 20, 30]);
    expect(() => decodeCourseTwinHeightmap(source.buffer.slice(0, 8), asset)).toThrow(
      /size mismatch/,
    );
  });

  it("samples the raster bilinearly in local course coordinates", () => {
    const sample = createCourseTwinTerrainSampler(asset, new Float32Array([0, 10, 20, 30]));
    expect(sample(-10, -20)).toBe(0);
    expect(sample(10, 20)).toBe(30);
    expect(sample(0, 0)).toBe(15);
    expect(sample(-100, -100)).toBe(0);
  });

  it("filters hillside artefacts only on coarse unverified greens, preserving local direction", () => {
    const heightmap = {
      ...asset,
      width: 31,
      height: 31,
      localBounds: { minX: -60, minZ: -60, maxX: 60, maxZ: 60 },
    };
    const data = (slope: number) =>
      Float32Array.from({ length: 31 * 31 }, (_, i) => ((i % 31) - 15) * 4 * slope);
    const manifest: Parameters<typeof courseTwinGreenContours>[0] = {
      terrain: {
        kind: "global_dem",
        resolutionM: 30,
        heightmap,
        imagery: null,
        verticalDatum: null,
        warning: "Modelled",
      },
      quality: {
        grade: "C",
        verified: false,
        expectedHoles: 1,
        mappedHoles: 1,
        mappedFeatures: 1,
        warnings: [],
      },
      holes: [
        {
          holeNumber: 1,
          par: 3,
          yards: 120,
          strokeIndex: null,
          tee: [-110, 0, 0],
          green: [0, 0, 0],
          centerline: [],
        },
      ],
      features: [
        {
          type: "green",
          id: "one",
          source: "estimated_centerline",
          holeNumber: 1,
          rings: [
            [
              [-12, 0, -12],
              [12, 0, -12],
              [12, 0, 12],
              [-12, 0, 12],
            ],
          ],
        },
      ],
    };
    const src = data(0.13);
    const modelled = courseTwinGreenContours(manifest, src);
    const ground = createCourseTwinTerrainSampler(heightmap, modelled);
    expect(ground(4, 0)).toBeGreaterThan(0.05);
    expect(ground(4, 0)).toBeLessThan(0.14);
    expect(ground(48, 0)).toBeCloseTo(48 * 0.13, 4);
    expect(src).toEqual(data(0.13));
    const gentle = data(0.012);
    expect(courseTwinGreenContours(manifest, gentle)).toBe(gentle);
    expect(
      courseTwinGreenContours(
        { ...manifest, quality: { ...manifest.quality, verified: true } },
        src,
      ),
    ).toBe(src);
    const surveyed = {
      holeNumber: 1,
      capturedAt: "2026-05-01",
      sourceName: "Survey",
      sourceUrl: null,
      gridSpacingM: 0.5,
      verticalAccuracyMm: 9,
      localBounds: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 },
      width: 2,
      height: 2,
      elevationsM: [0, 0, 0, 0],
    };
    expect(courseTwinGreenContours({ ...manifest, puttingSurfaces: [surveyed] }, src)).toBe(src);
  });

  it("uses a reviewed putting grid inside its bounds without affecting surrounding terrain", () => {
    const sample = createCourseTwinTerrainSampler(asset, new Float32Array([0, 10, 20, 30]), [
      {
        holeNumber: 1,
        sourceName: "Survey",
        sourceUrl: null,
        capturedAt: "2026-07-01T00:00:00.000Z",
        gridSpacingM: 0.25,
        verticalAccuracyMm: 8,
        localBounds: { minX: -2, maxX: 2, minZ: -2, maxZ: 2 },
        width: 2,
        height: 2,
        elevationsM: [5, 6, 7, 8],
      },
    ]);
    expect(sample(0, 0)).toBe(6.5);
    expect(sample(9, 19)).toBeCloseTo(29, 5);
  });
});
