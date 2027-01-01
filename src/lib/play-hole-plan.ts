import type {
  CourseTwinFeature,
  CourseTwinManifest,
  CourseTwinPoint,
} from "./course-twin-contract";
import { createCourseTwinProjector } from "./course-twin-geometry";
import { mobilePlanFeatures } from "./course-twin-mobile-plan";

type Point = [number, number];
type TeeHole = {
  holeNumber: number;
  par: number;
  yards: number;
  teeLat: number;
  teeLng: number;
  greenLat: number;
  greenLng: number;
  centerlineGeojson: { coordinates: Point[] };
};

export type PlayHole = {
  holeNumber: number;
  par?: number;
  yards?: number;
  score?: number | null;
  plan?: ReturnType<typeof projectHole>;
};

export function playHoles(
  tee: TeeHole[],
  manifest: Pick<CourseTwinManifest, "features" | "origin"> | null,
  scorecard?: PlayHole[] | null,
): PlayHole[] {
  const rows = scorecard?.length ? scorecard : tee;
  return [...rows]
    .sort((a, b) => a.holeNumber - b.holeNumber)
    .map((row) => {
      const hole = tee.find((entry) => entry.holeNumber === row.holeNumber);
      return {
        holeNumber: row.holeNumber,
        par: row.par ?? hole?.par,
        yards: row.yards ?? hole?.yards,
        score: "score" in row ? row.score : null,
        plan: hole ? projectHole(hole, manifest) : null,
      };
    });
}

const layers = ["rough", "trees", "fairway", "tee", "green", "water", "bunker"] as const;
type Layer = (typeof layers)[number];

// Rotate the selected tee's line into a 720 × 240 book, keeping one scale in both axes.
// Only the visible, rounded SVG paths travel to the client, never the entire terrain model.
function projectHole(
  hole: TeeHole,
  manifest: Pick<CourseTwinManifest, "features" | "origin"> | null,
) {
  const validPosition = (lat: number, lng: number) =>
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  if (!validPosition(hole.teeLat, hole.teeLng) || !validPosition(hole.greenLat, hole.greenLng))
    return null;
  const project = createCourseTwinProjector(
    manifest?.origin.latitude ?? hole.teeLat,
    manifest?.origin.longitude ?? hole.teeLng,
  );
  const start = project(hole.teeLat, hole.teeLng);
  const end = project(hole.greenLat, hole.greenLng);
  const dx = end[0] - start[0],
    dz = end[2] - start[2];
  const length = Math.hypot(dx, dz);
  if (!Number.isFinite(length) || length < 5 || length > 1200) return null;
  const rotate = ([x, , z]: CourseTwinPoint): Point => [
    ((x - start[0]) * dx + (z - start[2]) * dz) / length,
    ((z - start[2]) * dx - (x - start[0]) * dz) / length,
  ];
  const coordinates = hole.centerlineGeojson?.coordinates;
  const middle = (Array.isArray(coordinates) ? coordinates : [])
    .slice(1, -1)
    .flatMap((point) =>
      Array.isArray(point) && validPosition(point[1], point[0])
        ? [rotate(project(point[1], point[0]))]
        : [],
    )
    .filter(([x, y]) => x >= -30 && x <= length + 30 && Math.abs(y) <= length);
  const line: Point[] = [[0, 0], ...middle, [length, 0]];
  const xs = line.map(([x]) => x),
    ys = line.map(([, y]) => y);
  const left = Math.min(...xs),
    right = Math.max(...xs);
  const top = Math.min(...ys),
    bottom = Math.max(...ys);
  const scale = Math.min(580 / (right - left), 132 / Math.max(1, bottom - top), 6);
  const screen = ([x, y]: Point): Point => [
    Math.round(360 + scale * (x - (right + left) / 2)),
    Math.round(120 + scale * (y - (top + bottom) / 2)),
  ];
  const points = line.map(screen);
  const shapes: Partial<Record<Layer, string>> = {};
  const features = manifest ? mobilePlanFeatures(manifest, hole.holeNumber) : [];
  for (const layer of layers) {
    const d = features
      .filter((f) => f.type === layer && !/estimated|prototype/i.test(f.source))
      .map((feature) => polygonPath(feature, (p) => screen(rotate(p))))
      .join("");
    if (d) shapes[layer] = d;
  }
  return {
    tee: points[0],
    green: points[points.length - 1],
    route: points.join(" "),
    bends: middle.length > 0,
    shapes,
    unitsPerMetre: scale,
  };
}

function polygonPath(feature: CourseTwinFeature, project: (p: CourseTwinPoint) => Point) {
  return feature.rings
    .map((ring) => {
      const points = ring.map(project);
      if (
        points.length < 3 ||
        points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y)) ||
        points.every(([x]) => x < 0) ||
        points.every(([x]) => x > 720) ||
        points.every(([, y]) => y < 0) ||
        points.every(([, y]) => y > 240)
      )
        return "";
      const distinct = points.filter(
        ([x, y], i) => !i || x !== points[i - 1][0] || y !== points[i - 1][1],
      );
      return distinct.length >= 3 ? "M" + distinct.join(" ") + "Z" : "";
    })
    .join("");
}
