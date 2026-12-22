"use client";

import { Crosshair, Layers, X } from "lucide-react";
import {
  memo,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
} from "react";

import { holeHasTerrainCoverage } from "@/lib/course-twin-coverage";
import { formatClubType } from "@/lib/club-format";
import type {
  CourseTwinFeature,
  CourseTwinHole,
  CourseTwinManifest,
  CourseTwinReplayShot,
} from "@/lib/course-twin-contract";
import {
  mobilePlanFeatures,
  mobilePlanHasMappedSurfaces,
  projectedLandingEllipse,
} from "@/lib/course-twin-mobile-plan";
import {
  overheadDistance,
  overheadProjection,
  overheadReplayPosition,
} from "@/lib/course-twin-overhead";
import type { MapFlight } from "@/lib/course-twin-map-flight";
import { browserCourseTwinDeviceSignals } from "@/lib/course-twin-performance";
import type { CourseTwinStrategyClub } from "@/lib/course-twin-strategy";
import { courseTwinVisualFeatures } from "@/lib/course-twin-visual-features";
import styles from "./course-twin-overhead.module.css";

type ScreenPoint = [number, number];
type Project = ReturnType<typeof overheadProjection>;
const noShots: CourseTwinReplayShot[] = [];
const noClubs: CourseTwinStrategyClub[] = [];
const layers: CourseTwinFeature["type"][] = [
  "rough",
  "trees",
  "fairway",
  "tee",
  "green",
  "bunker",
  "water",
];

type MapProps = {
  manifest: CourseTwinManifest;
  hole: CourseTwinHole;
  clubs?: CourseTwinStrategyClub[];
  club?: CourseTwinStrategyClub | null;
  shots?: CourseTwinReplayShot[];
  replay?: boolean;
  index?: number;
  progress?: number;
  timeline?: MapFlight | null;
  measure?: boolean;
};

const layerPreference = "course-twin-map-layer";
function useAerialPreference() {
  // Keep the vector layer usable during hydration, offline, or on a metered connection.
  const automatic = useSyncExternalStore(subscribeConnection, readConnection, () => false);
  const [preference, setPreference] = useState<boolean | null>(null);
  function choose(photo: boolean) {
    setPreference(photo);
    try {
      window.sessionStorage.setItem(layerPreference, photo ? "aerial" : "map");
    } catch {
      // Storage can be disabled in an embedded browser. The local choice still works.
    }
  }
  return [preference ?? automatic, choose] as const;
}
function subscribeConnection(update: () => void) {
  const connection = (navigator as Navigator & { connection?: EventTarget }).connection;
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  connection?.addEventListener?.("change", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
    connection?.removeEventListener?.("change", update);
  };
}
function readConnection() {
  try {
    const saved = window.sessionStorage.getItem(layerPreference);
    if (saved) return saved === "aerial";
  } catch {
    // Fall back to the device hints.
  }
  const signals = browserCourseTwinDeviceSignals();
  return (
    navigator.onLine !== false &&
    !signals.saveData &&
    !["slow-2g", "2g"].includes(signals.effectiveType ?? "")
  );
}

export function CourseTwinHoleMap({
  manifest,
  hole,
  club,
  clubs = noClubs,
  shots = noShots,
  replay = false,
  index = 0,
  progress = 0,
  timeline = null,
  measure = true,
}: MapProps) {
  const features = useMemo(
    () =>
      courseTwinVisualFeatures(mobilePlanFeatures(manifest, hole.holeNumber))
        .filter((f) => f.type !== "course_boundary")
        .sort((a, b) => layers.indexOf(a.type) - layers.indexOf(b.type)),
    [manifest, hole.holeNumber],
  );
  const estimated = useMemo(
    () => !mobilePlanHasMappedSurfaces(manifest, hole.holeNumber),
    [manifest, hole.holeNumber],
  );
  const project = useMemo(
    () =>
      overheadProjection(hole, shots, [
        ...features.filter((f) => f.holeNumber === hole.holeNumber).flatMap((f) => f.rings.flat()),
        ...clubs.flatMap((c) => c.landingCloud),
      ]),
    [features, hole, shots, clubs],
  );
  const [preferPhoto, setPhoto] = useAerialPreference();
  const [imageFailed, setImageFailed] = useState(false);
  // Store the chosen location in yards relative to the tee. Reframing when
  // the club data arrives must not move a user's measurement on the ground.
  const [offset, setOffset] = useState<ScreenPoint | null>(null);
  const pointer = useRef<ScreenPoint | null>(null);
  const tee = project(hole.tee);
  const pin = project(hole.green);
  const unit = project.unitsPerYard;
  const mark: ScreenPoint | null = offset
    ? [tee[0] + offset[0] * unit, tee[1] + offset[1] * unit]
    : null;
  const shot = shots[index];
  const ball = shot
    ? project(timeline?.position(progress) ?? overheadReplayPosition(shot, progress))
    : null;
  const imagery = manifest.terrain?.imagery;
  const bounds = manifest.terrain?.heightmap?.localBounds;
  const canSwitch = Boolean(imagery?.url && holeHasTerrainCoverage(hole, bounds) && !imageFailed);
  const photo = preferPhoto && canSwitch;
  const aimAt = (x: number, y: number) => setOffset([(x - tee[0]) / unit, (y - tee[1]) / unit]);
  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const start = pointer.current;
    pointer.current = null;
    if (
      !start ||
      !event.isPrimary ||
      !measure ||
      Math.hypot(start[0] - event.clientX, start[1] - event.clientY) > 9
    )
      return;
    const ctm = event.currentTarget.getScreenCTM();
    if (!ctm) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
    aimAt(point.x, point.y);
  };
  const caption = replay ? "overhead replay" : estimated ? "estimated outline" : "mapped surfaces";
  return (
    <div className={styles.mapPanel} data-photo={photo || undefined} data-course-twin-hole-map>
      <div className={styles.mapStage}>
        <svg
          viewBox="0 0 320 360"
          role="img"
          className={styles.mapDrawing}
          data-measurable={measure || undefined}
          aria-label={`Hole ${hole.holeNumber} ${caption}${club ? " and " + formatClubType(club.clubType) + " modelled landing spread" : ""}`}
          onPointerDown={(event) => {
            pointer.current =
              event.isPrimary && event.button === 0 ? [event.clientX, event.clientY] : null;
          }}
          onPointerCancel={() => {
            pointer.current = null;
          }}
          onPointerUp={pick}
        >
          <GroundLayer
            manifest={manifest}
            hole={hole}
            project={project}
            features={features}
            photo={photo}
            onImageFailed={setImageFailed}
          />
          {!mark && club && <LandingLayer club={club} project={project} tee={tee} />}
          {replay && (
            <FlightLayer timeline={timeline} shots={shots} index={index} project={project} />
          )}
          {mark && (
            <g>
              <polyline
                points={[tee, mark, pin].map((p) => p.join(",")).join(" ")}
                fill="none"
                stroke="#092f25"
                strokeWidth="4"
              />
              <polyline
                points={[tee, mark, pin].map((p) => p.join(",")).join(" ")}
                fill="none"
                stroke="#f0ff86"
                strokeWidth="2.5"
              />
              <Target point={mark} />
            </g>
          )}
          <circle cx={tee[0]} cy={tee[1]} r="6" fill="#fff" stroke="#10392b" strokeWidth="2.5" />
          <text x={tee[0]} y={tee[1] + 19} textAnchor="middle" className={styles.mapText}>
            TEE
          </text>
          <g transform={`translate(${pin.join(",")})`}>
            <ellipse rx="6" ry="2.6" fill="#f7ffed" stroke="#133e26" />
            <path d="M0 0V-21" stroke="#14402e" strokeWidth="4" strokeLinecap="round" />
            <path d="M0 0V-21" stroke="white" strokeWidth="2" strokeLinecap="round" />
            <path
              d="M0 -21L14 -16L0 -11Z"
              stroke="white"
              strokeWidth="1.2"
              fill="#eb4b30"
              strokeLinejoin="round"
            />
          </g>
          {ball && (
            <circle data-replay-ball cx={ball[0]} cy={ball[1]} r="5.2" className={styles.ball} />
          )}
        </svg>
        <div className={styles.mapCaption}>
          <span>{estimated ? "Estimated outline" : "Mapped hole"}</span>
          {canSwitch && (
            <button
              type="button"
              aria-pressed={photo}
              aria-label="Aerial imagery"
              onClick={() => setPhoto(!photo)}
            >
              <Layers aria-hidden /> {photo ? "Map" : "Aerial"}
            </button>
          )}
        </div>
      </div>
      {photo && <div className={styles.attribution}>{imagery?.attribution}</div>}
      {imageFailed && (
        <div className={styles.attribution} role="status">
          Aerial image unavailable. Showing the map.
        </div>
      )}
      {measure && (
        <div className={styles.measure}>
          <button
            type="button"
            aria-label={mark ? "Clear measurement" : "Measure map distances"}
            title="Tap the map or use the arrow keys"
            onClick={() =>
              mark ? setOffset(null) : aimAt((tee[0] + pin[0]) / 2, (tee[1] + pin[1]) / 2)
            }
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setOffset(null);
                return;
              }
              if (!e.key.startsWith("Arrow")) return;
              e.preventDefault();
              const [x, y] = mark ?? [(tee[0] + pin[0]) / 2, (tee[1] + pin[1]) / 2];
              const step = unit * (e.shiftKey ? 1 : 5);
              aimAt(
                Math.max(
                  8,
                  Math.min(
                    312,
                    x + (e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0),
                  ),
                ),
                Math.max(
                  8,
                  Math.min(
                    352,
                    y + (e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0),
                  ),
                ),
              );
            }}
          >
            <Crosshair aria-hidden />
            <span aria-live="polite">
              {mark ? (
                <>
                  <strong>{overheadDistance(tee, mark, unit)} yd</strong> from tee
                  <span> · </span>
                  <strong>{overheadDistance(mark, pin, unit)} yd</strong> to pin
                </>
              ) : (
                "Tap the map to measure"
              )}
            </span>
            {mark && <X aria-hidden />}
          </button>
        </div>
      )}
    </div>
  );
}

function Target({ point: [x, y] }: { point: ScreenPoint }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <circle r="6.5" fill="#0e3226" stroke="#ebff78" strokeWidth="1.75" />
      <circle r="2" fill="#fff" />
      <path d="M-10 0h5 M10 0h-5 M0 -10v5 M0 10v-5" stroke="#ebff78" strokeWidth="1.5" />
    </g>
  );
}

const LandingLayer = memo(function LandingLayer({
  club,
  project,
  tee,
}: {
  club: CourseTwinStrategyClub;
  project: Project;
  tee: ScreenPoint;
}) {
  const cloud = club.landingCloud.map(project);
  const ellipse = projectedLandingEllipse(cloud);
  if (!ellipse) return null;
  const { cx, cy, rx, ry, angle } = ellipse;
  const left = cx > 204;
  const labelX = left ? cx - 12 : cx + 12;
  return (
    <g>
      <line
        x1={tee[0]}
        y1={tee[1]}
        x2={cx}
        y2={cy}
        stroke="#0e3226"
        strokeWidth="3.5"
        strokeOpacity=".72"
      />
      <line
        x1={tee[0]}
        y1={tee[1]}
        x2={cx}
        y2={cy}
        stroke="#edff77"
        strokeWidth="2"
        strokeDasharray="6 3"
      />
      <ellipse
        data-modelled-dispersion
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        transform={`rotate(${angle} ${cx} ${cy})`}
        fill="#eaff6a"
        fillOpacity=".34"
        stroke="#eaff6a"
        strokeWidth="1.6"
      />
      <path
        d={cloud.map(([x, y]) => `M${x} ${y}h0.1`).join(" ")}
        fill="none"
        stroke="#f5ffb0"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity=".6"
      />
      <Target point={[cx, cy]} />
      <g transform={`translate(${labelX} ${cy})`}>
        <g className={styles.carryBadge}>
          <rect
            x={left ? -56 : 0}
            y={-11}
            width="56"
            height="22"
            rx="11"
            fill="#103027"
            stroke="#eaff6a"
          />
          <text x={left ? -28 : 28} y="4" textAnchor="middle" className={styles.carryLabel}>
            {Math.round(club.carryMedianYd)} yd
          </text>
        </g>
      </g>
    </g>
  );
});

const FlightLayer = memo(function FlightLayer({
  timeline,
  shots,
  index,
  project,
}: {
  timeline: MapFlight | null;
  shots: CourseTwinReplayShot[];
  index: number;
  project: Project;
}) {
  const shot = shots[index];
  if (!shot) return null;
  return (
    <g fill="none" strokeLinejoin="round">
      {shots.slice(0, index).map((s) => (
        <polyline
          key={s.id}
          className={styles.completed}
          points={[
            s.start,
            s.carryEnd,
            ...(s.rollProvenance === "reconstructed" ? [s.totalEnd] : []),
          ]
            .map((p) => project(p).join(","))
            .join(" ")}
        />
      ))}
      <polyline
        className={styles.flight}
        points={(timeline?.flight ?? [shot.start, ...shot.trajectory, shot.carryEnd])
          .map((p) => project(p).join(","))
          .join(" ")}
      />
      {(timeline ? timeline.roll.length > 1 : shot.rollProvenance === "reconstructed") && (
        <polyline
          className={styles.roll}
          points={(timeline?.roll ?? [shot.carryEnd, shot.totalEnd])
            .map((p) => project(p).join(","))
            .join(" ")}
        />
      )}
    </g>
  );
});

const GroundLayer = memo(function GroundLayer({
  manifest,
  hole,
  project,
  features,
  photo,
  onImageFailed,
}: {
  onImageFailed: (failed: boolean) => void;
  manifest: CourseTwinManifest;
  hole: CourseTwinHole;
  project: Project;
  features: CourseTwinFeature[];
  photo: boolean;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const tee = project(hole.tee);
  const pin = project(hole.green);
  const bounds = manifest.terrain?.heightmap?.localBounds;
  const image = manifest.terrain?.imagery;
  const transform = () => {
    if (!bounds) return undefined;
    const tl = project([bounds.minX, 0, bounds.minZ]);
    const tr = project([bounds.maxX, 0, bounds.minZ]);
    const bl = project([bounds.minX, 0, bounds.maxZ]);
    return `matrix(${tr[0] - tl[0]} ${tr[1] - tl[1]} ${bl[0] - tl[0]} ${bl[1] - tl[1]} ${tl[0]} ${tl[1]})`;
  };
  const direct = overheadDistance(tee, pin, project.unitsPerYard);
  const step = direct < 210 ? 50 : direct > 670 ? 200 : 100;
  const marks = Array.from(
    { length: Math.max(0, Math.floor((direct - 22) / step)) },
    (_, i) => (i + 1) * step,
  );
  const route = hole.centerline.map((p) => project(p).join(",")).join(" ");
  const shapes = useMemo(
    () =>
      features.map((feature) => {
        const rings = feature.rings.map((ring) => ring.map(project));
        const exterior = rings[0];
        if (
          !exterior?.length ||
          exterior.every((p) => p[0] < -540) ||
          exterior.every((p) => p[0] > 860) ||
          exterior.every((p) => p[1] < -14) ||
          exterior.every((p) => p[1] > 374)
        )
          return null;
        return {
          id: feature.id,
          type: feature.type,
          estimated: feature.source === "estimated_centerline",
          d: rings
            .map(
              (ring) =>
                "M" + ring.map(([x, y]) => x.toFixed(2) + "," + y.toFixed(2)).join("L") + "Z",
            )
            .join(" "),
        };
      }),
    [features, project],
  );
  return (
    <>
      <defs>
        <radialGradient id={id + "ground"} r="65%">
          <stop stopColor="#477442" />
          <stop offset="1" stopColor="#183f2b" />
        </radialGradient>
        <pattern
          id={id + "cut"}
          patternUnits="userSpaceOnUse"
          width="13"
          height="13"
          patternTransform="rotate(-32)"
        >
          <rect width="13" height="13" fill="#77ac52" />
          <rect width="6.5" height="13" fill="#83b95a" />
        </pattern>
        <pattern id={id + "wood"} patternUnits="userSpaceOnUse" width="17" height="21">
          <rect width="17" height="21" fill="#153e2c" />
          <circle cx="4" cy="6" r="4" fill="#2c6038" />
          <circle cx="13" cy="3" r="3" fill="#214c32" />
          <circle cx="10" cy="14" r="5" fill="#2d5530" />
          <circle cx="8" cy="13" r="3.25" fill="#37663d" />
          <circle cx="3" cy="17" r="2" fill="#244f37" />
        </pattern>
        <linearGradient id={id + "pond"} x2="0" y2="1">
          <stop stopColor="#399495" />
          <stop offset="1" stopColor="#185b70" />
        </linearGradient>
      </defs>
      <rect x="-800" y="-50" width="1920" height="460" fill={`url(#${id}ground)`} />
      {photo && image && bounds && (
        <image
          onError={() => onImageFailed(true)}
          href={image.url}
          transform={transform()}
          width="1"
          height="1"
          opacity=".88"
          preserveAspectRatio="none"
        />
      )}
      <g fillRule="evenodd" strokeLinejoin="round" opacity={photo ? 0.24 : 1}>
        {shapes.map((shape) => {
          if (!shape) return null;
          const { type, d, estimated } = shape;
          const fill =
            type === "water" ? "pond" : type === "trees" ? "wood" : type === "fairway" ? "cut" : "";
          return (
            <path
              key={shape.id}
              d={d}
              className={styles[type]}
              fill={fill ? `url(#${id + fill})` : undefined}
              opacity={estimated ? 0.8 : 1}
            />
          );
        })}
      </g>
      {marks.map((yards) => {
        const radius = yards * project.unitsPerYard;
        const span = Math.min(radius * 0.62, 76);
        const y = tee[1] - Math.sqrt(radius * radius - span * span);
        return (
          <g key={yards}>
            <path
              d={`M${tee[0] - span} ${y}A${radius} ${radius} 0 0 1 ${tee[0] + span} ${y}`}
              stroke="white"
              strokeWidth="1"
              strokeOpacity=".6"
              fill="none"
              strokeDasharray="3 4"
            />
            <text
              x={Math.max(20, tee[0] - span - 11)}
              y={y + 4}
              textAnchor="middle"
              className={styles.mapText}
            >
              {yards}
            </text>
          </g>
        );
      })}
      <polyline
        points={route}
        fill="none"
        stroke="#fff"
        strokeWidth="1.3"
        strokeOpacity=".87"
        strokeDasharray="4 3"
      />
    </>
  );
});
