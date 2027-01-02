"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Cuboid, Flag, MapPinned, RotateCcw } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Component, useState, useSyncExternalStore, type ReactNode } from "react";

import type { CourseTwinManifest, CourseTwinReplayDocument } from "@/lib/course-twin-contract";
import {
  browserCourseTwinDeviceSignals,
  courseTwinRenderQuality,
  type CourseTwinRenderQuality,
} from "@/lib/course-twin-performance";

import styles from "./course-twin-overhead.module.css";
import { CourseTwinHoleMap } from "./course-twin-hole-map";
import { CourseTwinMobileOverhead, HolePlayback } from "./course-twin-mobile-overhead";

const CourseTwinScene = dynamic(
  () => import("./course-twin-scene").then((module) => module.CourseTwinScene),
  {
    ssr: false,
    loading: CourseTwinLoading,
  },
);

function CourseTwinLoading() {
  return (
    <div className={styles.loading} role="status">
      <Flag aria-hidden />
      <p>Preparing Course Twin…</p>
    </div>
  );
}

export function CourseTwinRuntime({
  manifest,
  replay,
  readOnly = false,
  tournamentId,
  tournamentRoundNumber,
  initialMode,
  initialHoleNumber,
}: {
  manifest: CourseTwinManifest;
  replay: CourseTwinReplayDocument | null;
  readOnly?: boolean;
  tournamentId?: string | null;
  tournamentRoundNumber?: number | null;
  initialMode?: "strategy" | "replay" | "play";
  initialHoleNumber?: number;
}) {
  const renderQuality = useSyncExternalStore<CourseTwinRenderQuality | null>(
    subscribeToStaticDeviceSignals,
    readBrowserRenderQuality,
    readServerRenderQuality,
  );
  const compact = useSyncExternalStore(subscribeCompactViewport, readCompactViewport, () => false);

  if (renderQuality === null) return <CourseTwinLoading />;
  const MapView = compact ? CourseTwinMobileOverhead : CourseTwinLowPowerFallback;
  const mapProps = {
    manifest,
    replay,
    readOnly,
    initialMode: initialMode === "play" ? undefined : initialMode,
    initialHoleNumber,
  };
  if (renderQuality === "fallback") {
    const open3d = (play = false) => {
      const url = new URL(window.location.href);
      url.searchParams.set("quality", "balanced");
      if (play) {
        url.searchParams.set("mode", "play");
        url.searchParams.delete("shot");
      }
      window.location.assign(url);
    };
    const canPlay =
      webGlAvailable !== false && !readOnly && manifest.supportedModes.includes("play");
    return (
      <MapView
        {...mapProps}
        rendererUnavailable={webGlAvailable === false}
        onEnable3d={webGlAvailable === false ? undefined : () => open3d()}
        onPlay3d={canPlay ? () => open3d(true) : undefined}
      />
    );
  }

  return (
    <CourseTwinRendererBoundary
      key={`${manifest.course.id}:${renderQuality}`}
      fallback={
        <MapView {...mapProps} rendererUnavailable onEnable3d={() => window.location.reload()} />
      }
    >
      <CourseTwinScene
        manifest={manifest}
        replay={replay}
        readOnly={readOnly}
        tournamentId={tournamentId}
        tournamentRoundNumber={tournamentRoundNumber}
        initialMode={initialMode}
        initialHoleNumber={initialHoleNumber}
        renderQuality={renderQuality}
      />
    </CourseTwinRendererBoundary>
  );
}

class CourseTwinRendererBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function subscribeCompactViewport(listener: () => void) {
  const media = window.matchMedia("(max-width: 1023px)");
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
function readCompactViewport() {
  return window.matchMedia("(max-width: 1023px)").matches;
}

function subscribeToStaticDeviceSignals() {
  return () => {};
}

function readBrowserRenderQuality(): CourseTwinRenderQuality {
  const quality = courseTwinRenderQuality(browserCourseTwinDeviceSignals());
  return quality !== "fallback" && !canCreateWebGlContext() ? "fallback" : quality;
}

let webGlAvailable: boolean | null = null;
function canCreateWebGlContext() {
  if (webGlAvailable !== null) return webGlAvailable;
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2");
    webGlAvailable = context !== null;
    // Release the probe immediately; the actual renderer owns its own context.
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webGlAvailable = false;
  }
  return webGlAvailable;
}

function readServerRenderQuality() {
  // Wait for device capabilities before loading either view.
  return null;
}

function CourseTwinLowPowerFallback({
  manifest,
  replay,
  readOnly,
  initialMode,
  initialHoleNumber,
  onEnable3d,
  onPlay3d,
  rendererUnavailable = false,
}: {
  manifest: CourseTwinManifest;
  replay: CourseTwinReplayDocument | null;
  readOnly: boolean;
  initialMode?: "strategy" | "replay";
  initialHoleNumber?: number;
  onEnable3d?: () => void;
  onPlay3d?: () => void;
  rendererUnavailable?: boolean;
}) {
  const query = useSearchParams();
  const requestedHole = Number(query.get("hole") ?? initialHoleNumber);
  const selectedHole =
    manifest.holes.find((hole) => hole.holeNumber === requestedHole) ?? manifest.holes[0];
  const [search, setSearch] = useState("");
  const visibleHoles = manifest.holes.filter((hole) =>
    `${hole.holeNumber} ${hole.par} ${hole.yards}`.includes(search.trim()),
  );
  const selectedShots =
    replay?.shots.filter((shot) => shot.holeNumber === selectedHole?.holeNumber) ?? [];
  const strategyQuery = new URLSearchParams({
    courseId: manifest.course.id,
    ...(selectedHole ? { hole: String(selectedHole.holeNumber) } : {}),
    ...(query.get("teeSetId") ? { teeSetId: query.get("teeSetId")! } : {}),
  });
  const replayMode = (query.get("mode") ?? initialMode) === "replay" && Boolean(replay);
  function changeView(hole: number, watch = replayMode) {
    const url = new URL(window.location.href);
    url.searchParams.set("hole", String(hole));
    url.searchParams.set("mode", watch ? "replay" : "strategy");
    if (hole !== selectedHole?.holeNumber || !watch) url.searchParams.delete("shot");
    window.history.replaceState(null, "", url);
  }
  return (
    <section
      data-course-twin-low-power-fallback
      aria-labelledby="course-twin-fallback-title"
      className={styles.desktop}
      data-mobile-preserve-dark
    >
      <header className={styles.desktopHeader}>
        {!readOnly && (
          <Link href="/course-twins" prefetch={false}>
            <ArrowLeft aria-hidden />
            Course Twin
          </Link>
        )}
        <div>
          <h1 id="course-twin-fallback-title">{manifest.course.name}</h1>
          <p>2D Course Twin · Low-power mode</p>
        </div>
        {onEnable3d && (
          <button type="button" className={styles.save} onClick={onEnable3d}>
            <Cuboid aria-hidden />
            {rendererUnavailable ? "Retry 3D" : "Try balanced 3D"}
          </button>
        )}
      </header>
      {rendererUnavailable ? <p role="status">3D is unavailable on this device.</p> : null}
      <div className={styles.desktopColumns}>
        <div>
          {selectedHole ? (
            <>
              <div className={styles.desktopTitle}>
                <h2>Hole {selectedHole.holeNumber}</h2>
                <p>
                  Par {selectedHole.par} · {selectedHole.yards} yd
                </p>
                {replay && (
                  <div
                    className={styles.modes}
                    role="group"
                    aria-label="Course Twin mode"
                    data-read-only
                  >
                    <button
                      aria-pressed={!replayMode}
                      onClick={() => changeView(selectedHole.holeNumber, false)}
                    >
                      <MapPinned aria-hidden />
                      Map
                    </button>
                    <button
                      aria-pressed={replayMode}
                      onClick={() => changeView(selectedHole.holeNumber, true)}
                    >
                      <RotateCcw aria-hidden />
                      Replay
                    </button>
                  </div>
                )}
              </div>
              {replayMode ? (
                <HolePlayback
                  key={selectedHole.holeNumber}
                  manifest={manifest}
                  holeIndex={manifest.holes.indexOf(selectedHole)}
                  shots={selectedShots}
                  replay={replay}
                  replayMode
                  initialShotId={query.get("shot")}
                />
              ) : (
                <CourseTwinHoleMap
                  key={selectedHole.holeNumber}
                  manifest={manifest}
                  hole={selectedHole}
                />
              )}
            </>
          ) : (
            <p role="status">No mapped holes are available.</p>
          )}
        </div>
        <aside className={styles.holeList}>
          <CourseOverview manifest={manifest} current={selectedHole?.holeNumber} />
          <label>
            Find hole, par or yardage
            <input
              type="search"
              placeholder="Hole, par or yards"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <span className="sr-only" role="status">
            {visibleHoles.length} of {manifest.holes.length} holes · selected hole{" "}
            {selectedHole?.holeNumber ?? "unavailable"}
          </span>
          {visibleHoles.length ? (
            <ol aria-label="Course holes">
              {visibleHoles.map((hole) => (
                <li key={hole.holeNumber}>
                  <button
                    type="button"
                    aria-label={`Hole ${hole.holeNumber}`}
                    aria-pressed={hole === selectedHole}
                    onClick={() => changeView(hole.holeNumber)}
                  >
                    <strong>{hole.holeNumber}</strong>
                    <span>
                      Par {hole.par} · {hole.yards} yd
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <button type="button" onClick={() => setSearch("")}>
              Clear hole search
            </button>
          )}
          <details className={styles.detail}>
            <summary className="min-h-11 cursor-pointer content-center font-semibold">
              Selected-hole replay and mapping evidence
            </summary>
            <p>{replay?.disclosure ?? "No measured replay session selected."}</p>
            {selectedShots.length ? (
              selectedShots.map((shot) => (
                <div key={shot.id} className="border-t border-white/15 py-3">
                  <p>
                    {shot.clubType} · shot {shot.holeShotNumber ?? "unrecorded"}
                  </p>
                  <p>
                    Carry ·{" "}
                    {shot.metrics.carryYd.value == null
                      ? "unavailable"
                      : shot.metrics.carryYd.value + " yd"}{" "}
                    · {shot.metrics.carryYd.provenance}
                  </p>
                  <p>
                    Total ·{" "}
                    {shot.metrics.totalYd.value == null
                      ? "unavailable"
                      : shot.metrics.totalYd.value + " yd"}{" "}
                    · {shot.metrics.totalYd.provenance}
                  </p>
                  <p>
                    Placement {shot.placementProvenance} · trajectory {shot.trajectoryProvenance}.
                  </p>
                </div>
              ))
            ) : (
              <p>No measured shots on the selected hole.</p>
            )}
            {manifest.quality.warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
            <p>Reconstruction uses the course reference tee regardless of your scoring tee.</p>
            {manifest.attribution.map((source) => (
              <p key={source.url}>
                <a className="underline" href={source.url} target="_blank" rel="noreferrer">
                  {source.label}
                </a>{" "}
                · {source.licence}
              </p>
            ))}
          </details>
          {!readOnly && (
            <div className={styles.links}>
              {onPlay3d && (
                <button type="button" onClick={onPlay3d}>
                  <Flag aria-hidden />
                  Play 3D
                </button>
              )}
              <Link href={`/courses/strategy?${strategyQuery}`} prefetch={false}>
                Open Strategy map
              </Link>
              <Link
                href={`/play/${manifest.course.id}?mode=plan&hole=${selectedHole?.holeNumber ?? 1}`}
                prefetch={false}
              >
                Round plan
              </Link>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

function CourseOverview({ manifest, current }: { manifest: CourseTwinManifest; current?: number }) {
  const points = manifest.holes.flatMap((hole) => [hole.tee, ...hole.centerline, hole.green]);
  if (!points.length) return null;
  const xs = points.map((p) => p[0]),
    zs = points.map((p) => p[2]);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...zs),
    bottom = Math.max(...zs);
  const scale = Math.min(282 / Math.max(1, right - left), 106 / Math.max(1, bottom - top));
  const project = ([x, , z]: [number, number, number]) => [
    160 + (x - (left + right) / 2) * scale,
    65 + (z - (top + bottom) / 2) * scale,
  ];
  return (
    <svg
      viewBox="0 0 320 130"
      className={styles.overview}
      role="img"
      aria-label={`Overhead course plan showing ${manifest.holes.length} mapped holes`}
    >
      {[...manifest.holes]
        .sort((a, b) => Number(a.holeNumber === current) - Number(b.holeNumber === current))
        .map((hole) => {
          const active = hole.holeNumber === current;
          const [cx, cy] = project(hole.green);
          return (
            <g key={hole.holeNumber} color={active ? "#e7ff79" : "#96c8a7"}>
              <polyline
                points={hole.centerline.map((p) => project(p).join(",")).join(" ")}
                fill="none"
                stroke="currentColor"
                strokeWidth={active ? 3 : 1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx={cx} cy={cy} r={active ? 4 : 2.5} fill="currentColor" />
            </g>
          );
        })}
    </svg>
  );
}
