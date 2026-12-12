"use client";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { PerspectiveCamera, Vector3 } from "three";
import { Aperture, CirclePause, CirclePlay, Eye, RotateCcw, Sun, Sunset, X } from "lucide-react";
import { buildHoleFlight } from "@/lib/course-twin-flight";
import type { CourseTwinHole } from "@/lib/course-twin-contract";
import type { CourseTwinTerrainSampler } from "@/lib/course-twin-terrain";
import styles from "./course-twin-tour.module.css";

// Keep frame updates local to the transport rather than re-rendering the entire course.
export class FlightClock {
  progress = 0;
  private notify?: (value: number) => void;
  constructor(public playing: boolean) {}
  listen(callback: (value: number) => void) {
    this.notify = callback;
    return () => {
      this.notify = undefined;
    };
  }
  play(next: boolean) {
    if (next && this.progress === 1) this.seek(0);
    this.playing = next;
  }
  seek(next: number) {
    this.progress = Math.min(1, Math.max(0, next));
    if (this.progress === 1) this.playing = false;
    this.notify?.(this.progress);
  }
}

export function FlightCamera({
  hole,
  terrain,
  clock,
}: {
  hole: CourseTwinHole;
  terrain: CourseTwinTerrainSampler;
  clock: FlightClock;
}) {
  const flight = useMemo(() => buildHoleFlight(hole, terrain), [hole, terrain]);
  const [eye, look] = useMemo(() => [new Vector3(), new Vector3()], []);
  useFrame(({ camera, controls }, dt) => {
    if (clock.playing && !document.hidden) {
      clock.seek(clock.progress + Math.min(0.1, dt) / flight.seconds);
    }
    flight.sample(clock.progress, eye, look);
    if (camera instanceof PerspectiveCamera && camera.fov !== 51) {
      camera.fov = 51;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(eye);
    camera.lookAt(look);
    if (controls && "target" in controls && controls.target instanceof Vector3)
      controls.target.copy(look);
  });
  return null;
}

export function CourseViewTools({
  canFly,
  showScenery,
  scenery,
  onScenery,
  golden,
  onLight,
  launch,
  trigger,
}: {
  canFly: boolean;
  showScenery: boolean;
  scenery: boolean;
  onScenery: () => void;
  golden: boolean;
  onLight: () => void;
  launch: () => void;
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <nav aria-label="Course appearance" className={styles.tools}>
      {canFly && (
        <button ref={trigger} type="button" onClick={launch} className={styles.fly}>
          <Aperture aria-hidden size={17} />
          Flyover
        </button>
      )}
      <button
        type="button"
        onClick={onLight}
        aria-label="Golden hour"
        title={golden ? "Restore daylight" : "Golden hour"}
        aria-pressed={golden}
      >
        {golden ? <Sunset size={18} /> : <Sun size={18} />}
        <span>Golden hour</span>
      </button>
      {showScenery && (
        <button
          type="button"
          onClick={onScenery}
          aria-pressed={scenery}
          aria-label={scenery ? "Show analysis" : "Scenery view"}
          title={scenery ? "Show analysis" : "Scenery view"}
        >
          <Eye size={18} />
          <span>{scenery ? "Show analysis" : "Scenery view"}</span>
        </button>
      )}
    </nav>
  );
}

export function FlightControls({
  hole,
  clock,
  exit,
  golden,
  onLight,
}: {
  hole: CourseTwinHole;
  clock: FlightClock;
  exit: () => void;
  golden: boolean;
  onLight: () => void;
}) {
  const [progress, setProgress] = useState(clock.progress);
  const [playing, setPlaying] = useState(clock.playing);
  const control = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    control.current?.focus({ preventScroll: true });
    return clock.listen((value) => {
      setProgress(value);
      if (value === 1) setPlaying(false);
    });
  }, [clock]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") exit();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [exit]);
  function play(next: boolean) {
    clock.play(next);
    setPlaying(next);
  }
  const label = playing ? "Pause flyover" : progress === 1 ? "Replay flyover" : "Play flyover";
  const Icon = playing ? CirclePause : progress === 1 ? RotateCcw : CirclePlay;
  return (
    <section className={styles.transport} aria-label="Hole flyover">
      <div className={styles.title}>
        Hole {hole.holeNumber}
        <small>
          Par {hole.par} · {hole.yards} yd
        </small>
      </div>
      <button
        ref={control}
        type="button"
        className={styles.fly}
        onClick={() => play(!playing)}
        aria-label={label}
        title={label}
      >
        <Icon size={22} />
      </button>
      <input
        aria-label="Flyover position"
        type="range"
        min="0"
        max="1000"
        value={Math.round(progress * 1000)}
        aria-valuetext={Math.round(progress * 100) + "%"}
        onChange={(e) => {
          play(false);
          clock.seek(Number(e.target.value) / 1000);
        }}
      />
      <button
        type="button"
        aria-label="Golden hour"
        aria-pressed={golden}
        title={golden ? "Restore daylight" : "Golden hour"}
        onClick={onLight}
      >
        <Sunset size={20} />
      </button>
      <button type="button" aria-label="Exit flyover" title="Exit flyover" onClick={exit}>
        <X size={21} />
      </button>
    </section>
  );
}
