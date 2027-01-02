import { createCourseTwinProjector } from "./course-twin-geometry";
import { roundHistoryScore, type HistoryHole } from "./round-history-evidence";

type Scorecard = {
  id: string;
  date: Date;
  roundStatus: string;
  type: string;
  teeSetId: string | null;
  scorecardJson: HistoryHole[] | null;
};

type MappedHole = {
  holeNumber: number;
  teeLat: number;
  teeLng: number;
  greenLat: number;
  greenLng: number;
  centerlineGeojson: { coordinates: [number, number][] };
};

function completeScorecard(round: Scorecard) {
  const holes = round.scorecardJson;
  if (round.roundStatus !== "complete" || !Array.isArray(holes) || ![9, 18].includes(holes.length))
    return null;
  if (
    holes.some(
      (h) =>
        !h ||
        !Number.isInteger(h.holeNumber) ||
        h.holeNumber < 1 ||
        h.holeNumber > 18 ||
        !Number.isInteger(h.par) ||
        h.par < 1 ||
        !Number.isInteger(h.score),
    ) ||
    new Set(holes.map((h) => h.holeNumber)).size !== holes.length
  )
    return null;
  const { complete, totalScore, toPar } = roundHistoryScore(holes, round.roundStatus);
  if (!complete || totalScore === null || toPar === null) return null;
  const card = [...holes].sort((a, b) => a.holeNumber - b.holeNumber);
  const signature = card.map((h) => h.holeNumber + "." + h.par).join("/");
  const worst = card.reduce((a, b) => (b.score! - b.par > a.score! - a.par ? b : a));
  const over = worst.score! - worst.par;
  return {
    round,
    signature,
    totalScore,
    toPar,
    revisit: over > 0 ? { number: worst.holeNumber, over, par: worst.par } : null,
    length: holes.length,
  };
}

/** One course at a time. An unknown tee cannot establish a comparable best. */
export function courseVisit(rounds: Scorecard[], tees: { id: string; name: string }[]) {
  const results = rounds
    .flatMap((round) => completeScorecard(round) ?? [])
    .sort((a, b) => b.round.date.getTime() - a.round.date.getTime());
  const latest = results[0];
  if (!latest) return null;
  const tee = tees.find((t) => t.id === latest.round.teeSetId);
  const comparable = tee
    ? results.filter(
        (item) =>
          item.round.type === latest.round.type &&
          item.round.teeSetId === tee.id &&
          item.signature === latest.signature,
      )
    : [];
  const best = comparable.length
    ? comparable.reduce((a, b) => (a.totalScore <= b.totalScore ? a : b))
    : null;
  return {
    id: latest.round.id,
    date: latest.round.date.toISOString(),
    score: latest.totalScore,
    toPar: latest.toPar,
    tee: tee?.name ?? null,
    format: latest.round.type === "real_round" ? "Course" : "Simulator",
    length: latest.length,
    count: results.length,
    best: best ? { score: best.totalScore, id: best.round.id, count: comparable.length } : null,
    revisit: latest.revisit,
  };
}
export type CourseVisit = NonNullable<ReturnType<typeof courseVisit>>;

/** A north-up routing diagram. Only mapped coordinates from a single complete tee are used. */
export function courseRouting(holes: MappedHole[], highlight?: number) {
  const sorted = [...holes].sort((a, b) => a.holeNumber - b.holeNumber);
  if (![9, 18].includes(sorted.length) || sorted.some((h, i) => h.holeNumber !== i + 1))
    return null;
  const valid = (lat: number, lng: number) =>
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) < 90 &&
    Math.abs(lng) <= 180 &&
    (lat !== 0 || lng !== 0);
  const project = createCourseTwinProjector(sorted[0].teeLat, sorted[0].teeLng);
  const lines = [];
  for (const h of sorted) {
    if (!valid(h.teeLat, h.teeLng) || !valid(h.greenLat, h.greenLng)) return null;
    const start = project(h.teeLat, h.teeLng),
      end = project(h.greenLat, h.greenLng);
    const length = Math.hypot(start[0] - end[0], start[2] - end[2]);
    if (length < 5 || length > 1500) return null;
    const coords = h.centerlineGeojson?.coordinates;
    const mid = (Array.isArray(coords) ? coords : [])
      .slice(1, -1)
      .filter((p) => Array.isArray(p) && valid(p[1], p[0]))
      .map(([lng, lat]) => project(lat, lng))
      .filter(([x, , z]) => Math.hypot(x - start[0], z - start[2]) < length * 1.5);
    const step = Math.max(1, Math.ceil(mid.length / 8));
    lines.push([start, ...mid.filter((_, i) => i % step === 0), end]);
  }
  const points = lines.flat(),
    xs = points.map((p) => p[0]),
    ys = points.map((p) => p[2]);
  const left = Math.min(...xs),
    top = Math.min(...ys),
    w = Math.max(...xs) - left,
    h = Math.max(...ys) - top;
  if (Math.max(w, h) > 10000) return null;
  const scale = Math.min(180 / w, 128 / h);
  const routes = lines.map((line) =>
    line.map(
      ([x, , y]) =>
        Math.round(98 + (x - left - w / 2) * scale) +
        "," +
        Math.round(72 + (y - top - h / 2) * scale),
    ),
  );
  const path = (route: string[]) => "M" + route.join("L");
  const active = highlight ? routes[highlight - 1] : null;
  return {
    routes: routes.map(path).join(""),
    greens: routes.map((route) => "M" + route.at(-1) + "h.1").join(""),
    focus: active ? { line: path(active), tee: active[0], green: active.at(-1)! } : null,
    holes: lines.length,
  };
}
export type CourseRouting = NonNullable<ReturnType<typeof courseRouting>>;
