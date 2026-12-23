"use client";
import {
  useProgressiveCourseImagery,
  useTiledCourseColour,
} from "./course-twin-progressive-texture";
import { drawCentrelineCut, drawWoodlandShade } from "./course-twin-ground-detail";
import Link from "next/link";
import { BranchLeaves, FoliageLayer } from "./course-twin-canopy";
import { CourseTwinWater } from "./course-twin-water";
import { CourseTwinWind } from "./course-twin-wind";
import {
  parsePlanTees,
  planTeeStorageKey,
  planHoleFromTee,
  type PlanTees,
} from "@/lib/course-twin-plan-tees";
import {
  defaultCourseTwinAim,
  nudgeCourseTwinAim,
  previewCourseTwinAim,
} from "@/lib/course-twin-strategy";
import { HoleFlag } from "./course-twin-flag";
import { FlightCamera, FlightClock, FlightControls, CourseViewTools } from "./course-twin-tour";
import { surroundingCanopy } from "@/lib/course-twin-surroundings";
import { fairwayMeadow, meadowClearance, clearsTeeView } from "@/lib/course-twin-meadow";
import { visualContour } from "@/lib/course-twin-contours";
import { CourseLight, CourseTwinSunlight, useCourseSun } from "./course-twin-sunlight";
import { CourseSurfaceDetail, useSurfaceRelief } from "./course-twin-surface-detail";
import { BallFlightCamera, CourseTwinBall, FlightRibbon } from "./course-twin-ball";
import { BALL_RADIUS_M, surfacePenalty } from "@/lib/course-twin-contact";
import {
  courseTwinPlaybackMs,
  drapeCourseTwinSimulation,
  landingReplayStart,
} from "@/lib/course-twin-playback";
import { CourseTwinTee } from "./course-twin-tee";
import { CourseMarker, HoleNumberMarker } from "./course-twin-markers";
import { buildCourseSurface } from "./course-twin-surface-mesh";
import { courseTwinCutMaterial } from "./course-twin-cut-detail";
import {
  aerialDetailShader,
  balancedCourseColour,
  courseTurfCut,
  courseAerial,
} from "./course-twin-turf";
import { courseGrassLighting } from "./course-twin-atmosphere";
import { CourseAtmosphere, CourseTwinSky, CourseHorizon } from "./course-twin-sky";
import { CourseTwinDaylight } from "./course-twin-daylight";
import { CourseTwinFinish } from "./course-twin-finish";
import { courseTwinVisualFeatures } from "@/lib/course-twin-visual-features";
import { courseTwinGreenContours } from "@/lib/course-twin-green-contours";
import type { CourseTwinTerrainAsset } from "@/lib/course-twin-contract";
import { CUT_CLEARANCE_M, createCourseTwinRenderSampler } from "@/lib/course-twin-render-sampler";
import { CourseTwinRoads } from "./course-twin-roads";
import { CourseTwinBuildings, useCourseTwinContext } from "./course-twin-buildings";
import { BlenderVegetation } from "./course-twin-blender-vegetation";
import {
  courseTwinHoleVegetation,
  visibleCourseTwinTrees,
} from "@/lib/course-twin-vegetation-placement";
import { CourseTwinVisualProbe } from "./course-twin-visual-probe";
import { CourseTwinViewOptions } from "./course-twin-view-options";
import { formatClubType } from "@/lib/club-format";
import {
  frameCourseTwinGolfer,
  frameCourseTwinPutt,
  frameCourseTwinHole,
  type CourseTwinFrame,
  type CourseTwinCameraView as CameraView,
} from "@/lib/course-twin-camera";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, OrbitControls, PerformanceMonitor, useTexture } from "@react-three/drei";
import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import * as THREE from "three";
import type { LineSegments2 } from "three-stdlib";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CarFront,
  CirclePause,
  CirclePlay,
  Flag,
  Expand,
  Shrink,
  Focus,
  Map as MapIcon,
  Mountain,
  Video,
  Crosshair,
  Route,
  SkipBack,
  SkipForward,
  Play as PlayIcon,
  Pause,
  LocateFixed,
  Footprints,
  Copy,
  LogOut,
  Users,
  Radio,
  Radar,
  RotateCcw,
  Settings,
  Wifi,
  WifiOff,
  ZoomIn,
  ZoomOut,
  SlidersHorizontal,
  X,
} from "lucide-react";

import mobileStyles from "@/app/play/[courseId]/course-twin-mobile.module.css";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CourseTwinComms } from "@/app/play/[courseId]/course-twin-comms";
import type {
  CourseTwinEvidenceValue,
  CourseTwinFeature,
  CourseTwinHole,
  CourseTwinManifest,
  CourseTwinPoint,
  CourseTwinPuttingSurface,
  CourseTwinReplayDocument,
  CourseTwinReplayShot,
} from "@/lib/course-twin-contract";
import {
  bridgeShotToReplayShot,
  CourseTwinBridgeClient,
  type CourseTwinBridgeEvent,
  type CourseTwinBridgeStatus,
} from "@/lib/course-twin-bridge-client";
import {
  sampleCourseTwinSimulation,
  simulateCourseTwinReplayShot,
  type CourseTwinReplaySimulation,
  type CourseTwinSimulationFrame,
} from "@/lib/course-twin-physics";
import {
  appendCourseTwinRoundEventClient,
  CourseTwinRoundRequestError,
  courseTwinRoundHoleResumeState,
  courseTwinPuttLie,
  courseTwinRoundPhysicalHoleNumber,
  createCourseTwinRoundClient,
  loadActiveCourseTwinRoundClient,
  loadCourseTwinRoundClient,
  type CourseTwinRoundClientDocument,
} from "@/lib/course-twin-round-client";
import {
  buildCourseTwinAutomaticGreenCompletion,
  buildCourseTwinManualGreenCompletion,
  courseTwinAutomaticPuttCount,
  courseTwinDistanceToPinYd,
  courseTwinHoleScoreLabel,
  courseTwinRoundScore,
  type CourseTwinHoleCompletedPayload,
  type CourseTwinRoundEventInput,
  type CourseTwinRoundRules,
  type CourseTwinShotEventPayload,
} from "@/lib/course-twin-round";
import {
  buildCourseTwinPuttEventPayload,
  buildCourseTwinPuttReplay,
  readCourseTwinGreen,
  simulateCourseTwinPutt,
  type CourseTwinPuttResult,
} from "@/lib/course-twin-putting";
import {
  createCourseTwinSurfaceClassifier,
  createCourseTwinPlayingSurface,
  type CourseTwinSurface,
} from "@/lib/course-twin-surface";
import {
  createCourseTwinTerrainSampler,
  decodeCourseTwinHeightmap,
  type CourseTwinTerrainSampler,
} from "@/lib/course-twin-terrain";
import { balancedImageryUrl, courseTwinHighDetailRuntimeUrl } from "@/lib/course-twin-imagery";
import type {
  CourseTwinStrategyClub,
  CourseTwinStrategyDocument,
} from "@/lib/course-twin-strategy";
import {
  buildCourseTwinVirtualShot,
  courseTwinShotSelection,
  drawCourseTwinShot,
  recentCourseTwinPlayShots,
  type CourseTwinRecordedShot,
  courseTwinAimDirection,
  courseTwinAimDirectionDegToPoint,
  courseTwinAimLimitDeg,
  courseTwinVirtualClubOptions,
  courseTwinVirtualShotKindOptions,
  type CourseTwinVirtualShot,
  type CourseTwinVirtualShotKind,
} from "@/lib/course-twin-virtual-round";
import { cn } from "@/lib/utils";
import { courseTwin2dUrl, type CourseTwinRenderQuality } from "@/lib/course-twin-performance";
import { bindMobileCourseTwinLifecycle } from "@/lib/mobile-course-twin-lifecycle";
import { mobilePlanHasMappedSurfaces } from "@/lib/course-twin-mobile-plan";
import { courseTwinDisplayBounds, courseTwinPhotoTransform } from "@/lib/course-twin-coverage";
import { courseTwinTerrainRenderGrid } from "@/lib/course-twin-terrain-lod";

type RuntimeMode = "flyover" | "replay" | "strategy" | "play" | "live" | "explore";
type ExploreTransport = "walk" | "cart";
type HudPanel = "course" | "analysis" | null;
type CameraControlAction = "orbit-left" | "orbit-right" | "zoom-in" | "zoom-out" | "reset";
type CameraCommand = { id: number; action: CameraControlAction } | null;
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
function subscribeToMotion(onChange: () => void) {
  const motion = window.matchMedia(reducedMotionQuery);
  motion.addEventListener("change", onChange);
  return () => motion.removeEventListener("change", onChange);
}

type PlaybackRef = { current: number };
type PlaybackProgressContextValue = {
  playbackRef: PlaybackRef;
  elementsRef: { current: Set<HTMLDivElement | HTMLInputElement> };
  listeners: { current: Set<(position: number) => void> };
};
const PlaybackProgressContext = createContext<PlaybackProgressContextValue | null>(null);
const GOLFER_SHOT_CAMERA = {
  fov: 56,
  behindDistance: 4.5,
  lateralDistance: 0.85,
  eyeHeight: 1.72,
} as const;
const GOLFER_TEE_CAMERA = {
  fov: 51,
  behindDistance: 6.8,
  lateralDistance: 0,
  eyeHeight: 1.72,
} as const;
type StrategyLoadState = {
  holeNumber: number | null;
  status: "idle" | "loading" | "ready" | "error";
  issue?: "bag" | "plan";
  document: CourseTwinStrategyDocument | null;
  error: string | null;
};
type BridgeLoadState = {
  status: "idle" | "detecting" | "available" | "pairing" | "connected" | "error";
  health: CourseTwinBridgeStatus | null;
  launchMonitorConnected: boolean;
  error: string | null;
};
type CourseTwinRoomClient = {
  id: string;
  inviteCode: string;
  currentUserId: string;
  visibility: "private" | "public";
  isHost: boolean;
  currentRole: "host" | "player" | "spectator";
  competition: boolean;
  spectatorLimit: number;
  sharedRoundVersion: number;
  sharedEventCount: number;
  finalEventHash: string | null;
  latestSharedEvent: {
    sequence: number;
    eventType: string;
    eventHash: string;
    createdAt: string;
  } | null;
  members: Array<{
    userId: string;
    displayName: string;
    role: "host" | "player" | "spectator";
    transport: ExploreTransport;
    holeNumber: number;
  }>;
};
type PublicCourseTwinRoom = {
  id: string;
  inviteCode: string;
  hostName: string;
  mode: string;
  competition: boolean;
  memberCount: number;
  maxPlayers: number;
  holeNumber: number;
  canJoin: boolean;
};
type RoomLoadState = {
  status: "idle" | "loading" | "ready" | "error";
  room: CourseTwinRoomClient | null;
  error: string | null;
};
type RoundSyncState = {
  status: "idle" | "saving" | "ready" | "error";
  error: string | null;
};

type PendingHoleSave = {
  roundId: string;
  holeEventId: string;
  roundEventId: string;
  payload: CourseTwinHoleCompletedPayload;
};

const defaultRoundRules: CourseTwinRoundRules = {
  windSpeedMph: 0,
  windDirectionDeg: 0,
  greenRule: "automatic_putts",
  mulligansAllowed: true,
  competition: false,
};

const proceduralTextureCache = new Map<string, THREE.CanvasTexture>();
const treeBillboards = [
  { url: "/course-twins/common/blender-v1/tree_small_02-impostor.png", aspect: 1 },
] as const;
const bushBillboards = [
  {
    url: "/course-twins/common/blender-v1/shrub_04-impostor.png",
    aspect: 1,
  },
] as const;

type PbrSurfaceType = "tee" | "rough" | "fairway" | "green" | "bunker";

const pbrSurfaceAssets: Record<
  PbrSurfaceType,
  { asset: string; metresPerTile: number; normalScale: number }
> = {
  green: { asset: "Grass008", metresPerTile: 1.1, normalScale: 0.32 },
  tee: { asset: "Grass005", metresPerTile: 1.35, normalScale: 0.42 },
  fairway: { asset: "Grass005", metresPerTile: 2.2, normalScale: 0.48 },
  rough: { asset: "Grass001", metresPerTile: 3.6, normalScale: 0.78 },
  bunker: { asset: "Ground080", metresPerTile: 1.25, normalScale: 1.15 },
};

const highDetailSurfaceMaps = {
  rough: {
    colour: "/course-twins/common/materials/high-detail/Grass001-Color.webp?v=1",
    metresPerTile: pbrSurfaceAssets.rough.metresPerTile,
    visualMetresPerTile: pbrSurfaceAssets.rough.metresPerTile,
  },
  fairway: {
    colour: "/course-twins/common/materials/high-detail/Grass005-Color.webp?v=1",
    metresPerTile: pbrSurfaceAssets.fairway.metresPerTile,
    visualMetresPerTile: pbrSurfaceAssets.fairway.metresPerTile,
  },
  green: {
    colour: "/course-twins/common/materials/high-detail/Grass008-Color.webp?v=1",
    metresPerTile: pbrSurfaceAssets.green.metresPerTile,
    visualMetresPerTile: pbrSurfaceAssets.green.metresPerTile,
  },
  bunker: {
    colour: "/course-twins/common/materials/high-detail/Ground080-Color.webp?v=1",
    metresPerTile: pbrSurfaceAssets.bunker.metresPerTile,
    visualMetresPerTile: pbrSurfaceAssets.bunker.metresPerTile,
  },
} as const;

const highDetailSurfaceNormalAtlas =
  "/course-twins/common/materials/high-detail/course-surface-normal-atlas.webp?v=1";
const highDetailSurfaceRoughnessAtlas =
  "/course-twins/common/materials/high-detail/course-surface-roughness-atlas.webp?v=1";

function roundShotPayloadToReplayShot(
  shot: CourseTwinShotEventPayload & { clientEventId: string },
): CourseTwinReplayShot {
  return {
    id: `round-${shot.clientEventId}`,
    holeNumber: shot.holeNumber,
    holeShotNumber: shot.shotNumber,
    clubType: shot.clubType,
    start: shot.start,
    carryEnd: shot.carryEnd,
    totalEnd: shot.totalEnd,
    trajectory: [],
    metrics: {
      carryYd: roundShotEvidence(shot.metrics.carryYd, shot.source),
      totalYd: roundShotEvidence(shot.metrics.totalYd, shot.source),
      sideCarryYd: roundShotEvidence(shot.metrics.recordedFlight?.sideCarryYd ?? null, "measured"),
      apexFt: roundShotEvidence(shot.metrics.recordedFlight?.apexFt ?? null, "measured"),
      ballSpeedMph: roundShotEvidence(shot.metrics.ballSpeedMph, shot.source),
      launchAngleDeg: roundShotEvidence(shot.metrics.launchAngleDeg, shot.source),
      launchDirectionDeg: roundShotEvidence(
        shot.metrics.launchDirectionDeg,
        shot.metrics.recordedFlight ? "measured" : shot.source,
      ),
      spinRate: roundShotEvidence(shot.metrics.spinRate, shot.source),
      spinAxis: roundShotEvidence(shot.metrics.spinAxis, shot.source),
    },
    placementProvenance: "derived",
    trajectoryProvenance: "reconstructed",
    rollProvenance: shot.metrics.totalYd !== shot.metrics.carryYd ? "reconstructed" : "unavailable",
  };
}

function roundShotEvidence(
  value: number | null,
  source: CourseTwinShotEventPayload["source"],
): CourseTwinEvidenceValue {
  return {
    value,
    provenance: value === null ? "unavailable" : source === "measured" ? "measured" : "derived",
  };
}

function CourseTwinMobileRenderLifecycle({
  enabled,
  onSuspend,
  onContextChange,
  setSuspended,
}: {
  enabled: boolean;
  setSuspended: (suspended: boolean) => void;
  onSuspend: () => void;
  onContextChange: (lost: boolean) => void;
}) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    if (!enabled) return;
    const { gl } = get();
    return bindMobileCourseTwinLifecycle({
      canvas: gl.domElement,
      document,
      initialContextLost: gl.getContext().isContextLost(),
      setSuspended,
      onSuspend,
      onContextChange,
    });
  }, [enabled, get, onSuspend, onContextChange, setSuspended]);
  return null;
}

function CourseTwinAdaptiveQuality({
  renderQuality,
}: {
  renderQuality: Exclude<CourseTwinRenderQuality, "fallback">;
}) {
  const setDpr = useThree((state) => state.setDpr);
  const minDpr = Math.min(1, window.devicePixelRatio || 1);
  const maxDpr = Math.min(window.devicePixelRatio || 1, renderQuality === "high" ? 2 : 1.65);

  return (
    <PerformanceMonitor
      factor={renderQuality === "high" ? 0.72 : 0.5}
      flipflops={3}
      onChange={({ factor }) =>
        setDpr(THREE.MathUtils.lerp(minDpr, maxDpr, THREE.MathUtils.clamp(factor, 0, 1)))
      }
      onFallback={() => setDpr(minDpr)}
    />
  );
}

export function CourseTwinScene({
  manifest,
  replay,
  readOnly = false,
  tournamentId,
  tournamentRoundNumber,
  initialMode,
  initialHoleNumber,
  renderQuality,
}: {
  manifest: CourseTwinManifest;
  replay: CourseTwinReplayDocument | null;
  readOnly?: boolean;
  tournamentId?: string | null;
  tournamentRoundNumber?: number | null;
  initialMode?: RuntimeMode;
  initialHoleNumber?: number;
  renderQuality: Exclude<CourseTwinRenderQuality, "fallback">;
}) {
  const initialCompactViewport =
    typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches;
  const [strategyEvidenceBasis] = useState(initialCompactViewport ? "latest-reliable" : "stock");
  const [holeNumber, setHoleNumber] = useState(
    manifest.holes.some((hole) => hole.holeNumber === initialHoleNumber)
      ? initialHoleNumber!
      : (manifest.holes[0]?.holeNumber ?? 1),
  );
  const [mode, setMode] = useState<RuntimeMode>(
    readOnly
      ? replay?.shots.length
        ? "replay"
        : "flyover"
      : (initialMode ??
          (initialCompactViewport ? "strategy" : replay?.shots.length ? "replay" : "strategy")),
  );
  const [scenery, setPresentation] = useState(false);
  const [tour, setTour] = useState<FlightClock | null>(null);
  const [golden, setGolden] = useState(true);
  const flyButton = useRef<HTMLButtonElement>(null);
  const endFlight = useCallback(() => {
    setTour(null);
    requestAnimationFrame(() => flyButton.current?.focus({ preventScroll: true }));
  }, []);
  const presentation = scenery || tour !== null;
  useEffect(() => {
    if (!scenery || tour) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setPresentation(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [scenery, tour]);
  const [cameraView, setCameraView] = useState<CameraView>(
    mode === "replay" ? "aerial" : mode === "play" ? "golfer" : "broadcast",
  );
  const [shotIndex, setShotIndex] = useState(() => {
    const requested =
      typeof window === "undefined" ? null : new URL(window.location.href).searchParams.get("shot");
    return Math.max(
      0,
      (replay?.shots.filter((shot) => shot.holeNumber === holeNumber) ?? []).findIndex(
        (shot) => shot.id === requested,
      ),
    );
  });
  const [playing, setPlaying] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeToMotion,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => true,
  );
  const [following, setFollowing] = useState<boolean | null>(null);
  const [slowLanding, setSlowLanding] = useState(false);
  const [playback, setPlayback] = useState(0);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>(null);
  const [panelChoice, setHudPanel] = useState<HudPanel | "auto">("auto");
  const [isCompactViewport, setIsCompactViewport] = useState(initialCompactViewport);
  const [frame, setFrame] = useState<CourseTwinFrame | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [terrainAttempt, setTerrainAttempt] = useState(0);
  const [worldReady, setWorldReady] = useState(false);
  const [mobileContextLost, setMobileContextLost] = useState(false);
  const [mobileRenderingSuspended, setMobileRenderingSuspended] = useState(false);
  const [sourceHeights, setTerrainSamples] = useState<Float32Array | null>(null);
  const terrainSamples = useMemo(
    () => (sourceHeights ? courseTwinGreenContours(manifest, sourceHeights) : null),
    [sourceHeights, manifest],
  );
  const [terrainError, setTerrainError] = useState<string | null>(null);
  const [strategyState, setStrategyState] = useState<StrategyLoadState>({
    holeNumber: null,
    status: "idle",
    document: null,
    error: null,
  });
  const [planTees, setPlanTees] = useState<PlanTees>({});
  const teeStorageKey = planTeeStorageKey(manifest);
  const [loadedTeeKey, setLoadedTeeKey] = useState<string | null>(null);
  const [teeSaveStatus, setTeeSaveStatus] = useState("Saved on this device");
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        setPlanTees(parsePlanTees(localStorage.getItem(teeStorageKey), manifest));
        setTeeSaveStatus("Saved on this device");
      } catch {
        setPlanTees({});
        setTeeSaveStatus("Device storage unavailable · session only");
      }
      setLoadedTeeKey(teeStorageKey);
    });
    return () => cancelAnimationFrame(frame);
  }, [teeStorageKey, manifest]);
  useEffect(() => {
    if (loadedTeeKey !== teeStorageKey) return;
    try {
      localStorage.setItem(teeStorageKey, JSON.stringify(planTees));
    } catch {
      queueMicrotask(() => setTeeSaveStatus("Device storage unavailable · session only"));
    }
  }, [planTees, teeStorageKey, loadedTeeKey]);
  const [placingPlanTee, setPlacingPlanTee] = useState(false);
  const [planAim, setPlanAim] = useState<{ hole: number; point: CourseTwinPoint } | null>(null);
  const [strategyClubId, setStrategyClubId] = useState<string | null>(null);
  const [virtualStart, setVirtualStart] = useState<CourseTwinPoint>(
    manifest.holes[0]?.tee ?? [0, 0, 0],
  );
  const [virtualShotNumber, setVirtualShotNumber] = useState(1);
  const [virtualStrokes, setVirtualStrokes] = useState(0);
  const [virtualPenaltyStrokes, setVirtualPenaltyStrokes] = useState(0);
  const [virtualAimDirectionDeg, setVirtualAimDirectionDeg] = useState(0);
  const [virtualShotKindChoice, setVirtualShotKindChoice] =
    useState<CourseTwinVirtualShotKind | null>(null);
  const [virtualShot, setVirtualShot] = useState<CourseTwinVirtualShot | null>(null);
  const [virtualComplete, setVirtualComplete] = useState(false);
  const [virtualRoundEventId, setVirtualRoundEventId] = useState<string | null>(null);
  const [virtualPuttAimDeg, setVirtualPuttAimDeg] = useState(0);
  const [virtualPuttPacePercent, setVirtualPuttPacePercent] = useState(100);
  const [virtualPuttNumber, setVirtualPuttNumber] = useState(1);
  const [virtualPuttResult, setVirtualPuttResult] = useState<CourseTwinPuttResult | null>(null);
  const [virtualPuttEventId, setVirtualPuttEventId] = useState<string | null>(null);
  const [bridgeState, setBridgeState] = useState<BridgeLoadState>({
    status: "idle",
    health: null,
    launchMonitorConnected: false,
    error: null,
  });
  const [pairingCode, setPairingCode] = useState("");
  const [liveStart, setLiveStart] = useState<CourseTwinPoint>(manifest.holes[0]?.tee ?? [0, 0, 0]);
  const [liveShotNumber, setLiveShotNumber] = useState(1);
  const [liveStrokes, setLiveStrokes] = useState(0);
  const [livePenaltyStrokes, setLivePenaltyStrokes] = useState(0);
  const [liveShot, setLiveShot] = useState<CourseTwinReplayShot | null>(null);
  const [liveComplete, setLiveComplete] = useState(false);
  const [liveHanded, setLiveHanded] = useState<"RH" | "LH">("RH");
  const [liveRoundEventId, setLiveRoundEventId] = useState<string | null>(null);
  const [roundRules, setRoundRules] = useState<CourseTwinRoundRules>(defaultRoundRules);
  const [roundHoleCount, setRoundHoleCount] = useState<9 | 18>(
    manifest.holes.length === 9 ? 9 : 18,
  );
  const [roundStartingHole, setRoundStartingHole] = useState<1 | 10>(1);
  const [recordings, setRecordings] = useState<CourseTwinRecordedShot[]>([]);
  const previousDraw = useRef(new Map<string, string>());
  const [activeRound, setActiveRound] = useState<CourseTwinRoundClientDocument | null>(null);
  // Resuming a round and advancing to the next tee don't go through the mode dock.
  // Derive the default from the current shot and viewport, while respecting an explicit close.
  const showPlayPanel =
    !isCompactViewport &&
    mode === "play" &&
    !presentation &&
    ((!virtualShot && !virtualPuttResult) || virtualComplete);
  const hudPanel: HudPanel =
    panelChoice === "auto" ? (showPlayPanel ? "analysis" : null) : panelChoice;
  const [roundSync, setRoundSync] = useState<RoundSyncState>({
    status: readOnly ? "idle" : "saving",
    error: null,
  });
  const [roundRetryToken, setRoundRetryToken] = useState(0);
  const [exploreTransport, setExploreTransport] = useState<ExploreTransport>("walk");
  const [explorePosition, setExplorePosition] = useState<CourseTwinPoint>(
    manifest.holes[0]?.tee ?? [0, 0, 0],
  );
  const [roomState, setRoomState] = useState<RoomLoadState>({
    status: "idle",
    room: null,
    error: null,
  });
  const [roomInviteCode, setRoomInviteCode] = useState("");
  const [roomJoinRole, setRoomJoinRole] = useState<"player" | "spectator">("player");
  const [roomCompetition, setRoomCompetition] = useState(false);
  const [roomVisibility, setRoomVisibility] = useState<"private" | "public">("private");
  const [publicRooms, setPublicRooms] = useState<PublicCourseTwinRoom[]>([]);
  const [publicRoomsLoading, setPublicRoomsLoading] = useState(false);
  const [roomCodeCopied, setRoomCodeCopied] = useState(false);
  const playbackRef = useRef(0);
  const roundPlaybackRef = useRef(0);
  const playbackListeners = useRef(new Set<(position: number) => void>());
  const playbackProgressElementsRef = useRef(new Set<HTMLDivElement | HTMLInputElement>());
  const syncPlaybackProgress = useCallback((nextPlayback: number) => {
    const normalizedPlayback = Math.min(1, Math.max(0, nextPlayback));
    playbackRef.current = normalizedPlayback;
    for (const update of playbackListeners.current) update(normalizedPlayback);
    for (const element of playbackProgressElementsRef.current) {
      if (element instanceof HTMLInputElement)
        element.value = String(Math.round(normalizedPlayback * 100));
      else element.style.transform = `scaleX(${normalizedPlayback})`;
    }
  }, []);
  const setPlaybackPosition = useCallback(
    (nextPlayback: number) => {
      syncPlaybackProgress(nextPlayback);
      setPlayback(nextPlayback);
    },
    [syncPlaybackProgress],
  );
  const suspendMobilePlayback = useCallback(() => {
    setPlaybackPosition(playbackRef.current);
    setPlaying(false);
  }, [setPlaybackPosition]);
  const togglePlayback = useCallback(() => {
    if (playing) {
      setPlaybackPosition(playbackRef.current);
      setPlaying(false);
      return;
    }
    if (playbackRef.current >= 1) {
      setSlowLanding(false);
      setPlaybackPosition(0);
    }
    setPlaying(true);
  }, [playing, setPlaybackPosition]);
  const playbackProgressContext = useMemo(
    () => ({ playbackRef, elementsRef: playbackProgressElementsRef, listeners: playbackListeners }),
    [],
  );
  const modeRef = useRef(mode);
  const explorePresenceRef = useRef({
    transport: exploreTransport,
    position: explorePosition,
    holeNumber,
  });
  const cameraCommandIdRef = useRef(0);
  const hudReturnFocusRef = useRef<HTMLElement | null>(null);
  const strategyAbortRef = useRef<AbortController | null>(null);
  const bridgeClientRef = useRef<CourseTwinBridgeClient | null>(null);
  const activeRoundRef = useRef<CourseTwinRoundClientDocument | null>(null);
  const deferredResume = useRef<string | null>(null);
  const roomStateRef = useRef(roomState);
  const submittedRoundEventsRef = useRef(new Set<string>());
  const greenCompletionsRef = useRef(new Set<string>());
  const failedFinishRef = useRef<PendingHoleSave | null>(null);
  const liveContextRef = useRef({
    hole: manifest.holes[0],
    start: manifest.holes[0]?.tee ?? ([0, 0, 0] as CourseTwinPoint),
    clubType: "driver",
    shotNumber: 1,
    canAccept: false,
  });
  const terrainAsset = manifest.terrain.heightmap;
  const terrainBounds = useMemo(
    () => courseTwinDisplayBounds(terrainAsset?.localBounds ?? manifest.bounds, manifest.holes),
    [terrainAsset, manifest.bounds, manifest.holes],
  );

  const closeHudPanel = useCallback(() => {
    setHudPanel(null);
    if (!isCompactViewport) return;
    const returnFocus = hudReturnFocusRef.current;
    window.requestAnimationFrame(() => returnFocus?.focus());
  }, [isCompactViewport]);

  const toggleHudPanel = useCallback(
    (panel: Exclude<HudPanel, null>) => {
      if (hudPanel === panel) {
        closeHudPanel();
        return;
      }
      if (isCompactViewport && document.activeElement instanceof HTMLElement) {
        hudReturnFocusRef.current = document.activeElement;
      }
      setHudPanel(panel);
    },
    [closeHudPanel, hudPanel, isCompactViewport],
  );

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px)");
    const updateCompactViewport = () => {
      setIsCompactViewport(media.matches);
      // Compact shot controls take over from the side panel on rotation.
      if (media.matches && modeRef.current === "play") {
        setHudPanel((panel) => (panel === "course" ? panel : "auto"));
      }
    };
    updateCompactViewport();
    media.addEventListener("change", updateCompactViewport);
    return () => media.removeEventListener("change", updateCompactViewport);
  }, []);

  useEffect(() => {
    if (!hudPanel) return;
    const panelSelector =
      hudPanel === "course"
        ? "[data-course-twin-primary-controls]"
        : "[data-course-twin-shot-controls]";
    const panel = document.querySelector<HTMLElement>(panelSelector);
    const focusFrame = isCompactViewport
      ? window.requestAnimationFrame(() => {
          const firstControl = panel?.querySelector<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
          );
          (firstControl ?? panel)?.focus();
        })
      : null;
    const handlePanelKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeHudPanel();
        return;
      }
      if (!isCompactViewport || event.key !== "Tab" || !panel) return;
      const controls = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((control) => control.offsetParent !== null);
      if (controls.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handlePanelKeyDown);
    return () => {
      if (focusFrame !== null) window.cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", handlePanelKeyDown);
    };
  }, [closeHudPanel, hudPanel, isCompactViewport]);

  const selectedHole =
    manifest.holes.find((hole) => hole.holeNumber === holeNumber) ?? manifest.holes[0];
  const holeShots = useMemo(
    () => replay?.shots.filter((shot) => shot.holeNumber === selectedHole.holeNumber) ?? [],
    [replay?.shots, selectedHole.holeNumber],
  );
  const selectedShot = holeShots[Math.min(shotIndex, Math.max(0, holeShots.length - 1))] ?? null;
  const selectedHoleIndex = manifest.holes.findIndex(
    (hole) => hole.holeNumber === selectedHole.holeNumber,
  );
  const activeRoundPhysicalHoleNumber = activeRound
    ? courseTwinRoundPhysicalHoleNumber(activeRound, manifest.holes)
    : null;
  const activeRoundLedgerHoleNumber = activeRound?.currentHole ?? selectedHole.holeNumber;
  const roundLocksHole = activeRound?.status === "in_progress" && activeRound.mode === mode;
  const virtualPuttReplay = useMemo(
    () =>
      virtualPuttResult && virtualPuttEventId
        ? buildCourseTwinPuttReplay({
            id: virtualPuttEventId,
            holeNumber: activeRoundLedgerHoleNumber,
            puttNumber: virtualPuttNumber,
            result: virtualPuttResult,
          })
        : null,
    [activeRoundLedgerHoleNumber, virtualPuttEventId, virtualPuttNumber, virtualPuttResult],
  );

  useEffect(() => {
    syncPlaybackProgress(playback);
  }, [playback, syncPlaybackProgress]);

  useEffect(() => {
    activeRoundRef.current = activeRound;
  }, [activeRound]);

  useEffect(() => {
    roomStateRef.current = roomState;
  }, [roomState]);

  useEffect(() => {
    explorePresenceRef.current = {
      transport: exploreTransport,
      position: explorePosition,
      holeNumber,
    };
  }, [explorePosition, exploreTransport, holeNumber]);

  useEffect(() => {
    const roomId = roomState.room?.id;
    if (!roomId) return;
    let active = true;
    const refresh = async () => {
      const response = await fetch(`/api/course-twins/rooms/${roomId}`, { cache: "no-store" });
      if (!active) return;
      if (!response.ok) {
        setRoomState({ status: "error", room: null, error: "The group session has ended." });
        return;
      }
      setRoomState({ status: "ready", room: await response.json(), error: null });
    };
    const interval = window.setInterval(refresh, 4_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [roomState.room?.id]);

  useEffect(() => {
    const roomId = roomState.room?.id;
    if (!roomId || mode !== "explore") return;
    const publishPresence = () => {
      const presence = explorePresenceRef.current;
      void fetch(`/api/course-twins/rooms/${roomId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(presence),
      });
    };
    publishPresence();
    const interval = window.setInterval(publishPresence, 2_000);
    return () => window.clearInterval(interval);
  }, [mode, roomState.room?.id]);

  const animatedShot =
    mode === "replay"
      ? selectedShot
      : mode === "play"
        ? (virtualPuttReplay?.shot ?? virtualShot?.shot ?? null)
        : mode === "live"
          ? liveShot
          : null;

  useEffect(() => {
    if (!terrainAsset) return;
    const controller = new AbortController();
    void fetch(terrainAsset.url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Terrain package returned ${response.status}.`);
        return response.arrayBuffer();
      })
      .then((buffer) => {
        setTerrainError(null);
        setTerrainSamples(decodeCourseTwinHeightmap(buffer, terrainAsset));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setTerrainError(error instanceof Error ? error.message : "Terrain package failed to load.");
      });
    return () => controller.abort();
  }, [terrainAsset, terrainAttempt]);

  const sampleTerrain = useMemo(
    () =>
      terrainAsset && terrainSamples
        ? createCourseTwinTerrainSampler(
            terrainAsset,
            terrainSamples,
            manifest.puttingSurfaces ?? [],
          )
        : null,
    [manifest.puttingSurfaces, terrainAsset, terrainSamples],
  );
  const sceneryData = useCourseTwinContext(manifest);
  const planManifest = useMemo(
    () => ({
      ...sceneryData.displayManifest,
      features: courseTwinVisualFeatures(sceneryData.displayManifest.features),
    }),
    [sceneryData.displayManifest],
  );
  const classifySurface = useMemo(
    () => createCourseTwinPlayingSurface(manifest, selectedHole.holeNumber),
    [manifest, selectedHole.holeNumber],
  );
  const configuredWind = useMemo(
    () => courseTwinWindVector(activeRound?.rulesJson ?? roundRules),
    [activeRound?.rulesJson, roundRules],
  );
  const replaySimulation = useMemo(() => {
    if (!sampleTerrain) return null;
    // Keep previous shots across scrubs within this hole, then let the
    // whole cache go when the terrain or hole changes.
    const cache = new WeakMap<CourseTwinReplayShot, CourseTwinReplaySimulation>();
    return (shot: CourseTwinReplayShot) => {
      const existing = cache.get(shot);
      if (existing) return existing;
      const result = simulateCourseTwinReplayShot(shot, {
        groundHeight: sampleTerrain,
        surfaceAt: classifySurface,
      });
      cache.set(shot, result);
      return result;
    };
  }, [classifySurface, sampleTerrain]);
  const selectedSimulation =
    selectedShot && replaySimulation && mode === "replay" ? replaySimulation(selectedShot) : null;
  const replayCompletedTracers = useMemo(() => {
    if (!replaySimulation || mode !== "replay") return [];
    return holeShots.slice(0, shotIndex).map((shot, index) => ({
      id: shot.id,
      shotNumber: shot.holeShotNumber ?? index + 1,
      simulation: replaySimulation(shot),
    }));
  }, [holeShots, mode, replaySimulation, shotIndex]);
  const virtualSimulation = useMemo(
    () =>
      sampleTerrain && virtualShot
        ? simulateCourseTwinReplayShot(
            virtualShot.shot,
            {
              groundHeight: sampleTerrain,
              surfaceAt: classifySurface,
            },
            {
              windMps: configuredWind,
              simulateRunout: true,
              cup:
                classifySurface(selectedHole.green[0], selectedHole.green[2]) === "green"
                  ? { x: selectedHole.green[0], z: selectedHole.green[2] }
                  : undefined,
            },
          )
        : null,
    [classifySurface, configuredWind, sampleTerrain, selectedHole.green, virtualShot],
  );
  const liveSimulation = useMemo(
    () =>
      sampleTerrain && liveShot
        ? simulateCourseTwinReplayShot(
            liveShot,
            {
              groundHeight: sampleTerrain,
              surfaceAt: classifySurface,
            },
            {
              windMps: configuredWind,
              simulateRunout: liveShot.metrics.totalYd.provenance !== "measured",
            },
          )
        : null,
    [classifySurface, configuredWind, liveShot, sampleTerrain],
  );
  const activeSimulation =
    mode === "replay"
      ? selectedSimulation
      : mode === "play"
        ? (virtualPuttReplay?.simulation ?? virtualSimulation)
        : mode === "live"
          ? liveSimulation
          : null;
  const followBall = Boolean(
    activeSimulation && (following ?? (!reducedMotion && (playing || playback > 0))),
  );
  const playbackDuration =
    courseTwinPlaybackMs(activeSimulation?.totalTimeS ?? 0) / (slowLanding ? 0.55 : 1);
  const watchLanding = () => {
    if (!activeSimulation || (mode !== "replay" && roundSync.status === "saving")) return;
    setHudPanel(mode === "play" ? "auto" : null);
    setSlowLanding(true);
    setFollowing(!reducedMotion);
    setPlaybackPosition(landingReplayStart(activeSimulation));
    setPlaying(true);
  };
  const finishPlayback = () => {
    setPlaying(false);
    setPlaybackPosition(1);
  };
  useEffect(() => {
    if (!playing || !activeSimulation || !worldReady) return;
    let frame = 0,
      previous = performance.now();
    const tick = (now: number) => {
      const delta = Math.max(0, now - previous);
      previous = now;
      const next = Math.min(1, playbackRef.current + delta / playbackDuration);
      syncPlaybackProgress(next);
      if (next < 1) frame = requestAnimationFrame(tick);
      else {
        setPlaybackPosition(1);
        setPlaying(false);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [
    activeSimulation,
    playing,
    playbackDuration,
    setPlaybackPosition,
    syncPlaybackProgress,
    worldReady,
  ]);

  const chosenPlanTee =
    loadedTeeKey === teeStorageKey ? planTees[selectedHole.holeNumber] : undefined;
  const planHole = useMemo(
    () => planHoleFromTee(selectedHole, chosenPlanTee?.point),
    [selectedHole, chosenPlanTee],
  );
  const planTeeOptions = useMemo(
    () =>
      planManifest.features
        .filter(
          (f) =>
            f.type === "tee" &&
            f.holeNumber === selectedHole.holeNumber &&
            f.source !== "estimated_centerline" &&
            f.rings[0]?.length,
        )
        .map((f, index) => {
          const ring = f.rings[0];
          const point: CourseTwinPoint = [
            ring.reduce((v, p) => v + p[0], 0) / ring.length,
            0,
            ring.reduce((v, p) => v + p[2], 0) / ring.length,
          ];
          return { id: f.id, label: `Mapped tee ${index + 1}`, point };
        }),
    [planManifest, selectedHole.holeNumber],
  );
  const selectPlanTee = (id: string, point?: CourseTwinPoint) => {
    setPlanTees((previous) => {
      const next = { ...previous };
      if (point) next[selectedHole.holeNumber] = { id, point };
      else delete next[selectedHole.holeNumber];
      return next;
    });
    setPlacingPlanTee(false);
    setPlanAim(null);
    setCameraCommand(null);
  };
  const planRankedClubs = useMemo(() => {
    if (mode !== "strategy" || strategyState.document?.holeNumber !== selectedHole.holeNumber)
      return [];
    return strategyState.document.clubs
      .map((club) => previewCourseTwinAim(planManifest, planHole, club, null))
      .sort((a, b) => a.expectedRiskStrokes - b.expectedRiskStrokes);
  }, [mode, strategyState.document, selectedHole.holeNumber, planManifest, planHole]);
  const baseStrategyClub = useMemo(
    () =>
      strategyState.document?.clubs.find((club) => club.clubId === strategyClubId) ??
      (mode === "strategy"
        ? strategyState.document?.clubs.find((club) => club.clubId === planRankedClubs[0]?.clubId)
        : strategyState.document?.recommended) ??
      null,
    [strategyState.document, strategyClubId, mode, planRankedClubs],
  );
  const planAimPoint = planAim?.hole === selectedHole.holeNumber ? planAim.point : null;
  const planAimAngle = useMemo(() => {
    if (!baseStrategyClub || !planAimPoint) return 0;
    const reference = defaultCourseTwinAim(planHole, baseStrategyClub);
    const bearing = (point: CourseTwinPoint) =>
      Math.atan2(point[2] - planHole.tee[2], point[0] - planHole.tee[0]);
    const delta = bearing(planAimPoint) - bearing(reference);
    return Math.round((Math.atan2(Math.sin(delta), Math.cos(delta)) * 1800) / Math.PI) / 10;
  }, [planHole, planAimPoint, baseStrategyClub]);
  const strategyClub = useMemo(
    () =>
      mode === "strategy"
        ? baseStrategyClub && strategyState.document?.holeNumber === selectedHole.holeNumber
          ? previewCourseTwinAim(planManifest, planHole, baseStrategyClub, planAimPoint)
          : null
        : baseStrategyClub,
    [
      mode,
      planManifest,
      selectedHole,
      planHole,
      baseStrategyClub,
      planAimPoint,
      strategyState.document?.holeNumber,
    ],
  );
  // Keep the chosen aerial or tee perspective as the golfer moves between holes.
  const hasMappedSurfaces = useMemo(
    () => mobilePlanHasMappedSurfaces(manifest, selectedHole.holeNumber),
    [manifest, selectedHole.holeNumber],
  );
  const virtualRemainingYd =
    Math.hypot(selectedHole.green[0] - virtualStart[0], selectedHole.green[2] - virtualStart[2]) /
    0.9144;
  const virtualLieSurface = classifySurface(virtualStart[0], virtualStart[2]);
  const virtualClubOptions = useMemo(
    () =>
      courseTwinVirtualClubOptions(
        strategyState.document?.clubs ?? [],
        virtualRemainingYd,
        recordings,
        virtualLieSurface,
        virtualShotKindChoice,
      ),
    [
      strategyState.document?.clubs,
      virtualRemainingYd,
      recordings,
      virtualLieSurface,
      virtualShotKindChoice,
    ],
  );
  const virtualStrategyClub =
    virtualClubOptions.find((club) => club.clubId === strategyClubId) ??
    virtualClubOptions[0] ??
    strategyClub;
  const virtualShotKindOptions = courseTwinVirtualShotKindOptions(
    virtualRemainingYd,
    virtualLieSurface,
    virtualStrategyClub?.clubType,
  );
  const { kind: virtualShotKind, pool: shotPool } = useMemo(
    () =>
      courseTwinShotSelection(
        recordings,
        virtualStrategyClub,
        virtualRemainingYd,
        virtualLieSurface,
        virtualShotKindChoice,
      ),
    [recordings, virtualStrategyClub, virtualRemainingYd, virtualLieSurface, virtualShotKindChoice],
  );
  const shotSource = !shotPool.length
    ? "unavailable"
    : shotPool[0].kind === virtualShotKind
      ? "saved"
      : "scaled";
  const virtualAimDirection = courseTwinAimDirection(
    virtualStart,
    selectedHole.green,
    virtualAimDirectionDeg,
  );
  const virtualAimGuideDistanceM = THREE.MathUtils.clamp(virtualRemainingYd * 0.9144, 0.6, 165);
  const virtualAimTarget = useMemo<CourseTwinPoint>(
    () => [
      virtualStart[0] + virtualAimDirection.x * virtualAimGuideDistanceM,
      0,
      virtualStart[2] + virtualAimDirection.z * virtualAimGuideDistanceM,
    ],
    [virtualStart, virtualAimDirection.x, virtualAimDirection.z, virtualAimGuideDistanceM],
  );
  const activeHoleShots =
    activeRound?.summary.acceptedShots
      .filter((shot) => shot.holeNumber === activeRoundLedgerHoleNumber)
      .sort((left, right) => left.shotNumber - right.shotNumber) ?? [];
  const activeHolePutts =
    activeRound?.summary.acceptedPutts
      .filter((putt) => putt.holeNumber === activeRoundLedgerHoleNumber)
      .sort((left, right) => left.puttNumber - right.puttNumber) ?? [];
  const activeRoundMode = activeRound?.mode;
  const acceptedRoundShots = activeRound?.summary.acceptedShots;
  const virtualCompletedTracers = useMemo(() => {
    if (!sampleTerrain || activeRoundMode !== "play" || !acceptedRoundShots) return [];
    const previousShot = acceptedRoundShots
      .filter(
        (shot) =>
          shot.holeNumber === activeRoundLedgerHoleNumber &&
          (!virtualShot || shot.clientEventId !== virtualRoundEventId),
      )
      .sort((left, right) => left.shotNumber - right.shotNumber)
      .slice(-1);
    return previousShot.flatMap((shot) => {
      const replayShot = roundShotPayloadToReplayShot(shot);
      const simulation = simulateCourseTwinReplayShot(
        replayShot,
        {
          groundHeight: sampleTerrain,
          surfaceAt: classifySurface,
        },
        { windMps: configuredWind },
      );
      if (!courseTwinGroundPositionsCoincide(simulation.finalPosition, virtualStart)) return [];
      return {
        id: shot.clientEventId,
        shotNumber: shot.shotNumber,
        simulation,
      };
    });
  }, [
    acceptedRoundShots,
    activeRoundMode,
    classifySurface,
    configuredWind,
    sampleTerrain,
    activeRoundLedgerHoleNumber,
    virtualRoundEventId,
    virtualShot,
    virtualStart,
  ]);
  const latestActiveShot = activeHoleShots.at(-1) ?? null;
  const latestActivePutt = activeHolePutts.at(-1) ?? null;
  const manualPuttingActive =
    activeRound?.mode === "play" &&
    activeRound.status === "in_progress" &&
    activeRound.rulesJson.greenRule === "manual_putts" &&
    latestActiveShot?.result.finalSurface === "green" &&
    !latestActiveShot.result.penalty &&
    !latestActivePutt?.holed;
  const manualPuttingVisible =
    activeRound?.mode === "play" &&
    activeRound.status === "in_progress" &&
    activeRound.rulesJson.greenRule === "manual_putts" &&
    latestActiveShot?.result.finalSurface === "green" &&
    !latestActiveShot.result.penalty &&
    (manualPuttingActive || Boolean(virtualPuttResult));
  const virtualPuttStart = latestActivePutt
    ? classifySurface(latestActivePutt.end[0], latestActivePutt.end[2]) === "water"
      ? latestActivePutt.start
      : courseTwinPuttLie(latestActivePutt)
    : (latestActiveShot?.totalEnd ?? null);
  const puttingFrom =
    mode === "play" && manualPuttingVisible && !virtualShot && !virtualPuttReplay
      ? virtualPuttStart
      : null;
  const liningUp = mode === "play" && !virtualShot && !virtualPuttReplay;
  const address = liningUp ? (puttingFrom ?? virtualStart) : null;
  const puttAimPoint = useMemo<CourseTwinPoint | null>(() => {
    if (!puttingFrom) return null;
    const pin = selectedHole.green;
    const length = Math.hypot(pin[0] - puttingFrom[0], pin[2] - puttingFrom[2]);
    const dir = courseTwinAimDirection(puttingFrom, pin, virtualPuttAimDeg);
    return [puttingFrom[0] + length * dir.x, 0, puttingFrom[2] + length * dir.z];
  }, [puttingFrom, selectedHole.green, virtualPuttAimDeg]);
  const aimAtPoint = (point: CourseTwinPoint) => {
    if (puttingFrom) {
      const offset = courseTwinAimDirectionDegToPoint(
        puttingFrom,
        selectedHole.green,
        point,
        "chip",
      );
      setVirtualPuttAimDeg(THREE.MathUtils.clamp(Math.round(offset * 2) / 2, -15, 15));
    } else {
      setVirtualAimDirectionDeg(
        courseTwinAimDirectionDegToPoint(virtualStart, selectedHole.green, point, virtualShotKind),
      );
    }
  };
  const greenRead = useMemo(() => {
    if (!puttingFrom || !sampleTerrain) return null;
    const { riseCm, breakDirection } = readCourseTwinGreen(
      puttingFrom,
      selectedHole.green,
      sampleTerrain,
    );
    const rise =
      Math.abs(riseCm) < 1 ? "Level" : Math.abs(riseCm) + " cm " + (riseCm > 0 ? "up" : "down");
    const slope =
      breakDirection === "straight"
        ? "Little break"
        : breakDirection === "mixed"
          ? "Changes slope"
          : "Breaks " + breakDirection;
    return rise + " · " + slope;
  }, [puttingFrom, selectedHole.green, sampleTerrain]);
  const automaticGreenCompletion = useMemo(
    () =>
      activeRound
        ? buildCourseTwinAutomaticGreenCompletion({
            manualPutting: activeRound.rulesJson.greenRule === "manual_putts",
            summary: activeRound.summary,
            hole: { ...selectedHole, holeNumber: activeRound.currentHole },
          })
        : null,
    [activeRound, selectedHole],
  );
  const manualGreenCompletion = useMemo(
    () =>
      activeRound?.rulesJson.greenRule === "manual_putts"
        ? buildCourseTwinManualGreenCompletion({
            summary: activeRound.summary,
            hole: { ...selectedHole, holeNumber: activeRound.currentHole },
          })
        : null,
    [activeRound, selectedHole],
  );

  const appendRoundEvent = useCallback(
    async (event: CourseTwinRoundEventInput) => {
      const current = activeRoundRef.current;
      if (!current) throw new Error("Start a Course Twin round before saving shots.");
      setRoundSync({ status: "saving", error: null });
      try {
        const updated = await appendCourseTwinRoundEventClient(current, event);
        activeRoundRef.current = updated;
        setActiveRound(updated);
        setRoundSync({ status: "ready", error: null });
        if (event.type === "round.completed" && tournamentId && updated.sessionId) {
          const submission = await fetch(`/api/course-twins/rounds/${updated.id}/tournament`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tournamentId,
              roundNumber: tournamentRoundNumber ?? 1,
            }),
          });
          if (!submission.ok) {
            const body = (await submission.json()) as { error?: string };
            setRoundSync({
              status: "error",
              error: `Round saved, but tournament submission needs attention: ${body.error ?? "submission failed"}`,
            });
          }
        }
        const sharedRoom = roomStateRef.current.room;
        if (sharedRoom && sharedRoom.currentRole !== "spectator" && !sharedRoom.finalEventHash) {
          void fetch(`/api/course-twins/rooms/${sharedRoom.id}/shared-round/events`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ expectedVersion: sharedRoom.sharedRoundVersion, event }),
          })
            .then(async (response) => {
              if (response.ok) {
                const body = (await response.json()) as { room?: CourseTwinRoomClient };
                if (body.room) {
                  const next = { status: "ready", room: body.room, error: null } as const;
                  roomStateRef.current = next;
                  setRoomState(next);
                }
                return;
              }
              if (response.status === 409) {
                const refreshed = await fetch(`/api/course-twins/rooms/${sharedRoom.id}`, {
                  cache: "no-store",
                });
                if (refreshed.ok) {
                  const next = {
                    status: "ready",
                    room: (await refreshed.json()) as CourseTwinRoomClient,
                    error: null,
                  } as const;
                  roomStateRef.current = next;
                  setRoomState(next);
                }
              }
            })
            .catch(() => {
              // The personal round is canonical locally; room polling retries shared visibility.
            });
        }
        return updated;
      } catch (error) {
        if (error instanceof CourseTwinRoundRequestError && error.status === 409) {
          try {
            const canonical = await loadCourseTwinRoundClient(current.id);
            activeRoundRef.current = canonical;
            setActiveRound(canonical);
            setRoundSync({ status: "ready", error: null });
            return canonical;
          } catch (refreshError) {
            setRoundSync({
              status: "error",
              error:
                refreshError instanceof Error
                  ? refreshError.message
                  : "Course Twin could not refresh the round.",
            });
            throw refreshError;
          }
        }
        setRoundSync({
          status: "error",
          error: error instanceof Error ? error.message : "Course Twin could not save the round.",
        });
        throw error;
      }
    },
    [tournamentId, tournamentRoundNumber],
  );

  useEffect(() => {
    if (
      activeRound?.mode !== "play" ||
      !virtualRoundEventId ||
      !virtualShot ||
      !virtualSimulation ||
      submittedRoundEventsRef.current.has(virtualRoundEventId)
    ) {
      return;
    }
    submittedRoundEventsRef.current.add(virtualRoundEventId);
    void appendRoundEvent({
      type: "shot.accepted",
      clientEventId: virtualRoundEventId,
      payload: buildRoundShotPayload({
        shot: virtualShot.shot,
        clubSpeedMph: virtualShot.sampled.clubSpeedMph,
        simulation: virtualSimulation,
        clubId: virtualShot.clubId,
        source: "modelled",
        ledgerHoleNumber: activeRound.currentHole,
      }),
    }).catch(() => submittedRoundEventsRef.current.delete(virtualRoundEventId));
  }, [
    activeRound?.currentHole,
    activeRound?.mode,
    appendRoundEvent,
    roundRetryToken,
    virtualRoundEventId,
    virtualShot,
    virtualSimulation,
  ]);

  useEffect(() => {
    if (
      activeRound?.mode !== "live" ||
      !liveRoundEventId ||
      !liveShot ||
      !liveSimulation ||
      !strategyClub ||
      submittedRoundEventsRef.current.has(liveRoundEventId)
    ) {
      return;
    }
    submittedRoundEventsRef.current.add(liveRoundEventId);
    void appendRoundEvent({
      type: "shot.accepted",
      clientEventId: liveRoundEventId,
      payload: buildRoundShotPayload({
        shot: liveShot,
        simulation: liveSimulation,
        clubId: strategyClub.clubId,
        source: "measured",
        ledgerHoleNumber: activeRound.currentHole,
      }),
    }).catch(() => submittedRoundEventsRef.current.delete(liveRoundEventId));
  }, [
    activeRound?.currentHole,
    activeRound?.mode,
    appendRoundEvent,
    liveRoundEventId,
    liveShot,
    liveSimulation,
    roundRetryToken,
    strategyClub,
  ]);

  useEffect(() => {
    if (
      activeRound?.mode !== "play" ||
      activeRound.rulesJson.greenRule !== "manual_putts" ||
      !virtualPuttEventId ||
      !virtualPuttResult ||
      submittedRoundEventsRef.current.has(virtualPuttEventId)
    ) {
      return;
    }
    submittedRoundEventsRef.current.add(virtualPuttEventId);
    void appendRoundEvent({
      type: "putt.accepted",
      clientEventId: virtualPuttEventId,
      payload: buildCourseTwinPuttEventPayload({
        holeNumber: activeRound.currentHole,
        puttNumber: virtualPuttNumber,
        result: virtualPuttResult,
      }),
    }).catch(() => submittedRoundEventsRef.current.delete(virtualPuttEventId));
  }, [
    activeRound?.mode,
    activeRound?.rulesJson.greenRule,
    appendRoundEvent,
    roundRetryToken,
    activeRound?.currentHole,
    virtualPuttEventId,
    virtualPuttNumber,
    virtualPuttResult,
  ]);

  useEffect(() => {
    liveContextRef.current = {
      hole: selectedHole,
      start: liveStart,
      clubType: strategyClub?.clubType ?? "driver",
      shotNumber: liveShotNumber,
      canAccept:
        activeRound?.mode === "live" &&
        activeRound.status === "in_progress" &&
        activeRoundPhysicalHoleNumber === selectedHole.holeNumber &&
        !liveShot &&
        !liveComplete,
    };
  }, [
    activeRound?.mode,
    activeRound?.status,
    activeRoundPhysicalHoleNumber,
    liveComplete,
    liveShot,
    liveShotNumber,
    liveStart,
    selectedHole,
    strategyClub,
  ]);

  useEffect(
    () => () => {
      bridgeClientRef.current?.disconnect();
      bridgeClientRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (bridgeState.status !== "connected" || !strategyClub) return;
    bridgeClientRef.current?.sendPlayer(liveHanded, strategyClub.clubType);
  }, [bridgeState.status, liveHanded, strategyClub]);

  useEffect(() => () => strategyAbortRef.current?.abort(), []);

  useEffect(() => {
    const gameWindow = window as typeof window & {
      render_game_to_text?: () => string;
      advanceTime?: (milliseconds: number) => void;
    };
    gameWindow.render_game_to_text = () => {
      const currentPlayback = playbackRef.current;
      const currentPlaybackFrame = activeSimulation
        ? sampleCourseTwinSimulation(activeSimulation, currentPlayback)
        : null;
      return JSON.stringify({
        coordinateSystem: "local metres: +x east, +y up, +z south",
        course: manifest.course.name,
        terrain: {
          kind: manifest.terrain.kind,
          status: terrainError ? "error" : sampleTerrain ? "ready" : "loading",
          resolutionM: manifest.terrain.resolutionM,
        },
        roundLedger: activeRound
          ? {
              id: activeRound.id,
              mode: activeRound.mode,
              status: activeRound.status,
              version: activeRound.version,
              currentHole: activeRound.currentHole,
              holeCount: activeRound.holeCount,
              sessionId: activeRound.sessionId,
              finalEventHash: activeRound.finalEventHash,
              scorecard: activeRound.summary.scorecard,
              sync: roundSync.status,
              rules: activeRound.rulesJson,
            }
          : {
              status: "not_started",
              sync: roundSync.status,
              rules: roundRules,
            },
        mode,
        cameraView,
        cameraCommand: cameraCommand?.action ?? null,
        hole: selectedHole.holeNumber,
        automaticPutting: automaticGreenCompletion
          ? {
              status: roundSync.status === "saving" ? "saving" : "pending",
              putts: automaticGreenCompletion.payload.putts,
              remainingYd: Number(automaticGreenCompletion.remainingYd.toFixed(1)),
              triggerShotClientEventId: automaticGreenCompletion.triggerShotClientEventId,
            }
          : null,
        manualPutting:
          mode === "play" && manualPuttingVisible && virtualPuttStart
            ? {
                status: virtualPuttResult
                  ? currentPlayback < 1
                    ? "rolling"
                    : virtualPuttResult.holed
                      ? "holed"
                      : "awaiting-next-putt"
                  : "ready",
                puttNumber: virtualPuttNumber,
                start: virtualPuttStart,
                pin: selectedHole.green,
                aimOffsetDeg: virtualPuttAimDeg,
                pacePercent: virtualPuttPacePercent,
                result: virtualPuttResult
                  ? {
                      holed: virtualPuttResult.holed,
                      remainingDistanceM: Number(virtualPuttResult.remainingDistanceM.toFixed(2)),
                      finalPosition: virtualPuttResult.finalPosition,
                      provenance: virtualPuttResult.provenance,
                    }
                  : null,
              }
            : null,
        visibleShotCount:
          mode === "replay" && selectedShot
            ? 1
            : mode === "play"
              ? virtualCompletedTracers.length + (virtualShot ? 1 : 0)
              : 0,
        selectedShotIndex: mode === "replay" && selectedShot ? shotIndex : null,
        shot:
          mode === "replay" && selectedShot
            ? {
                id: selectedShot.id,
                club: selectedShot.clubType,
                playback: Number(currentPlayback.toFixed(3)),
                start: selectedShot.start,
                totalEnd: selectedShot.totalEnd,
                physics: selectedSimulation
                  ? {
                      phase: currentPlaybackFrame?.phase ?? "stopped",
                      position: currentPlaybackFrame?.position ?? selectedSimulation.finalPosition,
                      landingSurface: selectedSimulation.landingSurface,
                      finalSurface: selectedSimulation.finalSurface,
                      penalty: selectedSimulation.penalty,
                      bounceCount: selectedSimulation.bounceCount,
                      flightTimeS: Number(selectedSimulation.flightTimeS.toFixed(2)),
                      totalTimeS: Number(selectedSimulation.totalTimeS.toFixed(2)),
                    }
                  : null,
              }
            : null,
        strategy:
          mode === "strategy"
            ? {
                status: strategyState.status,
                holeNumber: strategyState.holeNumber,
                selectedClub: strategyClub
                  ? {
                      id: strategyClub.clubId,
                      club: strategyClub.clubType,
                      carryMedianYd: strategyClub.carryMedianYd,
                      aimOffsetYd: strategyClub.aimOffsetYd,
                      averageRemainingYd: strategyClub.averageRemainingYd,
                      expectedRiskStrokes: strategyClub.expectedRiskStrokes,
                      probabilities: strategyClub.probabilities,
                      landingPoints: strategyClub.landingCloud.length,
                    }
                  : null,
              }
            : null,
        virtualRound:
          mode === "play"
            ? {
                holeNumber: activeRoundLedgerHoleNumber,
                physicalHoleNumber: selectedHole.holeNumber,
                shotNumber: virtualShotNumber,
                strokes: virtualStrokes,
                penaltyStrokes: virtualPenaltyStrokes,
                complete: virtualComplete,
                aimDirectionDeg: virtualAimDirectionDeg,
                start: virtualStart,
                club: virtualStrategyClub?.clubType ?? null,
                remainingYd: Number(virtualRemainingYd.toFixed(1)),
                lieSurface: virtualLieSurface,
                shotKind: virtualShotKind,
                shotKindOptions: virtualShotKindOptions,
                availableClubs: virtualClubOptions.map((club) => club.clubType),
                completedTracerCount: virtualCompletedTracers.length,
                nextShotStart: virtualShot ? null : virtualStart,
                sampledShot: virtualShot?.sampled ?? null,
                physics: virtualSimulation
                  ? {
                      playback: currentPlayback,
                      phase: currentPlaybackFrame?.phase,
                      position: currentPlaybackFrame?.position,
                      velocity: currentPlaybackFrame?.velocity,
                      carryPosition: virtualSimulation.carryPosition,
                      landingSurface: virtualSimulation.landingSurface,
                      flightTimeS: virtualSimulation.flightTimeS,
                      totalTimeS: virtualSimulation.totalTimeS,
                      bounceCount: virtualSimulation.bounceCount,
                      finalPosition: virtualSimulation.finalPosition,
                      finalSurface: virtualSimulation.finalSurface,
                      penalty: virtualSimulation.penalty,
                    }
                  : null,
              }
            : null,
        liveRound:
          mode === "live"
            ? {
                bridgeStatus: bridgeState.status,
                launchMonitorConnected: bridgeState.launchMonitorConnected,
                holeNumber: activeRoundLedgerHoleNumber,
                physicalHoleNumber: selectedHole.holeNumber,
                shotNumber: liveShotNumber,
                strokes: liveStrokes,
                penaltyStrokes: livePenaltyStrokes,
                complete: liveComplete,
                start: liveStart,
                club: strategyClub?.clubType ?? null,
                shot: liveShot
                  ? {
                      id: liveShot.id,
                      ballSpeedMph: liveShot.metrics.ballSpeedMph.value,
                      launchAngleDeg: liveShot.metrics.launchAngleDeg.value,
                      spinRate: liveShot.metrics.spinRate.value,
                      carryYd: liveShot.metrics.carryYd.value,
                    }
                  : null,
                physics: liveSimulation
                  ? {
                      finalPosition: liveSimulation.finalPosition,
                      finalSurface: liveSimulation.finalSurface,
                      penalty: liveSimulation.penalty,
                    }
                  : null,
              }
            : null,
        exploration:
          mode === "explore"
            ? {
                transport: exploreTransport,
                position: explorePosition,
                controls:
                  exploreTransport === "walk"
                    ? "W/S move, A/D strafe, arrow keys turn"
                    : "W/S drive, A/D or arrow keys steer",
                groupSession:
                  roomState.status === "ready" && roomState.room
                    ? {
                        roomId: roomState.room.id,
                        inviteCode: roomState.room.inviteCode,
                        memberCount: roomState.room.members.length,
                        isHost: roomState.room.isHost,
                        role: roomState.room.currentRole,
                        competition: roomState.room.competition,
                        visibility: roomState.room.visibility,
                        sharedRoundVersion: roomState.room.sharedRoundVersion,
                        sharedEventCount: roomState.room.sharedEventCount,
                        finalEventHash: roomState.room.finalEventHash,
                      }
                    : { status: roomState.status, error: roomState.error },
              }
            : null,
      });
    };
    gameWindow.advanceTime = (milliseconds) => {
      setPlaying(false);
      const nextPlayback = Math.min(
        1,
        playbackRef.current + Math.max(0, milliseconds) / playbackDuration,
      );
      setPlaybackPosition(nextPlayback);
      window.dispatchEvent(
        new CustomEvent("course-twin-advance-time", {
          detail: Math.max(0, milliseconds),
        }),
      );
    };
    return () => {
      delete gameWindow.render_game_to_text;
      delete gameWindow.advanceTime;
    };
  }, [
    activeRound,
    activeSimulation,
    playbackDuration,
    activeRoundLedgerHoleNumber,
    automaticGreenCompletion,
    cameraCommand,
    cameraView,
    explorePosition,
    exploreTransport,
    bridgeState.launchMonitorConnected,
    bridgeState.status,
    liveComplete,
    livePenaltyStrokes,
    liveShot,
    liveShotNumber,
    liveSimulation,
    liveStart,
    liveStrokes,
    manualPuttingVisible,
    manifest,
    mode,
    roomState,
    roundRules,
    roundSync.status,
    sampleTerrain,
    selectedHole,
    selectedShot,
    selectedSimulation,
    shotIndex,
    strategyClub,
    strategyState.holeNumber,
    strategyState.status,
    terrainError,
    virtualAimDirectionDeg,
    virtualComplete,
    virtualPenaltyStrokes,
    virtualPuttAimDeg,
    virtualPuttNumber,
    virtualPuttPacePercent,
    virtualPuttResult,
    virtualPuttStart,
    virtualShot,
    virtualShotKind,
    virtualShotKindOptions,
    virtualShotNumber,
    virtualSimulation,
    virtualStart,
    virtualStrategyClub,
    virtualStrokes,
    virtualClubOptions,
    virtualCompletedTracers,
    virtualLieSurface,
    virtualRemainingYd,
    setPlaybackPosition,
  ]);

  const ensureBridgeClient = () => {
    if (bridgeClientRef.current) return bridgeClientRef.current;
    const client = new CourseTwinBridgeClient({
      onEvent: (event: CourseTwinBridgeEvent) => {
        if (event.type === "bridge-status") {
          setBridgeState((current) => ({
            ...current,
            status: "connected",
            launchMonitorConnected: event.launchMonitorConnected,
            error: null,
          }));
          return;
        }
        if (event.type === "launch-monitor-status") {
          setBridgeState((current) => ({
            ...current,
            launchMonitorConnected: event.connected,
          }));
          return;
        }

        const context = liveContextRef.current;
        if (!context.hole || !context.canAccept) {
          setBridgeState((current) => ({
            ...current,
            error: activeRoundRef.current
              ? "Finish the current shot before hitting another ball."
              : "Start a Live Course Twin round before hitting a ball.",
          }));
          return;
        }
        setLiveRoundEventId(crypto.randomUUID());
        setLiveShot(
          bridgeShotToReplayShot({
            event,
            hole: context.hole,
            start: context.start,
            clubType: context.clubType,
            holeShotNumber: context.shotNumber,
          }),
        );
        setLiveStrokes((current) => current + 1);
        setBridgeState((current) => ({
          ...current,
          launchMonitorConnected: true,
          error: null,
        }));
        setMode("live");
        setHudPanel(null);
        setFollowing(null);
        setSlowLanding(false);
        setCameraView("golfer");
        setPlaybackPosition(0);
        setPlaying(true);
        setCameraCommand(null);
      },
      onDisconnect: (reason) => {
        setBridgeState((current) => ({
          ...current,
          status: "error",
          launchMonitorConnected: false,
          error: reason,
        }));
      },
    });
    bridgeClientRef.current = client;
    return client;
  };

  const detectBridge = () => {
    const client = ensureBridgeClient();
    setBridgeState((current) => ({ ...current, status: "detecting", error: null }));
    void client
      .detect()
      .then((health) => {
        setBridgeState({
          status: "available",
          health,
          launchMonitorConnected: health.gsProConnected,
          error: null,
        });
      })
      .catch(() => {
        setBridgeState({
          status: "error",
          health: null,
          launchMonitorConnected: false,
          error: "Start the Course Twin Bridge on this computer, then try again.",
        });
      });
  };

  const pairBridge = () => {
    if (!/^\d{6}$/.test(pairingCode)) {
      setBridgeState((current) => ({
        ...current,
        error: "Enter the six-digit code shown in the bridge window.",
      }));
      return;
    }
    const client = ensureBridgeClient();
    setBridgeState((current) => ({ ...current, status: "pairing", error: null }));
    void client
      .pair(pairingCode)
      .then(() => {
        setPairingCode("");
        setBridgeState((current) => ({ ...current, status: "connected", error: null }));
        if (strategyClub) client.sendPlayer(liveHanded, strategyClub.clubType);
      })
      .catch((error: unknown) => {
        setBridgeState((current) => ({
          ...current,
          status: "available",
          error: error instanceof Error ? error.message : "Course Twin could not pair.",
        }));
      });
  };

  const downloadBridgeDiagnostics = () => {
    void ensureBridgeClient()
      .diagnostics()
      .then((report) => {
        const url = URL.createObjectURL(
          new Blob([`${JSON.stringify(report, null, 2)}\n`], { type: "application/json" }),
        );
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `course-twin-bridge-${report.capturedAt.slice(0, 10)}.json`;
        anchor.click();
        URL.revokeObjectURL(url);
      })
      .catch((error: unknown) => {
        setBridgeState((current) => ({
          ...current,
          error: error instanceof Error ? error.message : "Bridge diagnostics are unavailable.",
        }));
      });
  };

  const loadStrategy = useCallback(
    (nextHoleNumber: number) => {
      strategyAbortRef.current?.abort();
      const controller = new AbortController();
      strategyAbortRef.current = controller;
      setStrategyState({
        holeNumber: nextHoleNumber,
        status: "loading",
        document: null,
        error: null,
      });
      void fetch(
        `/api/course-twins/${encodeURIComponent(manifest.course.id)}/strategy?holeNumber=${nextHoleNumber}${strategyEvidenceBasis === "latest-reliable" ? "&evidenceBasis=latest-reliable" : ""}`,
        { cache: "no-store", signal: controller.signal },
      )
        .then(async (response) => {
          const body = (await response.json()) as
            CourseTwinStrategyDocument | { error?: unknown; code?: unknown };
          const gated = response.status === 403 && "code" in body && body.code === "PLAN_REQUIRED";
          if (gated || response.status === 422) {
            if (!controller.signal.aborted)
              setStrategyState({
                holeNumber: nextHoleNumber,
                status: "error",
                document: null,
                issue: gated ? "plan" : "bag",
                error: gated
                  ? "Pro unlocks planning beyond hole 1."
                  : "Add five trusted full swings with carry and side readings for one club.",
              });
            return null;
          }
          if (
            !response.ok ||
            !("modelVersion" in body) ||
            body.modelVersion !== "dispersion-monte-carlo-v1" ||
            body.holeNumber !== nextHoleNumber ||
            !Array.isArray(body.clubs)
          ) {
            throw new Error(
              "error" in body && typeof body.error === "string"
                ? body.error
                : "Course strategy is unavailable.",
            );
          }
          return body;
        })
        .then((document) => {
          if (controller.signal.aborted || !document) return;
          setStrategyState({
            holeNumber: nextHoleNumber,
            status: "ready",
            document,
            error: null,
          });
          setStrategyClubId(null);
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setStrategyState({
            holeNumber: nextHoleNumber,
            status: "error",
            document: null,
            error: error instanceof Error ? error.message : "Course strategy is unavailable.",
          });
        });
    },
    [manifest.course.id, strategyEvidenceBasis],
  );

  useEffect(() => {
    if (readOnly || (mode !== "strategy" && mode !== "play") || strategyState.status !== "idle")
      return;
    const timer = window.setTimeout(() => loadStrategy(selectedHole.holeNumber), 0);
    return () => window.clearTimeout(timer);
  }, [loadStrategy, mode, readOnly, selectedHole.holeNumber, strategyState.status]);

  const startTour = () => {
    setCameraCommand(null);
    setTour(new FlightClock(!window.matchMedia("(prefers-reduced-motion: reduce)").matches));
  };
  const activateRuntimeMode = (nextMode: RuntimeMode) => {
    if (nextMode === "flyover") startTour();
    else setTour(null);
    if (mode !== nextMode) {
      // Resume the active round at its own timestamp after inspecting a saved replay.
      if (mode === "play" || mode === "live") {
        roundPlaybackRef.current = playbackRef.current;
      }
      const isRoundMode = nextMode === "play" || nextMode === "live";
      setPlaybackPosition(
        isRoundMode && activeRound?.mode === nextMode ? roundPlaybackRef.current : 0,
      );
    } else {
      setPlaybackPosition(playbackRef.current);
    }
    modeRef.current = nextMode;
    setMode(nextMode);
    setFollowing(null);
    setSlowLanding(false);
    setPresentation(false);
    setHudPanel(
      nextMode === "play" ? "auto" : !isCompactViewport && nextMode === "live" ? "analysis" : null,
    );
    setPlacingPlanTee(false);
    setPlaying(false);
    setCameraCommand(null);

    if (nextMode === "explore") {
      setExplorePosition(selectedHole.tee);
      return;
    }

    setCameraView(
      nextMode === "strategy" || nextMode === "flyover"
        ? "broadcast"
        : nextMode === "replay"
          ? "aerial"
          : "golfer",
    );
    if (nextMode === "strategy" || nextMode === "play" || nextMode === "live") {
      if (
        strategyState.holeNumber !== selectedHole.holeNumber ||
        strategyState.status === "idle" ||
        strategyState.status === "error"
      ) {
        loadStrategy(selectedHole.holeNumber);
      }
    }
    if (nextMode === "live" && (bridgeState.status === "idle" || bridgeState.status === "error")) {
      detectBridge();
    }
  };

  const selectReplayShot = (index: number) => {
    setFollowing(null);
    setSlowLanding(false);
    if (!holeShots[index]) return;
    setShotIndex(index);
    setPlaybackPosition(0);
    setPlaying(false);
    setCameraCommand(null);
  };

  const selectHole = (nextHoleNumber: number) => {
    setTour(null);
    roundPlaybackRef.current = 0;
    setFollowing(null);
    setSlowLanding(false);
    setPlacingPlanTee(false);
    setHoleNumber(nextHoleNumber);
    setShotIndex(0);
    setPlaybackPosition(0);
    setPlaying(false);
    setCameraCommand(null);
    const nextHole = manifest.holes.find((hole) => hole.holeNumber === nextHoleNumber);
    if (nextHole) {
      setVirtualStart(nextHole.tee);
      setVirtualShotNumber(1);
      setVirtualStrokes(0);
      setVirtualPenaltyStrokes(0);
      setVirtualAimDirectionDeg(0);
      setVirtualShotKindChoice(null);
      setVirtualShot(null);
      setVirtualComplete(false);
      setVirtualRoundEventId(null);
      setVirtualPuttAimDeg(0);
      setVirtualPuttPacePercent(100);
      setVirtualPuttNumber(1);
      setVirtualPuttResult(null);
      setVirtualPuttEventId(null);
      setLiveStart(nextHole.tee);
      setLiveShotNumber(1);
      setLiveStrokes(0);
      setLivePenaltyStrokes(0);
      setLiveShot(null);
      setLiveComplete(false);
      setLiveRoundEventId(null);
      setExplorePosition(nextHole.tee);
    }
    setPlanAim(null);
    setPlacingPlanTee(false);
    if (mode === "strategy" && !readOnly) loadStrategy(nextHoleNumber);
    if (mode === "play") loadStrategy(nextHoleNumber);
    if (mode === "live") loadStrategy(nextHoleNumber);
  };

  const restorePersistedRoundHole = (round: CourseTwinRoundClientDocument) => {
    deferredResume.current = null;
    const restored = courseTwinRoundHoleResumeState(
      round,
      manifest.holes,
      ([x, , z]) => classifySurface(x, z) === "water",
    );
    if (!restored) {
      setRoundSync({
        status: "error",
        error: `Hole ${round.currentHole} is unavailable in this Course Twin package.`,
      });
      return false;
    }

    roundPlaybackRef.current = 0;
    setFollowing(null);
    setSlowLanding(false);
    setHoleNumber(restored.physicalHoleNumber);
    setShotIndex(0);
    setPlaybackPosition(0);
    setPlaying(false);
    setCameraView("golfer");
    setCameraCommand(null);
    setExplorePosition(restored.start);
    if (round.mode === "play") {
      setVirtualStart(restored.start);
      setVirtualShotNumber(restored.shotNumber);
      setVirtualStrokes(restored.strokes);
      setVirtualPenaltyStrokes(restored.penaltyStrokes);
      setVirtualAimDirectionDeg(0);
      setVirtualShotKindChoice(null);
      setVirtualShot(null);
      setVirtualComplete(false);
      setVirtualRoundEventId(null);
      setVirtualPuttAimDeg(0);
      setVirtualPuttPacePercent(100);
      setVirtualPuttNumber(restored.puttNumber);
      setVirtualPuttResult(null);
      setVirtualPuttEventId(null);
    } else {
      setLiveStart(restored.start);
      setLiveShotNumber(restored.shotNumber);
      setLiveStrokes(restored.strokes);
      setLivePenaltyStrokes(restored.penaltyStrokes);
      setLiveShot(null);
      setLiveComplete(false);
      setLiveRoundEventId(null);
    }
    loadStrategy(restored.physicalHoleNumber);
    setRoundSync({ status: "ready", error: null });
    return true;
  };

  useEffect(() => {
    if (readOnly) {
      activeRoundRef.current = null;
      return;
    }
    let mounted = true;
    const modeAtLoad = modeRef.current;
    void loadActiveCourseTwinRoundClient(manifest.course.id)
      .then((round) => {
        if (!mounted) return;
        if (!round) {
          setRoundSync({ status: "idle", error: null });
          return;
        }
        activeRoundRef.current = round;
        setActiveRound(round);
        setRecordings(round.playShots ?? []);
        previousDraw.current.clear();
        setRoundRules(round.rulesJson);
        setRoundHoleCount(round.holeCount === 9 ? 9 : 18);
        setRoundStartingHole(round.startingHole === 10 ? 10 : 1);
        if (
          modeRef.current === round.mode ||
          (!initialMode && !initialHoleNumber && modeRef.current === modeAtLoad)
        ) {
          modeRef.current = round.mode;
          setMode(round.mode);
          restorePersistedRoundHole(round);
        } else {
          // Explicit strategy/hole links take precedence; the round is ready when Play is selected.
          deferredResume.current = round.id;
          setRoundSync({ status: "ready", error: null });
        }
      })
      .catch((error) => {
        if (!mounted) return;
        setRoundSync({
          status: "error",
          error: error instanceof Error ? error.message : "Course Twin could not resume the round.",
        });
      });
    return () => {
      mounted = false;
    };
    // Resume is intentionally scoped to the published course identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest.course.id, readOnly]);

  useEffect(() => {
    const rejectedWrongHoleShot =
      roundSync.status === "error" && roundSync.error === "Shot is not on the current hole.";
    if (
      readOnly ||
      !activeRound ||
      activeRound.status !== "in_progress" ||
      activeRound.mode !== mode ||
      (activeRoundPhysicalHoleNumber === selectedHole.holeNumber &&
        deferredResume.current !== activeRound.id &&
        !rejectedWrongHoleShot)
    ) {
      return;
    }
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) restorePersistedRoundHole(activeRound);
    });
    return () => {
      cancelled = true;
    };
    // The canonical ledger must win whenever the golfer returns to its active Play/Live mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeRound?.currentHole,
    activeRound?.id,
    activeRound?.mode,
    activeRound?.status,
    activeRound?.version,
    activeRoundPhysicalHoleNumber,
    mode,
    readOnly,
    roundSync.error,
    roundSync.status,
    selectedHole.holeNumber,
  ]);

  const startPersistedRound = async (roundMode: "play" | "live") => {
    if (activeRound?.status === "in_progress") {
      setRoundSync({ status: "error", error: "Finish or abandon the active round first." });
      return;
    }
    setRoundSync({ status: "saving", error: null });
    try {
      const startingHole = roundHoleCount === 18 ? 1 : roundStartingHole;
      const rules =
        roundMode === "live" && roundRules.greenRule === "manual_putts"
          ? { ...roundRules, greenRule: "automatic_putts" as const }
          : roundRules;
      const round = await createCourseTwinRoundClient(manifest.course.id, {
        mode: roundMode,
        holeCount: roundHoleCount,
        startingHole,
        rules,
      });
      activeRoundRef.current = round;
      setActiveRound(round);
      setRecordings(round.playShots ?? []);
      previousDraw.current.clear();
      submittedRoundEventsRef.current.clear();
      failedFinishRef.current = null;
      if (roundMode === "play") setHudPanel("auto");
      else if (isCompactViewport) setHudPanel(null);
      setRoundSync({ status: "ready", error: null });
      setMode(roundMode);
      selectHole(startingHole);
    } catch (error) {
      setRoundSync({
        status: "error",
        error: error instanceof Error ? error.message : "Course Twin could not start the round.",
      });
    }
  };

  const finishPersistedHole = async (pending: PendingHoleSave) => {
    const current = activeRoundRef.current;
    if (
      !current ||
      current.id !== pending.roundId ||
      current.status !== "in_progress" ||
      roundSync.status === "saving"
    )
      return;
    // When a response is lost, reuse the original IDs. A retry of the
    // final round event must not submit the hole (or the shot) again.
    const savedHole = current.summary.scorecard.some(
      (h) => h.holeNumber === pending.payload.holeNumber,
    );
    if (!savedHole && current.currentHole !== pending.payload.holeNumber) return;
    try {
      const afterHole = savedHole
        ? current
        : await appendRoundEvent({
            type: "hole.completed",
            clientEventId: pending.holeEventId,
            payload: pending.payload,
          });
      if (!afterHole.summary.scorecard.some((h) => h.holeNumber === pending.payload.holeNumber)) {
        restorePersistedRoundHole(afterHole);
        return;
      }
      const roundFinished = afterHole.summary.scorecard.length === afterHole.holeCount;
      if (roundFinished) {
        const completed = await appendRoundEvent({
          type: "round.completed",
          clientEventId: pending.roundEventId,
          payload: {},
        });
        if (current.mode === "play") {
          setVirtualStrokes(pending.payload.strokes);
          setVirtualComplete(true);
        } else {
          setLiveStrokes(pending.payload.strokes);
          setLiveComplete(true);
        }
        activeRoundRef.current = completed;
        setActiveRound(completed);
      } else {
        selectHole(afterHole.currentHole);
      }
      setPlaying(false);
      failedFinishRef.current = null;
    } catch {
      // appendRoundEvent owns the golfer-facing error state.
      failedFinishRef.current = pending;
    }
  };

  const retryRoundSave = () => {
    if (roundSync.status !== "error") return;
    const pending = failedFinishRef.current;
    if (pending && pending.roundId === activeRoundRef.current?.id) {
      void finishPersistedHole(pending);
    } else {
      // Failed shot and putt requests release their own submission guards.
      setRoundRetryToken((value) => value + 1);
    }
    if (isCompactViewport) setHudPanel(null);
  };

  useEffect(() => {
    const completion = automaticGreenCompletion ?? manualGreenCompletion;
    const round = activeRoundRef.current;
    if (
      !completion ||
      !round ||
      mode !== round.mode ||
      roundSync.status !== "ready" ||
      activeRoundPhysicalHoleNumber !== selectedHole.holeNumber
    )
      return;
    const isPutt = "triggerPuttClientEventId" in completion;
    const eventId = isPutt
      ? completion.triggerPuttClientEventId
      : completion.triggerShotClientEventId;
    const watchingFinish = isPutt
      ? virtualPuttEventId === eventId && Boolean(virtualPuttResult)
      : round.mode === "play"
        ? virtualRoundEventId === eventId && Boolean(virtualShot)
        : liveRoundEventId === eventId && Boolean(liveShot);

    if (greenCompletionsRef.current.has(eventId) || (watchingFinish && (playing || playback < 1)))
      return;

    // Keep the last lie visible. Replaying the landing or switching view cancels
    // this pending advance, without adding a shot or changing the score.
    const timer = window.setTimeout(
      () => {
        if (activeRoundRef.current !== round || greenCompletionsRef.current.has(eventId)) return;
        greenCompletionsRef.current.add(eventId);
        void finishPersistedHole({
          roundId: round.id,
          holeEventId: crypto.randomUUID(),
          roundEventId: crypto.randomUUID(),
          payload: completion.payload,
        });
      },
      watchingFinish ? (isPutt ? 950 : 2400) : 0,
    );
    return () => window.clearTimeout(timer);
    // finishPersistedHole reads the latest round ref and the sync state checked above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeRoundPhysicalHoleNumber,
    selectedHole.holeNumber,
    mode,
    automaticGreenCompletion,
    manualGreenCompletion,
    liveRoundEventId,
    liveShot,
    playing,
    playback,
    roundRetryToken,
    roundSync.status,
    virtualRoundEventId,
    virtualShot,
    virtualPuttEventId,
    virtualPuttResult,
  ]);

  const takePersistedMulligan = async (roundMode: "play" | "live", shotClientEventId: string) => {
    const current = activeRoundRef.current;
    if (!current || current.mode !== roundMode || roundSync.status === "saving") return;
    try {
      await appendRoundEvent({
        type: "shot.mulligan",
        clientEventId: crypto.randomUUID(),
        payload: { shotClientEventId, reason: "Golfer selected mulligan" },
      });
      if (roundMode === "play") {
        setVirtualStrokes((value) => Math.max(0, value - 1));
        setVirtualShot(null);
        setVirtualRoundEventId(null);
      } else {
        setLiveStrokes((value) => Math.max(0, value - 1));
        setLiveShot(null);
        setLiveRoundEventId(null);
      }
      setPlaybackPosition(0);
      setPlaying(false);
      setCameraCommand(null);
    } catch {
      // appendRoundEvent owns the golfer-facing error state.
    }
  };

  const issueCameraCommand = (action: CameraControlAction) => {
    setFollowing(false);
    cameraCommandIdRef.current += 1;
    setCameraCommand({ id: cameraCommandIdRef.current, action });
  };

  const createRoom = async () => {
    setRoomState({ status: "loading", room: null, error: null });
    try {
      const response = await fetch(`/api/course-twins/${manifest.course.id}/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: roomCompetition ? "play" : "explore",
          maxPlayers: 4,
          spectatorLimit: 8,
          holeNumber,
          competition: roomCompetition,
          visibility: roomVisibility,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to start a group session.");
      setRoomState({ status: "ready", room: body, error: null });
      if (roomCompetition) {
        setRoundRules((current) => ({
          ...current,
          competition: true,
          mulligansAllowed: false,
          greenRule: "competition_gimmes",
        }));
      }
    } catch (error) {
      setRoomState({
        status: "error",
        room: null,
        error: error instanceof Error ? error.message : "Unable to start a group session.",
      });
    }
  };

  const joinRoom = async () => {
    setRoomState({ status: "loading", room: null, error: null });
    try {
      const response = await fetch("/api/course-twins/rooms/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: roomInviteCode, role: roomJoinRole }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to join that group session.");
      setRoomState({ status: "ready", room: body, error: null });
    } catch (error) {
      setRoomState({
        status: "error",
        room: null,
        error: error instanceof Error ? error.message : "Unable to join that group session.",
      });
    }
  };

  const joinPublicRoom = async (inviteCode: string) => {
    setRoomState({ status: "loading", room: null, error: null });
    try {
      const response = await fetch("/api/course-twins/rooms/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode, role: roomJoinRole }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to join that public room.");
      setRoomState({ status: "ready", room: body, error: null });
    } catch (error) {
      setRoomState({
        status: "error",
        room: null,
        error: error instanceof Error ? error.message : "Unable to join that public room.",
      });
    }
  };

  const loadPublicRooms = async () => {
    setPublicRoomsLoading(true);
    try {
      const response = await fetch(`/api/course-twins/${manifest.course.id}/rooms/public`, {
        cache: "no-store",
      });
      const body = (await response.json()) as { rooms?: PublicCourseTwinRoom[]; error?: string };
      if (!response.ok) throw new Error(body.error ?? "Public rooms could not be loaded.");
      setPublicRooms(body.rooms ?? []);
    } catch (error) {
      setRoomState({
        status: "error",
        room: null,
        error: error instanceof Error ? error.message : "Public rooms could not be loaded.",
      });
    } finally {
      setPublicRoomsLoading(false);
    }
  };

  const leaveRoom = async () => {
    const roomId = roomState.room?.id;
    setRoomState({ status: "loading", room: null, error: null });
    setRoomInviteCode("");

    if (!roomId) {
      setRoomState({ status: "idle", room: null, error: null });
      return;
    }

    try {
      const response = await fetch(`/api/course-twins/rooms/${roomId}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Unable to leave the group session.");
      setRoomState({ status: "idle", room: null, error: null });
    } catch (error) {
      setRoomState({
        status: "error",
        room: null,
        error: error instanceof Error ? error.message : "Unable to leave the group session.",
      });
    }
  };

  const playVirtualShot = () => {
    if (!virtualStrategyClub || roundSync.status !== "ready" || surfacePenalty(virtualLieSurface))
      return;
    if (activeRound && selectedHole.holeNumber !== activeRoundPhysicalHoleNumber) {
      restorePersistedRoundHole(activeRound);
      return;
    }
    const recording = drawCourseTwinShot(
      shotPool,
      previousDraw.current.get(virtualStrategyClub.clubId),
    );
    if (!recording) {
      // A saved stroke may have expired while the phone was asleep. Refresh
      // the controls before asking the golfer to play a different or scaled shot.
      setRecordings((current) => recentCourseTwinPlayShots(current));
      return;
    }
    previousDraw.current.set(virtualStrategyClub.clubId, recording.id);
    setHudPanel("auto");
    setVirtualRoundEventId(crypto.randomUUID());
    setFollowing(null);
    setSlowLanding(false);
    setVirtualShot(
      buildCourseTwinVirtualShot({
        recording,
        hole: selectedHole,
        start: virtualStart,
        club: virtualStrategyClub,
        aimOffsetYd: 0,
        aimDirectionDeg: virtualAimDirectionDeg,
        shotNumber: virtualShotNumber,
        lieSurface: virtualLieSurface,
        surfaceAt: classifySurface,
        requestedShotKind: virtualShotKind,
      }),
    );
    setVirtualStrokes((current) => current + 1);
    setPlaybackPosition(0);
    setPlaying(true);
    setCameraCommand(null);
  };

  const continueVirtualShot = () => {
    if (!virtualSimulation || roundSync.status !== "ready") return;
    const next = virtualSimulation.finalPosition;
    if (!virtualSimulation.penalty) setVirtualStart([next.x, 0, next.z]);
    setVirtualAimDirectionDeg(0);
    setCameraView("golfer");
    setVirtualShotNumber((current) => current + 1);
    setVirtualShotKindChoice(null);
    if (virtualSimulation.penalty) {
      setVirtualStrokes((current) => current + 1);
      setVirtualPenaltyStrokes((current) => current + 1);
    }
    setVirtualShot(null);
    setVirtualRoundEventId(null);
    setPlaybackPosition(0);
    setPlaying(false);
    setCameraCommand(null);
  };

  const playVirtualPutt = () => {
    if (!virtualPuttStart || !sampleTerrain || roundSync.status === "saving") return;
    const eventId = crypto.randomUUID();
    const result = simulateCourseTwinPutt(
      {
        start: {
          x: virtualPuttStart[0],
          y: sampleTerrain(virtualPuttStart[0], virtualPuttStart[2]),
          z: virtualPuttStart[2],
        },
        hole: {
          x: selectedHole.green[0],
          y: sampleTerrain(selectedHole.green[0], selectedHole.green[2]),
          z: selectedHole.green[2],
        },
        aimOffsetDeg: virtualPuttAimDeg,
        pacePercent: virtualPuttPacePercent,
      },
      { groundHeight: sampleTerrain, surfaceAt: classifySurface },
    );
    setHudPanel("auto");
    setVirtualPuttEventId(eventId);
    setFollowing(null);
    setSlowLanding(false);
    setVirtualPuttResult(result);
    setVirtualStrokes((current) => current + 1);
    setPlaybackPosition(0);
    setPlaying(true);
    setCameraView("golfer");
    setCameraCommand(null);
  };

  const continueVirtualPutt = () => {
    if (!virtualPuttResult || roundSync.status !== "ready") return;
    if (surfacePenalty(virtualPuttResult.finalSurface)) {
      setVirtualStrokes((current) => current + 1);
      setVirtualPenaltyStrokes((current) => current + 1);
    }
    setVirtualPuttNumber((current) => current + 1);
    setVirtualPuttAimDeg(0);
    setVirtualPuttPacePercent(100);
    setVirtualPuttResult(null);
    setVirtualPuttEventId(null);
    setPlaybackPosition(0);
    setPlaying(false);
    setCameraCommand(null);
  };

  const continueLiveShot = () => {
    if (!liveSimulation || roundSync.status !== "ready") return;
    const next = liveSimulation.finalPosition;
    if (!liveSimulation.penalty) setLiveStart([next.x, 0, next.z]);
    setLiveShotNumber((current) => current + 1);
    if (liveSimulation.penalty) {
      setLiveStrokes((current) => current + 1);
      setLivePenaltyStrokes((current) => current + 1);
    }
    setLiveShot(null);
    setLiveRoundEventId(null);
    setPlaybackPosition(0);
    setPlaying(false);
    setCameraCommand(null);
  };

  // Fit the camera to the space between real controls, including safe-area padding.
  // A tray resize (for example when the bag arrives) only changes the projection once.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const canvas = stage?.querySelector<HTMLElement>("[data-course-twin-canvas]");
    if (!stage || !canvas) return;
    const tray = stage.querySelector<HTMLElement>("[data-course-twin-action-tray]");
    const heading = stage.querySelector<HTMLElement>(
      followBall ? "[data-course-twin-top-bar]" : "[data-course-twin-hole-bar]",
    );
    const measure = () => {
      const bounds = canvas.getBoundingClientRect();
      const { width, height } = bounds;
      if (!width || !height) return;
      const landscape = isCompactViewport && width > height && height <= 500;
      const trayHeight = tray ? bounds.bottom - tray.getBoundingClientRect().top : 0;
      const headerHeight = heading ? heading.getBoundingClientRect().bottom - bounds.top : 0;
      const skyline = cameraView === "broadcast" ? Math.min(90, height * 0.1) : 0;
      const next = {
        width,
        height,
        top: presentation
          ? 44 + skyline
          : isCompactViewport
            ? followBall
              ? headerHeight + 12
              : Math.min(
                  height * 0.34,
                  landscape ? 70 + skyline * 0.45 : headerHeight + 42 + skyline,
                )
            : 116 + skyline,
        bottom: presentation
          ? 28
          : isCompactViewport
            ? Math.min(height * 0.5, trayHeight + (followBall ? 13 : 26))
            : 112,
        left:
          !presentation && !isCompactViewport && (mode === "strategy" || mode === "replay")
            ? Math.min(337, width * 0.33)
            : 26,
        right: presentation || (followBall && isCompactViewport) ? 26 : 68,
      };
      setFrame((previous) =>
        previous &&
        (Object.keys(next) as (keyof CourseTwinFrame)[]).every((key) => previous[key] === next[key])
          ? previous
          : next,
      );
    };
    const observer = new ResizeObserver(measure);
    for (const element of [canvas, tray, heading]) if (element) observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [isCompactViewport, mode, presentation, cameraView, followBall]);

  // Scorecard tees and the playable tee can be different. Show the live
  // distance while addressing a shot and retain the card in hole selection.
  const addressedDistance =
    roundLocksHole && liningUp
      ? puttingFrom
        ? (
            Math.hypot(
              selectedHole.green[0] - puttingFrom[0],
              selectedHole.green[2] - puttingFrom[2],
            ) / 0.3048
          ).toFixed(1) + " ft"
        : virtualRemainingYd.toFixed(virtualRemainingYd < 10 ? 1 : 0) + " yd"
      : null;
  const mobileHoleStatus = (() => {
    if (mode === "play") {
      if (activeRound?.mode !== "play" || activeRound.status !== "in_progress") {
        return "Modelled My Bag round";
      }
      if (manualPuttingVisible && !virtualShot && virtualPuttStart) {
        const start = virtualPuttReplay?.shot.start ?? virtualPuttStart;
        const puttDistanceFt =
          Math.hypot(selectedHole.green[0] - start[0], selectedHole.green[2] - start[2]) * 3.280_84;
        if (addressedDistance) return `Putt ${virtualPuttNumber} · Green · Modelled`;
        return `Putt ${virtualPuttNumber} · ${puttDistanceFt < 10 ? puttDistanceFt.toFixed(1) : puttDistanceFt.toFixed(0)} ft · Modelled`;
      }
      if (virtualShot) {
        return `${virtualShot.sampled.scaled ? "Scaled · " : ""}${shortClubName(virtualShot.shot.clubType)} · ${virtualShot.sampled.carryYd.toFixed(0)} yd · ${formatSavedSwing(virtualShot.sampled)}`;
      }
      if (!recordings.length) return "No swings in the last 3 months";
      if (strategyState.status === "ready" && shotSource === "unavailable")
        return Math.round(virtualRemainingYd) <= 100
          ? "No recent swing · Try another shot type"
          : "No recent swing · Choose another club";
      return `Shot ${virtualShotNumber + virtualPenaltyStrokes} · ${courseTwinGroundPositionsCoincide({ x: virtualStart[0], z: virtualStart[2] }, selectedHole.tee) ? "Tee" : formatSurface(virtualLieSurface)} · ${formatMobileAim(virtualAimDirectionDeg)} · ${shotSource === "scaled" ? "Scaled swing" : "Saved swing"}`;
    }
    if (mode === "replay")
      return selectedShot ? "Measured launch · reconstructed flight" : "Round replay";
    if (mode === "strategy")
      return placingPlanTee
        ? "Tap the ground to set your tee"
        : [
            hasMappedSurfaces ? "Mapped surfaces" : "Estimated outline",
            planAimPoint && strategyClub
              ? `Aim ${formatMobileAim(planAimAngle)}`
              : "Tap course to aim",
          ].join(" · ");
    if (mode === "live") return "Measured launch · reconstructed placement";
    if (mode === "explore") return "Mapped terrain · touch controls";
    return "Mapped course view";
  })();

  const nudgePlanAim = (degrees: number) => {
    if (!baseStrategyClub) return;
    setPlanAim({
      hole: selectedHole.holeNumber,
      point: nudgeCourseTwinAim(planHole, baseStrategyClub, planAimPoint, degrees),
    });
  };

  const planAimControls = (
    <div className={mobileStyles.planAim} data-plan-aim-controls>
      <button type="button" aria-label="Aim two degrees left" onClick={() => nudgePlanAim(-2)}>
        <ChevronLeft aria-hidden /> 2°
      </button>
      <button type="button" aria-label="Reset aim" onClick={() => setPlanAim(null)}>
        <Crosshair aria-hidden />{" "}
        {planAimPoint ? "Reset aim" : formatStrategyTarget(baseStrategyClub?.aimOffsetYd ?? 0)}
      </button>
      <button type="button" aria-label="Aim two degrees right" onClick={() => nudgePlanAim(2)}>
        2° <ChevronRight aria-hidden />
      </button>
    </div>
  );
  const planTeeControls = (
    <div className="mb-2" data-plan-tee-controls>
      <label className="block text-xs">
        Starting tee
        <select
          aria-label="Starting tee"
          className="mt-1 min-h-11 w-full rounded-lg bg-[#203c2e] p-2 text-sm"
          value={chosenPlanTee?.id ?? "reference"}
          onChange={(event) => {
            const option = planTeeOptions.find((t) => t.id === event.target.value);
            selectPlanTee(event.target.value, option?.point);
          }}
        >
          <option value="reference">Reference tee</option>
          {planTeeOptions.map((tee) => (
            <option key={tee.id} value={tee.id}>
              {tee.label}
            </option>
          ))}
          {chosenPlanTee?.id === "custom" ? (
            <option value="custom">Your tee position</option>
          ) : null}
        </select>
      </label>
      <p className="mt-1 text-[10px] text-white/60">{teeSaveStatus}</p>
      <button
        type="button"
        aria-pressed={placingPlanTee}
        className="mt-1 min-h-11 text-sm font-semibold underline"
        onClick={() => {
          setPlacingPlanTee((value) => !value);
          closeHudPanel();
        }}
      >
        {placingPlanTee ? "Cancel tee placement" : "Set tee on course"}
      </button>
      <p className="mt-1 text-xs text-white/70">
        {placingPlanTee
          ? "Tap the ground at your tee to set the shot start."
          : `${Math.round(Math.hypot(planHole.green[0] - planHole.tee[0], planHole.green[2] - planHole.tee[2]) / 0.9144)} yd direct to pin · tee colours unverified`}
      </p>
    </div>
  );
  const roundPlayback =
    activeSimulation &&
    (mode === "play" || mode === "live") &&
    activeRound?.status === "in_progress" &&
    activeRound.mode === mode ? (
      <RoundPlaybackControls
        simulation={activeSimulation}
        hole={selectedHole}
        playing={playing}
        slow={slowLanding}
        finished={playback >= 1}
        sync={roundSync.status}
        autoPutts={automaticGreenCompletion?.payload.putts ?? null}
        puttHoled={mode === "play" && Boolean(virtualPuttResult?.holed)}
        live={mode === "live"}
        onToggle={togglePlayback}
        onSkip={finishPlayback}
        onReview={watchLanding}
        onNext={() => {
          if (mode === "live") continueLiveShot();
          else if (virtualPuttResult) continueVirtualPutt();
          else continueVirtualShot();
          setHudPanel(mode === "play" ? "auto" : !isCompactViewport ? "analysis" : null);
        }}
        onRetry={retryRoundSave}
      />
    ) : null;
  // Use the same capability check as the round API before offering setup.
  // A change to the published map must not hide an existing round's controls.
  const unavailableRound =
    (mode === "play" || mode === "live") &&
    !manifest.supportedModes.includes(mode) &&
    !(activeRound?.mode === mode && activeRound.status === "in_progress");
  const roundNotice = unavailableRound ? (
    <MobileSummaryTray
      title={mode === "play" ? "My Bag unavailable" : "Live rounds unavailable"}
      detail={
        manifest.quality.grade === "C"
          ? "This map is for planning and replays."
          : "This map doesn’t support this round."
      }
      evidence=""
      actionLabel={manifest.supportedModes.includes("strategy") ? "Open Plan" : undefined}
      onAction={() => activateRuntimeMode("strategy")}
    />
  ) : null;
  const mobileActionContent: ReactNode =
    roundPlayback ??
    roundNotice ??
    (mode === "play" ? (
      activeRound?.mode === "play" && activeRound.status === "in_progress" ? (
        manualPuttingVisible && !virtualShot && virtualPuttStart ? (
          <MobilePuttingControls
            greenRead={greenRead}
            hole={selectedHole}
            start={virtualPuttStart}
            puttNumber={virtualPuttNumber}
            aimOffsetDeg={virtualPuttAimDeg}
            pacePercent={virtualPuttPacePercent}
            sync={roundSync.status}
            verified={manifest.quality.grade === "A" && manifest.quality.verified}
            onAimChange={setVirtualPuttAimDeg}
            onPaceChange={setVirtualPuttPacePercent}
            onPlay={playVirtualPutt}
          />
        ) : (
          <MobileVirtualRoundControls
            state={strategyState}
            selectedClub={virtualStrategyClub}
            availableClubs={virtualClubOptions}
            shotSource={shotSource}
            shotKind={virtualShotKind}
            shotKindOptions={virtualShotKindOptions}
            onShotKindChange={(kind) => {
              setVirtualShotKindChoice(kind);
              setVirtualAimDirectionDeg(0);
            }}
            onSelectClub={setStrategyClubId}
            aimDirectionDeg={virtualAimDirectionDeg}
            onAimDirectionChange={setVirtualAimDirectionDeg}
            shotNumber={virtualShotNumber}
            strokes={virtualStrokes}
            remainingYd={virtualRemainingYd}
            sync={roundSync.status}
            onPlay={playVirtualShot}
            onOpenDetails={() => toggleHudPanel("analysis")}
          />
        )
      ) : (
        <MobileSummaryTray
          title={activeRound?.status === "complete" ? "Round complete" : "My Bag round"}
          detail="Your swings from the last 3 months."
          evidence="Newer swings are more likely."
          actionLabel="Set up round"
          onAction={() => toggleHudPanel("analysis")}
        />
      )
    ) : mode === "replay" ? (
      <MobileReplayControls
        simulation={activeSimulation}
        shot={selectedShot}
        shots={holeShots}
        onWatchLanding={
          activeSimulation &&
          activeSimulation.flightTimeS > 0 &&
          activeSimulation.totalTimeS > activeSimulation.flightTimeS
            ? watchLanding
            : null
        }
        slowLanding={slowLanding}
        shotIndex={shotIndex}
        onSelectShot={selectReplayShot}
        onSeek={(fraction) => {
          setPlaying(false);
          setPlaybackPosition(fraction);
        }}
        playing={playing}
        playback={playback}
        onToggle={togglePlayback}
        onOpenDetails={() => toggleHudPanel("analysis")}
      />
    ) : mode === "strategy" ? (
      <MobileStrategyControls
        aimControls={planAimControls}
        mapped={hasMappedSurfaces}
        placingTee={placingPlanTee}
        onCancelTee={() => setPlacingPlanTee(false)}
        state={strategyState}
        selectedClub={strategyClub}
        onSelectClub={setStrategyClubId}
        onOpenDetails={() => toggleHudPanel("analysis")}
      />
    ) : mode === "live" ? (
      <MobileLiveControls
        bridge={bridgeState}
        pairingCode={pairingCode}
        strategy={strategyState}
        selectedClub={strategyClub}
        roundActive={activeRound?.mode === "live" && activeRound.status === "in_progress"}
        onPairingCodeChange={setPairingCode}
        onDetect={detectBridge}
        onPair={pairBridge}
        onSelectClub={setStrategyClubId}
        onOpenDetails={() => toggleHudPanel("analysis")}
      />
    ) : mode === "explore" ? (
      <MobileExploreControls transport={exploreTransport} onTransportChange={setExploreTransport} />
    ) : (
      <MobileSummaryTray
        title="Course flyover"
        detail="Drag to orbit. Pinch to zoom."
        evidence="Scenery is approximate."
      />
    ));

  const canFly = Boolean(
    worldReady &&
    terrainSamples &&
    sampleTerrain &&
    !mobileContextLost &&
    !playing &&
    !hudPanel &&
    (mode === "strategy" || mode === "replay" || mode === "flyover"),
  );
  const toggleLight = () => setGolden((value) => !value);
  const hudStrategyClub =
    mode === "play"
      ? virtualStrategyClub
      : mode === "strategy" || mode === "live"
        ? strategyClub
        : null;
  const hudClub =
    puttingFrom || virtualPuttReplay
      ? "Putter"
      : mode === "replay"
        ? (selectedShot?.clubType ?? "—")
        : (hudStrategyClub?.clubType ?? "—");
  const hudCarryYd =
    puttingFrom || virtualPuttReplay
      ? null
      : mode === "replay"
        ? (selectedShot?.metrics.carryYd.value ?? null)
        : mode === "play" && virtualShot
          ? virtualShot.sampled.carryYd
          : (hudStrategyClub?.carryMedianYd ?? null);
  const canSwitchView = mode !== "explore";
  const cameraOptions = [
    { view: "broadcast", label: "Broadcast", icon: Video },
    { view: "aerial", label: "Aerial", icon: MapIcon },
    { view: "golfer", label: "Golfer", icon: Mountain },
  ] as const;
  const canOpenMap =
    roundSync.status !== "saving" && !virtualShot && !liveShot && !virtualPuttResult;
  const openMap = () => {
    if (canOpenMap)
      window.location.assign(
        courseTwin2dUrl(window.location.href, selectedHole.holeNumber, mode, selectedShot?.id),
      );
  };
  const rendererError =
    terrainError ||
    (!terrainAsset || !manifest.terrain.imagery ? "No 3D terrain for this course." : null);
  const hudCurrent =
    mode === "replay"
      ? selectedShot
        ? `Shot ${selectedShot.holeShotNumber ?? shotIndex + 1} · measured replay`
        : "No measured replay on this hole"
      : mode === "play"
        ? puttingFrom || virtualPuttReplay
          ? mobileHoleStatus
          : virtualShot
            ? `${virtualShot.sampled.scaled ? "Scaled from" : "Saved shot"} · ${formatSavedSwing(virtualShot.sampled)}`
            : `Shot ${virtualShotNumber + virtualPenaltyStrokes} · ${formatMobileAim(virtualAimDirectionDeg)}`
        : mode !== "strategy"
          ? mobileHoleStatus
          : strategyClub
            ? hasMappedSurfaces
              ? `${formatProbability(strategyClub.probabilities.fairway)} fairway · ${formatProbability(strategyClub.probabilities.green)} green · ${strategyClub.averageRemainingYd.toFixed(0)} yd leave`
              : `Estimated outline · ${strategyClub.averageRemainingYd.toFixed(0)} yd modelled leave`
            : strategyState.status === "loading"
              ? "Building your personal strategy…"
              : "Personal strategy unavailable";

  return (
    <PlaybackProgressContext.Provider value={playbackProgressContext}>
      <div
        data-mobile-preserve-dark
        ref={stageRef}
        data-course-twin-stage
        data-scenery={presentation || undefined}
        data-flyover={tour ? true : undefined}
        data-light={golden ? "golden" : "daylight"}
        data-panel-open={hudPanel || undefined}
        data-camera={cameraView}
        data-following-ball={followBall || undefined}
        data-course-twin-render-quality={renderQuality}
        className={cn(
          mobileStyles.stage,
          "relative grid min-h-[calc(100dvh-5rem)] bg-[#07150e] text-white xl:h-full xl:min-h-0 xl:overflow-hidden",
        )}
      >
        {(() => {
          const controls = (
            <aside
              data-course-twin-hud
              className="w-full text-white [&_button]:min-h-11 [&_button]:min-w-11"
            >
              <div
                data-course-twin-primary-controls
                aria-label="Course Twin settings"
                className={cn(hudPanel === "course" ? "block" : "hidden", "w-full px-4 pb-6")}
              >
                <div className="relative space-y-1 xl:pr-9">
                  <button
                    type="button"
                    className="absolute right-0 top-0 grid size-11 place-items-center rounded-full border border-white/10 bg-white/5 text-white/65 transition hover:bg-white/10 hover:text-white lg:size-8"
                    aria-label="Close course controls"
                    onClick={closeHudPanel}
                  >
                    <X className="size-4" />
                  </button>
                  <Badge className="border border-emerald-300/30 bg-emerald-300/10 text-emerald-100 hover:bg-emerald-300/10">
                    Grade {manifest.quality.grade} ·{" "}
                    {manifest.terrain.resolutionM == null
                      ? "Terrain resolution not recorded"
                      : `${manifest.terrain.resolutionM.toFixed(1)} m terrain`}
                  </Badge>
                  <h1 className="break-words pt-2 text-2xl font-semibold tracking-tight xl:text-lg">
                    {manifest.course.name}
                  </h1>
                  <p className="text-sm leading-6 text-emerald-100/70 xl:text-xs xl:leading-4">
                    {manifest.terrain.kind === "lidar_dtm"
                      ? "Mapped holes over LiDAR terrain and aerial reference imagery."
                      : manifest.terrain.kind === "global_dem"
                        ? "Mapped holes over global elevation data and aerial reference imagery."
                        : "Prototype course geometry; elevation detail is not surveyed."}{" "}
                    {manifest.quality.verified
                      ? "Putting contours are backed by reviewed high-resolution green surveys."
                      : "Green contours remain unverified for putting."}
                  </p>
                </div>
                <div className={mobileStyles.displayChoice}>
                  <span>{renderQuality === "high" ? "Detailed 3D" : "Balanced 3D"}</span>
                  <button type="button" disabled={!canOpenMap} onClick={openMap}>
                    Use 2D · save power
                  </button>
                  {!canOpenMap ? (
                    <p>Finish and save the current shot before changing display.</p>
                  ) : null}
                </div>

                <div
                  className={cn(
                    "mt-5 grid gap-1.5 rounded-xl border border-white/10 bg-white/5 p-1 xl:mt-3",
                    readOnly ? "grid-cols-2" : "grid-cols-3",
                  )}
                >
                  <ModeButton
                    active={mode === "flyover"}
                    onClick={() => activateRuntimeMode("flyover")}
                  >
                    Flyover
                  </ModeButton>
                  <ModeButton
                    active={mode === "replay"}
                    disabled={!replay?.shots.length}
                    onClick={() => activateRuntimeMode("replay")}
                  >
                    Replay
                  </ModeButton>
                  {!readOnly ? (
                    <>
                      <ModeButton
                        active={mode === "strategy"}
                        onClick={() => activateRuntimeMode("strategy")}
                      >
                        Strategy
                      </ModeButton>
                      <ModeButton
                        active={mode === "play"}
                        onClick={() => activateRuntimeMode("play")}
                      >
                        Play
                      </ModeButton>
                      <ModeButton
                        active={mode === "live"}
                        onClick={() => activateRuntimeMode("live")}
                      >
                        Live
                      </ModeButton>
                      <ModeButton
                        active={mode === "explore"}
                        onClick={() => activateRuntimeMode("explore")}
                      >
                        Explore
                      </ModeButton>
                    </>
                  ) : null}
                </div>

                {mode === "explore" ? (
                  <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/5 p-1">
                    <ModeButton
                      active={exploreTransport === "walk"}
                      onClick={() => setExploreTransport("walk")}
                    >
                      <span className="inline-flex items-center justify-center gap-1.5">
                        <Footprints className="size-4" /> Walk
                      </span>
                    </ModeButton>
                    <ModeButton
                      active={exploreTransport === "cart"}
                      onClick={() => setExploreTransport("cart")}
                    >
                      <span className="inline-flex items-center justify-center gap-1.5">
                        <CarFront className="size-4" /> Cart
                      </span>
                    </ModeButton>
                  </div>
                ) : (
                  <CourseTwinViewOptions
                    key={`${selectedHole.holeNumber}:${cameraView}`}
                    holes={manifest.holes}
                    selectedHole={selectedHole.holeNumber}
                    camera={cameraView}
                    locked={roundLocksHole}
                    onApply={(hole, camera) => {
                      if (!roundLocksHole && hole !== selectedHole.holeNumber) selectHole(hole);
                      setFollowing(false);
                      setCameraView(camera);
                      setCameraCommand(null);
                      closeHudPanel();
                    }}
                    onResetCamera={() => issueCameraCommand("reset")}
                  />
                )}

                {mode === "explore" ? (
                  <>
                    <div className="mt-2 rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-5 text-emerald-100/65">
                      {exploreTransport === "walk"
                        ? "Walk the mapped terrain with W/S, strafe with A/D and turn with the arrow keys."
                        : "Drive the course with W/S and steer with A/D or the arrow keys. Hold Shift for a faster cart pace."}
                    </div>
                    <div className="mt-2 rounded-xl border border-white/10 bg-white/5 p-3">
                      <div className="flex items-center gap-2">
                        <Users className="size-4 text-emerald-200" />
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/70">
                          Group session
                        </p>
                      </div>
                      {roomState.status === "ready" && roomState.room ? (
                        <div className="mt-3 space-y-3">
                          <div className="flex items-center justify-between rounded-lg bg-black/20 px-3 py-2">
                            <div>
                              <p className="text-[11px] text-emerald-100/50">Invite code</p>
                              <p className="font-mono text-base font-semibold tracking-[0.18em]">
                                {roomState.room.inviteCode}
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="!border-white/15 !bg-transparent !text-white hover:!bg-white/10"
                              aria-label="Copy group invite code"
                              onClick={() => {
                                void navigator.clipboard.writeText(
                                  roomState.room?.inviteCode ?? "",
                                );
                                setRoomCodeCopied(true);
                                window.setTimeout(() => setRoomCodeCopied(false), 1_500);
                              }}
                            >
                              <Copy className="size-4" />
                            </Button>
                          </div>
                          <p className="text-xs text-emerald-100/65">
                            {roomCodeCopied
                              ? "Invite code copied."
                              : `${roomState.room.members.filter((member) => member.role !== "spectator").length} golfer(s) · ${roomState.room.members.filter((member) => member.role === "spectator").length} spectator(s) connected.`}
                          </p>
                          <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2 text-xs text-emerald-100/65">
                            <p className="font-semibold text-emerald-100">
                              {roomState.room.competition
                                ? "Verified competition room"
                                : "Shared practice room"}
                            </p>
                            <p className="mt-1">
                              {roomState.room.visibility === "public"
                                ? "Public lobby"
                                : "Private invite"}{" "}
                              · You joined as {roomState.room.currentRole} ·{" "}
                              {roomState.room.sharedEventCount} verified{" "}
                              {roomState.room.sharedEventCount === 1 ? "event" : "events"}
                            </p>
                            {roomState.room.finalEventHash ? (
                              <p className="mt-1 font-mono text-[10px] text-emerald-200/70">
                                Locked {roomState.room.finalEventHash.slice(0, 12)}…
                              </p>
                            ) : roomState.room.latestSharedEvent ? (
                              <p className="mt-1 text-[11px] text-emerald-200/70">
                                Latest:{" "}
                                {roomState.room.latestSharedEvent.eventType.replaceAll(".", " ")}
                              </p>
                            ) : null}
                          </div>
                          <div className="space-y-1.5">
                            {roomState.room.members.map((member) => (
                              <div
                                key={member.userId}
                                className="flex items-center justify-between text-xs text-emerald-100/75"
                              >
                                <span>
                                  {member.displayName}
                                  <span className="ml-1 text-emerald-100/40">· {member.role}</span>
                                </span>
                                <span>
                                  Hole {member.holeNumber} · {member.transport}
                                </span>
                              </div>
                            ))}
                          </div>
                          <CourseTwinComms
                            roomId={roomState.room.id}
                            currentUserId={roomState.room.currentUserId}
                            members={roomState.room.members}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full !border-white/15 !bg-transparent !text-white hover:!bg-white/10"
                            onClick={leaveRoom}
                          >
                            <LogOut className="mr-2 size-4" /> Leave group
                          </Button>
                        </div>
                      ) : (
                        <div className="mt-3 space-y-2">
                          <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/15 p-1">
                            {([false, true] as const).map((competition) => (
                              <button
                                key={String(competition)}
                                type="button"
                                className={cn(
                                  "rounded-md px-2 py-1.5 text-xs font-semibold",
                                  roomCompetition === competition
                                    ? "bg-[#e7ff6a] text-[#102217]"
                                    : "text-emerald-100/60",
                                )}
                                onClick={() => setRoomCompetition(competition)}
                              >
                                {competition ? "Competition" : "Practice"}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/15 p-1">
                            {(["private", "public"] as const).map((visibility) => (
                              <button
                                key={visibility}
                                type="button"
                                className={cn(
                                  "rounded-md px-2 py-1.5 text-xs font-semibold capitalize",
                                  roomVisibility === visibility
                                    ? "bg-white/15 text-white"
                                    : "text-emerald-100/55",
                                )}
                                onClick={() => setRoomVisibility(visibility)}
                              >
                                {visibility === "private" ? "Invite only" : "Public lobby"}
                              </button>
                            ))}
                          </div>
                          <Button
                            type="button"
                            className="w-full bg-emerald-300 text-[#092013] hover:bg-emerald-200"
                            disabled={roomState.status === "loading"}
                            onClick={createRoom}
                          >
                            Start group session
                          </Button>
                          <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/15 p-1">
                            {(["player", "spectator"] as const).map((role) => (
                              <button
                                key={role}
                                type="button"
                                className={cn(
                                  "rounded-md px-2 py-1.5 text-xs font-semibold",
                                  roomJoinRole === role
                                    ? "bg-white/15 text-white"
                                    : "text-emerald-100/55",
                                )}
                                onClick={() => setRoomJoinRole(role)}
                              >
                                Join as {role}
                              </button>
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <input
                              value={roomInviteCode}
                              onChange={(event) =>
                                setRoomInviteCode(event.target.value.toUpperCase())
                              }
                              maxLength={12}
                              placeholder="Invite code"
                              aria-label="Group invite code"
                              className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/20 px-3 text-sm uppercase tracking-[0.12em] text-white outline-none placeholder:normal-case placeholder:tracking-normal placeholder:text-white/35 focus:border-emerald-300"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              className="!border-white/15 !bg-transparent !text-white hover:!bg-white/10"
                              disabled={roomState.status === "loading" || roomInviteCode.length < 6}
                              onClick={joinRoom}
                            >
                              Join
                            </Button>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full !border-white/15 !bg-transparent !text-white hover:!bg-white/10"
                            disabled={publicRoomsLoading}
                            onClick={() => void loadPublicRooms()}
                          >
                            {publicRoomsLoading ? "Finding public rooms…" : "Browse public rooms"}
                          </Button>
                          {publicRooms.length ? (
                            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-white/10 bg-black/15 p-2">
                              {publicRooms.map((room) => (
                                <button
                                  key={room.id}
                                  type="button"
                                  disabled={!room.canJoin}
                                  onClick={() => void joinPublicRoom(room.inviteCode)}
                                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs text-emerald-100/75 hover:bg-white/10 disabled:opacity-40"
                                >
                                  <span>
                                    <span className="block font-semibold text-emerald-100">
                                      {room.hostName}
                                    </span>
                                    Hole {room.holeNumber} ·{" "}
                                    {room.competition ? "competition" : room.mode}
                                  </span>
                                  <span>
                                    {room.memberCount}/{room.maxPlayers}
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : null}
                          {roomState.status === "error" ? (
                            <p className="text-xs text-amber-200">{roomState.error}</p>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="mt-2 rounded-xl border border-white/10 bg-white/5 p-2">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/60">
                        Camera controls
                      </p>
                      <p className="text-[11px] text-emerald-100/45">
                        Drag to orbit · scroll to zoom
                      </p>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      <CameraControlButton
                        label="Orbit camera left"
                        onClick={() => issueCameraCommand("orbit-left")}
                      >
                        <ChevronLeft className="size-4" />
                      </CameraControlButton>
                      <CameraControlButton
                        label="Zoom camera in"
                        onClick={() => issueCameraCommand("zoom-in")}
                      >
                        <ZoomIn className="size-4" />
                      </CameraControlButton>
                      <CameraControlButton
                        label={
                          mode === "replay"
                            ? "Reset camera to selected shot"
                            : "Reset camera to tee"
                        }
                        onClick={() => issueCameraCommand("reset")}
                      >
                        <LocateFixed className="size-4" />
                      </CameraControlButton>
                      <CameraControlButton
                        label="Zoom camera out"
                        onClick={() => issueCameraCommand("zoom-out")}
                      >
                        <ZoomOut className="size-4" />
                      </CameraControlButton>
                      <CameraControlButton
                        label="Orbit camera right"
                        onClick={() => issueCameraCommand("orbit-right")}
                      >
                        <ChevronRight className="size-4" />
                      </CameraControlButton>
                    </div>
                  </div>
                )}

                <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4 xl:mt-2 xl:p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/60">
                        Viewing
                      </p>
                      <p className="mt-1 text-xl font-semibold">Hole {selectedHole.holeNumber}</p>
                      <p className="text-sm text-emerald-100/60">
                        {roundLocksHole && activeRound.currentHole !== activeRoundPhysicalHoleNumber
                          ? `Round hole ${activeRound.currentHole} · mapped hole ${selectedHole.holeNumber} · Par ${selectedHole.par} · ${selectedHole.yards} yd`
                          : `Par ${selectedHole.par} · ${selectedHole.yards} yd`}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="!border-white/15 !bg-transparent !text-white hover:!bg-white/10 hover:!text-white"
                        disabled={roundLocksHole || selectedHoleIndex <= 0}
                        onClick={() => selectHole(manifest.holes[selectedHoleIndex - 1].holeNumber)}
                        aria-label="Previous hole"
                      >
                        <ChevronLeft className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="!border-white/15 !bg-transparent !text-white hover:!bg-white/10 hover:!text-white"
                        disabled={roundLocksHole || selectedHoleIndex >= manifest.holes.length - 1}
                        onClick={() => selectHole(manifest.holes[selectedHoleIndex + 1].holeNumber)}
                        aria-label="Next hole"
                      >
                        <ChevronRight className="size-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-6 gap-1.5 xl:mt-3 xl:gap-1">
                    {manifest.holes.map((hole) => (
                      <button
                        key={hole.holeNumber}
                        type="button"
                        className={cn(
                          "min-h-10 rounded-lg border text-sm font-semibold transition-colors xl:min-h-8 xl:text-xs",
                          hole.holeNumber === selectedHole.holeNumber
                            ? "border-emerald-300 bg-emerald-300 text-[#092013]"
                            : "border-white/10 bg-white/5 text-white hover:bg-white/10",
                        )}
                        disabled={
                          roundLocksHole && hole.holeNumber !== activeRoundPhysicalHoleNumber
                        }
                        onClick={() => selectHole(hole.holeNumber)}
                      >
                        {hole.holeNumber}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div
                data-course-twin-shot-controls
                aria-label={mode === "replay" ? "Replay selection" : "Advanced controls"}
                className={cn(
                  hudPanel === "analysis" ? "block" : "hidden",
                  "w-full px-4 pb-6",
                  mode === "play" && "pt-3",
                )}
              >
                <div className="mb-1 flex items-center justify-between px-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-100/45">
                    {mode === "replay"
                      ? "Shot detail"
                      : mode === "strategy"
                        ? "Model detail"
                        : mode === "play"
                          ? "Shot controls"
                          : mode === "live"
                            ? "Live controls"
                            : "Course detail"}
                  </p>
                  <button
                    type="button"
                    className="grid size-11 place-items-center rounded-full border border-white/10 bg-white/5 text-white/65 transition hover:bg-white/10 hover:text-white lg:size-8"
                    aria-label="Close analysis controls"
                    onClick={closeHudPanel}
                  >
                    <X className="size-4" />
                  </button>
                </div>
                {mode === "replay" ? (
                  <ReplayControls
                    replay={replay}
                    shots={holeShots}
                    selectedShot={selectedShot}
                    shotIndex={shotIndex}
                    playing={playing}
                    simulation={selectedSimulation}
                    onSelectShot={selectReplayShot}
                    onToggle={togglePlayback}
                    onReset={() => {
                      setPlaying(false);
                      setPlaybackPosition(0);
                    }}
                  />
                ) : mode === "strategy" ? (
                  <>
                    {!readOnly ? planTeeControls : null}
                    <StrategyControls
                      mapped={hasMappedSurfaces}
                      aim={
                        planAimPoint
                          ? formatMobileAim(planAimAngle)
                          : formatStrategyTarget(baseStrategyClub?.aimOffsetYd ?? 0)
                      }
                      state={strategyState}
                      selectedClub={strategyClub}
                      onSelectClub={setStrategyClubId}
                      onRetry={() => loadStrategy(selectedHole.holeNumber)}
                    />
                  </>
                ) : roundNotice ? (
                  roundNotice
                ) : mode === "play" ? (
                  <>
                    {activeRound?.mode === "play" && activeRound.status === "in_progress" ? (
                      manualPuttingVisible && !virtualShot && virtualPuttStart ? (
                        <ManualPuttingControls
                          greenRead={greenRead}
                          hole={selectedHole}
                          start={virtualPuttStart}
                          puttNumber={virtualPuttNumber}
                          strokes={virtualStrokes}
                          aimOffsetDeg={virtualPuttAimDeg}
                          pacePercent={virtualPuttPacePercent}
                          result={virtualPuttResult}
                          playback={playback}
                          sync={roundSync}
                          verified={manifest.quality.grade === "A" && manifest.quality.verified}
                          onAimChange={setVirtualPuttAimDeg}
                          onPaceChange={setVirtualPuttPacePercent}
                          onPlay={playVirtualPutt}
                          onContinue={continueVirtualPutt}
                          onRetry={retryRoundSave}
                        />
                      ) : (
                        <VirtualRoundControls
                          state={strategyState}
                          hole={selectedHole}
                          selectedClub={virtualStrategyClub}
                          availableClubs={virtualClubOptions}
                          shotSource={shotSource}
                          lieSurface={virtualLieSurface}
                          shotKind={virtualShotKind}
                          shotKindOptions={virtualShotKindOptions}
                          onShotKindChange={(kind) => {
                            setVirtualShotKindChoice(kind);
                            setVirtualAimDirectionDeg(0);
                          }}
                          onSelectClub={setStrategyClubId}
                          start={virtualStart}
                          aimDirectionDeg={virtualAimDirectionDeg}
                          onAimDirectionChange={setVirtualAimDirectionDeg}
                          shotNumber={virtualShotNumber}
                          strokes={virtualStrokes}
                          penaltyStrokes={virtualPenaltyStrokes}
                          shot={virtualShot}
                          simulation={virtualSimulation}
                          playback={playback}
                          sync={roundSync.status}
                          rules={activeRound.rulesJson}
                          onPlay={playVirtualShot}
                          onContinue={continueVirtualShot}
                          onMulligan={() => {
                            if (virtualRoundEventId) {
                              void takePersistedMulligan("play", virtualRoundEventId);
                            }
                          }}
                          onRetry={retryRoundSave}
                          onStrategyRetry={() => loadStrategy(selectedHole.holeNumber)}
                        />
                      )
                    ) : null}
                    <RoundSetupControls
                      mode="play"
                      puttingVerified={manifest.quality.grade === "A" && manifest.quality.verified}
                      activeRound={activeRound}
                      holes={manifest.holes}
                      currentHoleStrokes={virtualStrokes}
                      rules={roundRules}
                      holeCount={roundHoleCount}
                      startingHole={roundStartingHole}
                      sync={roundSync}
                      onRulesChange={setRoundRules}
                      onHoleCountChange={setRoundHoleCount}
                      onStartingHoleChange={setRoundStartingHole}
                      onStart={() => void startPersistedRound("play")}
                      onRetry={retryRoundSave}
                    />
                  </>
                ) : mode === "live" ? (
                  <>
                    <RoundSetupControls
                      mode="live"
                      puttingVerified={manifest.quality.grade === "A" && manifest.quality.verified}
                      activeRound={activeRound}
                      holes={manifest.holes}
                      currentHoleStrokes={liveStrokes}
                      rules={roundRules}
                      holeCount={roundHoleCount}
                      startingHole={roundStartingHole}
                      sync={roundSync}
                      onRulesChange={setRoundRules}
                      onHoleCountChange={setRoundHoleCount}
                      onStartingHoleChange={setRoundStartingHole}
                      onStart={() => void startPersistedRound("live")}
                      onRetry={retryRoundSave}
                    />
                    {activeRound?.mode === "live" && activeRound.status === "in_progress" ? (
                      <LiveRoundControls
                        bridge={bridgeState}
                        pairingCode={pairingCode}
                        onPairingCodeChange={setPairingCode}
                        onDetect={detectBridge}
                        onPair={pairBridge}
                        onDownloadDiagnostics={downloadBridgeDiagnostics}
                        hole={selectedHole}
                        strategy={strategyState}
                        selectedClub={strategyClub}
                        onSelectClub={setStrategyClubId}
                        handed={liveHanded}
                        onHandedChange={setLiveHanded}
                        shotNumber={liveShotNumber}
                        strokes={liveStrokes}
                        penaltyStrokes={livePenaltyStrokes}
                        shot={liveShot}
                        simulation={liveSimulation}
                        playback={playback}
                        sync={roundSync.status}
                        rules={activeRound.rulesJson}
                        onContinue={continueLiveShot}
                        onMulligan={() => {
                          if (liveRoundEventId)
                            void takePersistedMulligan("live", liveRoundEventId);
                        }}
                        onRetry={retryRoundSave}
                      />
                    ) : null}
                  </>
                ) : (
                  <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4 text-sm leading-6 text-emerald-100/70">
                    Drag to orbit, scroll to zoom, and choose a hole to move the camera. Fairways,
                    greens and hazards come from saved semantic geometry;{" "}
                    {"native screening vegetation"} completes the visual course context where source
                    tree geometry is incomplete.
                  </div>
                )}

                <Collapsible className="group/attribution mt-4 rounded-lg border border-white/10 bg-black/15 px-3 py-2 text-xs text-emerald-100/50">
                  <CollapsibleTrigger className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 text-left font-medium text-emerald-100/65">
                    Course data & licences
                    <ChevronDown className="size-4 transition-transform group-data-[state=open]/attribution:rotate-180 motion-reduce:transition-none" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-2 leading-5">
                    <p className="mb-2">
                      Scenery uses OpenStreetMap outlines. Building heights, roofs and planted
                      vegetation are approximate.
                    </p>
                    <a
                      className="block underline"
                      href="https://www.openstreetmap.org/copyright"
                      target="_blank"
                      rel="noreferrer"
                    >
                      OpenStreetMap contributors · ODbL
                    </a>
                    <a
                      className="block underline"
                      href="https://polyhaven.com/license"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Poly Haven trees, shrubs, sand and daylight · CC0
                    </a>
                    {manifest.attribution.map((item) => (
                      <a
                        key={item.url}
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block underline"
                      >
                        {item.label} · {item.licence}
                      </a>
                    ))}
                  </CollapsibleContent>
                </Collapsible>
              </div>
            </aside>
          );
          const panelTitle =
            hudPanel === "course"
              ? "Course Twin settings"
              : mode === "replay"
                ? "Replay selection"
                : mode === "play"
                  ? "Shot controls"
                  : "Advanced controls";
          const panelDescription =
            hudPanel === "course"
              ? "Choose a hole, camera or playing mode."
              : mode === "strategy"
                ? "Set a tee and compare your clubs."
                : mode === "play"
                  ? "Set up a round or adjust your next shot."
                  : mode === "live"
                    ? "Connect a launch monitor and manage your round."
                    : mode === "replay"
                      ? "Choose a shot and review its flight."
                      : "Adjust your view of the course.";
          return isCompactViewport ? (
            <Drawer open={Boolean(hudPanel)} onOpenChange={(open) => !open && closeHudPanel()}>
              <DrawerContent
                onCloseAutoFocus={(event) => {
                  // The originating HUD button lives outside the drawer. Wait
                  // for the modal focus trap to release the stage first.
                  event.preventDefault();
                  const control = hudReturnFocusRef.current;
                  if (control?.isConnected) control.focus({ preventScroll: true });
                }}
                onOpenAutoFocus={(event) => {
                  event.preventDefault();
                  const panel =
                    hudPanel === "course"
                      ? "[data-course-twin-primary-controls]"
                      : "[data-course-twin-shot-controls]";
                  document
                    .querySelector<HTMLElement>(`${panel} button[aria-label^="Close"]`)
                    ?.focus();
                }}
                data-mobile-preserve-dark
                className={cn(
                  mobileStyles.controlsPanel,
                  "max-h-[86dvh] overflow-y-auto border-white/12 bg-[#07150e] pb-[calc(1rem+env(safe-area-inset-bottom))] text-white",
                )}
                style={{ colorScheme: "dark" }}
              >
                <DrawerHeader
                  className={mode === "play" && hudPanel === "analysis" ? "sr-only" : "text-left"}
                >
                  <DrawerTitle>{panelTitle}</DrawerTitle>
                  <DrawerDescription>{panelDescription}</DrawerDescription>
                </DrawerHeader>
                {controls}
              </DrawerContent>
            </Drawer>
          ) : (
            <Sheet open={Boolean(hudPanel)} onOpenChange={(open) => !open && closeHudPanel()}>
              <SheetContent
                data-mobile-preserve-dark
                side="right"
                showCloseButton={false}
                className={cn(
                  mobileStyles.controlsPanel,
                  "w-[390px] overflow-y-auto border-white/12 bg-[#07150e] p-0 text-white sm:max-w-[390px]",
                )}
                style={{ colorScheme: "dark" }}
              >
                <SheetHeader
                  className={
                    mode === "play" && hudPanel === "analysis" ? "sr-only" : "p-4 text-left"
                  }
                >
                  <SheetTitle>{panelTitle}</SheetTitle>
                  <SheetDescription>{panelDescription}</SheetDescription>
                </SheetHeader>
                {controls}
              </SheetContent>
            </Sheet>
          );
        })()}

        <section
          data-course-twin-canvas
          data-mobile-render-suspended={
            (isCompactViewport && mobileRenderingSuspended) || undefined
          }
          inert={isCompactViewport && Boolean(hudPanel) ? true : undefined}
          aria-hidden={isCompactViewport && Boolean(hudPanel) ? true : undefined}
          className={cn(
            mobileStyles.canvas,
            "order-1 relative min-h-[62dvh] overflow-hidden xl:absolute xl:inset-0 xl:order-none xl:h-auto xl:min-h-0",
          )}
        >
          {tour ? (
            <FlightControls
              hole={selectedHole}
              clock={tour}
              exit={endFlight}
              golden={golden}
              onLight={toggleLight}
            />
          ) : (
            <>
              {!hudPanel &&
                !playing &&
                !presentation &&
                !followBall &&
                worldReady &&
                !mobileContextLost && (
                  <CourseViewTools
                    canFly={canFly}
                    trigger={flyButton}
                    golden={golden}
                    onLight={toggleLight}
                    launch={startTour}
                  />
                )}
              <div className={mobileStyles.cameraTools} role="group" aria-label="Course camera">
                <button
                  type="button"
                  aria-pressed={presentation}
                  aria-label={presentation ? "Show analysis" : "Scenery view"}
                  title={presentation ? "Show analysis" : "Scenery view"}
                  onClick={() => setPresentation((value) => !value)}
                >
                  {presentation ? <Shrink aria-hidden /> : <Expand aria-hidden />}
                </button>
                {canSwitchView && !presentation ? (
                  <>
                    {activeSimulation && (
                      <button
                        type="button"
                        title="Follow ball"
                        aria-label="Follow ball"
                        aria-pressed={followBall}
                        onClick={() => setFollowing(!followBall)}
                      >
                        <Focus aria-hidden />
                      </button>
                    )}
                    {cameraOptions
                      .filter((option) => option.view !== cameraView)
                      .map(({ view, label, icon: Icon }) => (
                        <button
                          type="button"
                          key={view}
                          title={label + " view"}
                          aria-label={"Switch to " + label.toLowerCase() + " view"}
                          onClick={() => {
                            setFollowing(false);
                            setCameraView(view);
                            setCameraCommand(null);
                          }}
                        >
                          <Icon aria-hidden />
                        </button>
                      ))}
                    <button
                      type="button"
                      title="Recenter camera"
                      aria-label="Recenter camera"
                      onClick={() => issueCameraCommand("reset")}
                    >
                      <LocateFixed aria-hidden />
                    </button>
                  </>
                ) : null}
              </div>
            </>
          )}
          {!worldReady || rendererError ? (
            <div role="status" className={mobileStyles.preparing} data-course-twin-preparing>
              <Flag aria-hidden />
              <strong>
                {rendererError ? "3D terrain unavailable" : "Loading " + manifest.course.name}
              </strong>
              {rendererError ? (
                <>
                  <p>{rendererError}</p>
                  <div>
                    {terrainError && (
                      <button
                        type="button"
                        onClick={() => {
                          setTerrainError(null);
                          setTerrainAttempt((value) => value + 1);
                        }}
                      >
                        Try again
                      </button>
                    )}
                    <button type="button" disabled={!canOpenMap} onClick={openMap}>
                      Open 2D course view
                    </button>
                  </div>
                </>
              ) : (
                <span>
                  Hole {selectedHole.holeNumber} · Par {selectedHole.par} · {selectedHole.yards} yd
                </span>
              )}
            </div>
          ) : null}
          <Canvas
            frameloop={isCompactViewport && mobileRenderingSuspended ? "never" : "always"}
            shadows="percentage"
            dpr={renderQuality === "high" ? [1, 2] : [1, 1.65]}
            style={{
              cursor:
                mode === "play" && !virtualShot && !virtualPuttReplay ? "crosshair" : "default",
            }}
            camera={{ position: [0, 180, 240], fov: 48, near: 0.5, far: 6000 }}
            gl={{
              antialias: true,
              powerPreference: renderQuality === "high" ? "high-performance" : "low-power",
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.14,
            }}
            fallback={
              <div className="grid h-full min-h-0 place-items-center p-8 text-center lg:min-h-[560px]">
                <div>
                  <p>3D is unavailable on this device.</p>
                  <Button
                    className="mt-4 min-h-11"
                    onClick={() =>
                      window.location.assign(
                        courseTwin2dUrl(
                          window.location.href,
                          selectedHole.holeNumber,
                          mode,
                          selectedShot?.id,
                        ),
                      )
                    }
                  >
                    Open 2D course view
                  </Button>
                </div>
              </div>
            }
          >
            <CourseTwinMobileRenderLifecycle
              enabled={isCompactViewport}
              onSuspend={suspendMobilePlayback}
              onContextChange={setMobileContextLost}
              setSuspended={setMobileRenderingSuspended}
            />
            {process.env.NODE_ENV === "development" ? <CourseTwinVisualProbe /> : null}
            <CourseTwinWind />
            <CourseTwinDaylight high={renderQuality === "high"} />
            <CourseTwinAdaptiveQuality renderQuality={renderQuality} />
            <CourseTwinFinish
              high={renderQuality === "high"}
              golden={golden}
              cut={`${manifest.course.id}-${holeNumber}-${mode}-${cameraView}-${followBall}`}
              reducedMotion={reducedMotion}
              allowBlur={!playing && !activeSimulation && !puttingFrom}
            />
            <color attach="background" args={["#b6ced0"]} />

            <CourseLight.Provider value={golden}>
              <hemisphereLight
                args={golden ? ["#d5e6ff", "#839470", 0.64] : ["#e1efff", "#90a078", 0.73]}
              />
              <ambientLight color="#d9f0df" intensity={0.06} />
              <CourseTwinSunlight golden={golden} high={renderQuality === "high"} />
              <directionalLight color="#9fd5ff" position={[340, 170, -280]} intensity={0.12} />
              {terrainAsset && terrainSamples && sampleTerrain ? (
                <>
                  {mode === "explore" ? (
                    <RoamController
                      key={selectedHole.holeNumber}
                      hole={selectedHole}
                      transport={exploreTransport}
                      bounds={terrainBounds}
                      sampleTerrain={sampleTerrain}
                      onPosition={setExplorePosition}
                    />
                  ) : null}
                  <Suspense fallback={null}>
                    <CourseWorld
                      tour={tour}
                      golden={golden}
                      terrainBounds={terrainBounds}
                      frame={frame}
                      onReady={setWorldReady}
                      planHole={planHole}
                      sceneryData={sceneryData}
                      presentation={presentation}
                      manifest={manifest}
                      terrainSamples={terrainSamples}
                      sampleTerrain={sampleTerrain}
                      selectedHole={selectedHole}
                      selectedShot={tour ? null : animatedShot}
                      selectedSimulation={activeSimulation}
                      followBall={!tour && followBall}
                      completedTracers={
                        mode === "replay"
                          ? replayCompletedTracers
                          : mode === "play" && cameraView !== "golfer"
                            ? virtualCompletedTracers
                            : []
                      }
                      putting={Boolean(puttingFrom)}
                      nextShotStart={address}
                      aimStart={address}
                      aimEnd={address ? (puttAimPoint ?? virtualAimTarget) : null}
                      onAimPoint={
                        presentation || readOnly
                          ? null
                          : mode === "strategy"
                            ? (point) =>
                                placingPlanTee
                                  ? selectPlanTee("custom", point)
                                  : setPlanAim({ hole: selectedHole.holeNumber, point })
                            : liningUp
                              ? aimAtPoint
                              : null
                      }
                      cameraStart={
                        mode === "strategy"
                          ? planHole.tee
                          : cameraView !== "golfer" && mode === "replay"
                            ? selectedHole.tee
                            : (animatedShot?.start ??
                              (mode === "play"
                                ? (puttingFrom ?? virtualStart)
                                : mode === "live"
                                  ? liveStart
                                  : selectedHole.tee))
                      }
                      cameraEnd={
                        mode === "strategy" && cameraView === "golfer"
                          ? (planHole.centerline[1] ?? planHole.green)
                          : cameraView !== "golfer" && (mode === "replay" || mode === "strategy")
                            ? selectedHole.green
                            : mode === "play" && cameraView === "golfer" && virtualShot
                              ? virtualAimTarget
                              : (animatedShot?.totalEnd ??
                                (liningUp && !puttingFrom ? virtualAimTarget : selectedHole.green))
                      }
                      cameraUsesShotFraming={
                        mode !== "strategy" &&
                        Boolean(animatedShot) &&
                        !(cameraView === "golfer" && mode === "play" && virtualShot) &&
                        !(cameraView !== "golfer" && mode === "replay")
                      }
                      strategyClub={mode === "strategy" ? strategyClub : null}
                      playbackRef={playbackRef}
                      cameraView={cameraView}
                      cameraCommand={cameraCommand}
                      exploreTransport={mode === "explore" ? exploreTransport : null}
                      renderQuality={renderQuality}
                    />
                  </Suspense>
                </>
              ) : null}
            </CourseLight.Provider>
          </Canvas>
          {isCompactViewport && mobileContextLost ? (
            <aside className={mobileStyles.contextRecovery} role="status">
              <h2>3D paused</h2>
              <p>The graphics connection was interrupted. Your place is held while it recovers.</p>
              <button
                type="button"
                disabled={
                  roundSync.status === "saving" || Boolean(virtualShot) || Boolean(liveShot)
                }
                onClick={() =>
                  window.location.assign(
                    courseTwin2dUrl(
                      window.location.href,
                      selectedHole.holeNumber,
                      mode,
                      selectedShot?.id,
                    ),
                  )
                }
              >
                Open 2D course view
              </button>
              {roundSync.status === "saving" || virtualShot || liveShot ? (
                <p>Keep this view open to retain the current shot and any pending save.</p>
              ) : null}
            </aside>
          ) : null}
          {isCompactViewport && !presentation ? (
            <MobileCourseTwinChrome
              courseName={manifest.course.name}
              mode={mode}
              readOnly={readOnly}
              replayAvailable={Boolean(replay?.shots.length)}
              selectedHole={selectedHole}
              selectedHoleIndex={selectedHoleIndex}
              holes={manifest.holes}
              onSelectHole={selectHole}
              statusText={mobileHoleStatus}
              addressedDistance={addressedDistance}
              roundLocksHole={roundLocksHole}
              coursePanelOpen={hudPanel === "course"}
              analysisPanelOpen={hudPanel === "analysis"}
              onOpenCourse={() => toggleHudPanel("course")}
              onOpenDetails={() => toggleHudPanel("analysis")}
              onPreviousHole={() => selectHole(manifest.holes[selectedHoleIndex - 1].holeNumber)}
              onNextHole={() => selectHole(manifest.holes[selectedHoleIndex + 1].holeNumber)}
              onSelectMode={activateRuntimeMode}
            >
              {mobileActionContent}
            </MobileCourseTwinChrome>
          ) : null}
          {!presentation && !isCompactViewport && !hudPanel && roundPlayback && (
            <div className={mobileStyles.desktopReplay}>{roundPlayback}</div>
          )}
          {!presentation && !isCompactViewport && (mode === "strategy" || mode === "replay") ? (
            <div
              className={mode === "strategy" ? mobileStyles.planPanel : mobileStyles.desktopReplay}
              data-plan-controls={mode === "strategy" || undefined}
            >
              <h1 className="px-2 pt-1 text-base font-semibold leading-tight">
                {manifest.course.name}
              </h1>
              <p className="mb-2 mt-1 border-b border-white/15 px-2 pb-3 text-xs leading-5 text-emerald-100/85">
                {mode === "strategy"
                  ? placingPlanTee
                    ? "Click the course to place your tee."
                    : "Click the course to aim. Drag to orbit."
                  : "Measured launch · reconstructed flight"}
              </p>
              {mobileActionContent}
            </div>
          ) : null}
          {!isCompactViewport && !presentation ? (
            <CourseTwinMinimalHud
              mode={mode}
              readOnly={readOnly}
              replayAvailable={Boolean(replay?.shots.length)}
              selectedHole={selectedHole}
              selectedHoleIndex={selectedHoleIndex}
              holeCount={manifest.holes.length}
              roundLocksHole={roundLocksHole}
              clubLabel={hudClub}
              carryLabel={hudCarryYd === null ? "—" : `${Math.round(hudCarryYd)} yd`}
              currentLabel={
                mode === "strategy" && strategyClub
                  ? [
                      hasMappedSurfaces ? "Mapped surfaces" : "Estimated outline",
                      "Modelled from " + strategyClub.sampleSize + " shots",
                    ].join(" · ")
                  : hudCurrent
              }
              aim={
                planAimPoint
                  ? formatMobileAim(planAimAngle)
                  : formatStrategyTarget(baseStrategyClub?.aimOffsetYd ?? 0)
              }
              miss={formatStrategyMissPattern(strategyClub)}
              holes={manifest.holes}
              onSelectHole={selectHole}
              onSelectMode={activateRuntimeMode}
              onOpenSettings={() => toggleHudPanel("course")}
              onOpenAdvanced={() => toggleHudPanel("analysis")}
              onPreviousHole={() => selectHole(manifest.holes[selectedHoleIndex - 1].holeNumber)}
              onNextHole={() => selectHole(manifest.holes[selectedHoleIndex + 1].holeNumber)}
            />
          ) : null}
          {!isCompactViewport || presentation ? (
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className={cn(
                "absolute right-[var(--safe-right)] z-10 flex min-h-11 items-end text-[10px] text-white hover:underline",
                presentation ? "bottom-[var(--safe-bottom)]" : "bottom-20",
              )}
            >
              <span className="rounded bg-black/55 px-2 py-1">© OpenStreetMap contributors</span>
            </a>
          ) : null}
        </section>

        <table className="sr-only">
          <caption>{manifest.course.name} Course Twin holes</caption>
          <thead>
            <tr>
              <th>Hole</th>
              <th>Par</th>
              <th>Yards</th>
              <th>Replay shots</th>
            </tr>
          </thead>
          <tbody>
            {manifest.holes.map((hole) => (
              <tr key={hole.holeNumber}>
                <td>{hole.holeNumber}</td>
                <td>{hole.par}</td>
                <td>{hole.yards}</td>
                <td>
                  {replay?.shots.filter((shot) => shot.holeNumber === hole.holeNumber).length ?? 0}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PlaybackProgressContext.Provider>
  );
}

function PlaybackProgress({ className }: { className: string }) {
  const context = useContext(PlaybackProgressContext);
  const elementRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!context || !element) return;
    context.elementsRef.current.add(element);
    element.style.transform = `scaleX(${context.playbackRef.current})`;
    return () => {
      context.elementsRef.current.delete(element);
    };
  }, [context]);

  return (
    <div
      ref={elementRef}
      className={className}
      style={{ transform: "scaleX(0)", transformOrigin: "left center", willChange: "transform" }}
    />
  );
}

function CourseTwinMinimalHud({
  aim,
  miss,
  holes,
  onSelectHole,
  mode,
  readOnly,
  replayAvailable,
  selectedHole,
  selectedHoleIndex,
  holeCount,
  roundLocksHole,
  clubLabel,
  carryLabel,
  currentLabel,
  onSelectMode,
  onOpenSettings,
  onOpenAdvanced,
  onPreviousHole,
  onNextHole,
}: {
  mode: RuntimeMode;
  readOnly: boolean;
  replayAvailable: boolean;
  selectedHole: CourseTwinHole;
  selectedHoleIndex: number;
  holeCount: number;
  roundLocksHole: boolean;
  clubLabel: string;
  carryLabel: string;
  currentLabel: string;
  aim: string;
  miss: string;
  holes: CourseTwinHole[];
  onSelectHole: (number: number) => void;
  onSelectMode: (mode: RuntimeMode) => void;
  onOpenSettings: () => void;
  onOpenAdvanced: () => void;
  onPreviousHole: () => void;
  onNextHole: () => void;
}) {
  const modes: RuntimeMode[] = readOnly ? ["flyover", "replay"] : ["strategy", "replay", "play"];
  const primaryMode = modes.includes(mode) ? mode : "";

  return (
    <div
      data-course-twin-desktop-hud
      className="pointer-events-none absolute inset-0 z-10 hidden lg:block"
      aria-label="Course Twin heads-up display"
    >
      <div className="absolute inset-x-4 top-4 flex items-start justify-between gap-4">
        <div
          data-course-twin-hole-hud
          className="pointer-events-auto flex h-11 items-center divide-x divide-white/12 rounded-full border border-white/14 bg-[#07150e]/68 px-1 text-white shadow-lg shadow-black/15 backdrop-blur-xl"
        >
          <HudFact label="Hole" value={String(selectedHole.holeNumber)} />
          <HudFact label="Par" value={String(selectedHole.par)} />
          <HudFact label="Scorecard" value={`${selectedHole.yards} yd`} />
        </div>

        <ToggleGroup
          data-course-twin-runtime-mode-dock
          type="single"
          value={primaryMode}
          onValueChange={(value) => {
            if (value) onSelectMode(value as RuntimeMode);
            else if (mode === "play") onOpenAdvanced();
          }}
          spacing={1}
          className="pointer-events-auto rounded-full border border-white/14 bg-[#07150e]/72 p-1 shadow-lg shadow-black/15 backdrop-blur-xl"
          aria-label="Course Twin mode"
        >
          {modes.map((item) => (
            <ToggleGroupItem
              key={item}
              value={item}
              disabled={(item === "replay" && !replayAvailable) || (item === "play" && readOnly)}
              className={cn(
                mobileStyles.desktopModeButton,
                "h-9 border-0 px-4 text-xs font-semibold text-white/62 hover:bg-white/8 hover:text-white data-[state=on]:bg-[#e7ff6a] data-[state=on]:text-[#102217]",
              )}
            >
              {item === "strategy" ? "Plan" : runtimeModeLabel(item)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <div
          data-course-twin-hud-actions
          className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/14 bg-[#07150e]/68 p-1 shadow-lg shadow-black/15 backdrop-blur-xl"
        >
          <button
            type="button"
            className="inline-flex h-9 items-center gap-2 rounded-full px-3 text-xs font-semibold text-white/72 transition hover:bg-white/10 hover:text-white"
            aria-label={
              mode === "replay"
                ? "Open replay selection"
                : mode === "play"
                  ? "Open shot controls"
                  : "Open advanced controls"
            }
            data-shot-trigger={mode === "play" || undefined}
            onClick={onOpenAdvanced}
          >
            {mode === "replay" ? <CirclePlay className="size-4" /> : <Radar className="size-4" />}
            {mode === "replay" ? "Replays" : mode === "play" ? "Shot controls" : "Advanced"}
          </button>
          <button
            type="button"
            className="grid size-9 place-items-center rounded-full text-white/72 transition hover:bg-white/10 hover:text-white"
            aria-label="Open Course Twin settings"
            onClick={onOpenSettings}
          >
            <Settings className="size-4" />
          </button>
        </div>
      </div>

      <div
        data-course-twin-current-plan
        className="pointer-events-auto absolute bottom-4 flex items-center justify-center gap-5 rounded-2xl border border-white/15 bg-[#0a251d]/95 px-4 py-2.5 text-white shadow-lg"
      >
        <div className="flex min-w-0 items-center gap-5">
          {mode === "strategy" ? (
            <>
              <HudFact label="Aim" value={aim} compact />
              <HudFact label="Typical miss" value={miss} compact />
            </>
          ) : mode === "replay" || mode === "live" || mode === "play" ? (
            <>
              <HudFact label="Club" value={clubLabel} compact />
              <HudFact label="Expected carry" value={carryLabel} compact />
            </>
          ) : null}
          <div className="min-w-0 border-l border-white/12 pl-5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-white/38">
              {mode === "strategy" ? "Shot model" : runtimeModeLabel(mode)}
            </p>
            <p className="mt-0.5 truncate text-xs font-semibold text-white/88">{currentLabel}</p>
          </div>
        </div>
        {mode === "strategy" && (
          <div
            className="hidden shrink-0 items-center gap-3 text-xs text-white/80 2xl:flex"
            aria-label="Visible course layers"
          >
            <VisualKey colour="#e7ff6a" label="Dispersion" />
            <VisualKey colour="#ffffff" label="Hole line" />
          </div>
        )}
      </div>

      <div
        data-course-twin-hole-nav
        className="pointer-events-auto absolute bottom-4 right-4 flex items-center gap-1 rounded-full border border-white/14 bg-[#07150e]/68 p-1 shadow-lg shadow-black/15 backdrop-blur-xl"
      >
        <button
          type="button"
          className="grid size-9 place-items-center rounded-full text-white/72 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
          disabled={roundLocksHole || selectedHoleIndex <= 0}
          onClick={onPreviousHole}
          aria-label="Previous hole"
        >
          <ChevronLeft className="size-4" />
        </button>
        <label className="relative flex min-h-11 items-center gap-1 px-2 text-xs font-semibold text-white/90 focus-within:ring-2">
          Hole {selectedHole.holeNumber} / {holeCount}
          {!roundLocksHole && <ChevronDown aria-hidden className="size-4" />}
          <select
            aria-label="Jump to hole"
            value={selectedHole.holeNumber}
            disabled={roundLocksHole}
            onChange={(event) => onSelectHole(Number(event.target.value))}
            className="absolute inset-0 h-full w-full opacity-0"
          >
            {holes.map((hole) => (
              <option key={hole.holeNumber} value={hole.holeNumber}>
                Hole {hole.holeNumber} · Par {hole.par} · {hole.yards} yd
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/9 px-3 text-xs font-semibold text-white transition hover:bg-white/14 disabled:opacity-30"
          disabled={roundLocksHole || selectedHoleIndex >= holeCount - 1}
          onClick={onNextHole}
        >
          Next hole <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}

function HudFact({
  label,
  value,
  compact = false,
}: {
  label: string;
  value: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("px-3", compact && "px-0")}>
      <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-white/38">{label}</p>
      <p className="mt-0.5 whitespace-nowrap text-xs font-semibold text-white/90">{value}</p>
    </div>
  );
}

function VisualKey({ colour, label }: { colour: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-1.5 rounded-full" style={{ backgroundColor: colour }} />
      {label}
    </span>
  );
}

function MobileCourseTwinChrome({
  courseName,
  mode,
  readOnly,
  replayAvailable,
  selectedHole,
  selectedHoleIndex,
  holes,
  statusText,
  addressedDistance,
  roundLocksHole,
  coursePanelOpen,
  analysisPanelOpen,
  onOpenCourse,
  onOpenDetails,
  onPreviousHole,
  onNextHole,
  onSelectHole,
  onSelectMode,
  children,
}: {
  courseName: string;
  mode: RuntimeMode;
  readOnly: boolean;
  replayAvailable: boolean;
  selectedHole: CourseTwinHole;
  selectedHoleIndex: number;
  holes: CourseTwinHole[];
  statusText: string;
  addressedDistance: string | null;
  roundLocksHole: boolean;
  coursePanelOpen: boolean;
  analysisPanelOpen: boolean;
  onOpenCourse: () => void;
  onOpenDetails: () => void;
  onPreviousHole: () => void;
  onNextHole: () => void;
  onSelectHole: (hole: number) => void;
  onSelectMode: (mode: RuntimeMode) => void;
  children: ReactNode;
}) {
  const modes: RuntimeMode[] = readOnly ? ["flyover", "replay"] : ["strategy", "replay", "play"];
  return (
    <div
      data-course-twin-mobile-chrome
      className={mobileStyles.mobileChrome}
      aria-label="Course Twin mobile controls"
      aria-hidden={coursePanelOpen || analysisPanelOpen ? true : undefined}
      inert={coursePanelOpen || analysisPanelOpen ? true : undefined}
    >
      <div className={mobileStyles.topBar} data-course-twin-top-bar>
        <button
          type="button"
          className={mobileStyles.courseButton}
          aria-label="Open Course Twin settings"
          aria-expanded={coursePanelOpen}
          onClick={onOpenCourse}
        >
          <Flag aria-hidden />
          <span className={mobileStyles.courseName}>{courseName}</span>
          <span className={mobileStyles.trackingTitle}>
            H{selectedHole.holeNumber} ·{" "}
            {mode === "play" ? "My Bag" : mode === "live" ? "Live" : "Replay"}
          </span>
          <ChevronDown aria-hidden />
        </button>
        <button
          type="button"
          className={mobileStyles.detailsButton}
          aria-label={mode === "replay" ? "Open replay selection" : "Open advanced controls"}
          aria-expanded={analysisPanelOpen}
          onClick={onOpenDetails}
        >
          <SlidersHorizontal aria-hidden />
        </button>
      </div>

      <nav className={mobileStyles.holeBar} data-course-twin-hole-bar aria-label="Hole navigation">
        <button
          type="button"
          className={mobileStyles.holeButton}
          disabled={roundLocksHole || selectedHoleIndex <= 0}
          onClick={onPreviousHole}
          aria-label="Previous hole"
        >
          <ChevronLeft aria-hidden />
        </button>
        <label className={mobileStyles.holeCopy}>
          <span className={mobileStyles.holeNumber}>
            {String(selectedHole.holeNumber).padStart(2, "0")}
          </span>
          <span>
            <span className={mobileStyles.holeTitle}>
              Par {selectedHole.par} · {addressedDistance ? "To pin" : "Card"}
            </span>
            <strong>{addressedDistance ?? `${selectedHole.yards} yd`}</strong>
          </span>
          {!roundLocksHole && <ChevronDown aria-hidden />}
          <select
            aria-label="Jump to hole"
            value={selectedHole.holeNumber}
            disabled={roundLocksHole}
            onChange={(event) => onSelectHole(Number(event.target.value))}
          >
            {holes.map((hole) => (
              <option key={hole.holeNumber} value={hole.holeNumber}>
                Hole {hole.holeNumber} · Par {hole.par} · {hole.yards} yd
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={mobileStyles.holeButton}
          disabled={roundLocksHole || selectedHoleIndex >= holes.length - 1}
          onClick={onNextHole}
          aria-label="Next hole"
        >
          <ChevronRight aria-hidden />
        </button>
      </nav>

      <div data-course-twin-action-tray className={mobileStyles.actionTray}>
        <p className={mobileStyles.holeMeta} aria-live="polite">
          <span data-course-twin-shot-label>{statusText}</span>
        </p>
        {children}
      </div>

      <ToggleGroup
        data-course-twin-mode-dock
        data-read-only={readOnly || undefined}
        className={mobileStyles.modeDock}
        type="single"
        value={modes.includes(mode) ? mode : ""}
        onValueChange={(value) => {
          if (value) onSelectMode(value as RuntimeMode);
          else if (mode === "play") onOpenDetails();
        }}
        spacing={0.5}
        aria-label="Course Twin mode"
      >
        {modes.map((item) => (
          <ToggleGroupItem
            key={item}
            value={item}
            className={cn(mobileStyles.modeButton, mode === item && mobileStyles.modeButtonActive)}
            disabled={item === "replay" && !replayAvailable}
          >
            {item === "replay" ? (
              <CirclePlay aria-hidden />
            ) : item === "play" ? (
              <Flag aria-hidden />
            ) : (
              <Route aria-hidden />
            )}
            {item === "strategy" ? "Plan" : runtimeModeLabel(item)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

function MobileSummaryTray({
  title,
  detail,
  evidence,
  actionLabel,
  onAction,
  href,
}: {
  href?: string;
  title: string;
  detail: string;
  evidence: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className={mobileStyles.summaryTray}>
      <div className="min-w-0">
        <p className={mobileStyles.summaryPrimary}>{title}</p>
        <p className={mobileStyles.summarySecondary}>{detail}</p>
        {evidence && <p className={mobileStyles.summaryEvidence}>{evidence}</p>}
      </div>
      {actionLabel && href ? (
        <Link className={mobileStyles.secondaryAction} href={href} prefetch={false}>
          {actionLabel}
        </Link>
      ) : actionLabel && onAction ? (
        <button type="button" className={mobileStyles.secondaryAction} onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

function ReplayTransport({
  shotIndex,
  count,
  playing,
  playback,
  onSelectShot,
  onSeek,
  onToggle,
}: {
  shotIndex: number;
  count: number;
  playing: boolean;
  playback: number;
  onSelectShot: (index: number) => void;
  onSeek: (fraction: number) => void;
  onToggle: () => void;
}) {
  const context = useContext(PlaybackProgressContext);
  const scrubber = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const input = scrubber.current;
    if (!input || !context) return;
    input.value = String(Math.round(context.playbackRef.current * 100));
    context.elementsRef.current.add(input);
    return () => {
      context.elementsRef.current.delete(input);
    };
  }, [context]);
  return (
    <div className={mobileStyles.transport} role="group" aria-label="Shot playback">
      <button
        type="button"
        disabled={!shotIndex}
        aria-label="Previous shot"
        onClick={() => onSelectShot(shotIndex - 1)}
      >
        <SkipBack aria-hidden />
      </button>
      <button
        type="button"
        className={mobileStyles.replayButton}
        onClick={onToggle}
        aria-label={playing ? "Pause replay" : playback >= 1 ? "Replay shot" : "Play replay"}
      >
        {playing ? <Pause aria-hidden /> : <PlayIcon aria-hidden />}
      </button>
      <input
        ref={scrubber}
        type="range"
        aria-label="Shot replay position"
        min="0"
        max="100"
        step="1"
        defaultValue={Math.round(playback * 100)}
        onChange={(event) => onSeek(Number(event.target.value) / 100)}
      />
      <button
        type="button"
        disabled={shotIndex >= count - 1}
        aria-label="Next shot"
        onClick={() => onSelectShot(shotIndex + 1)}
      >
        <SkipForward aria-hidden />
      </button>
    </div>
  );
}

/** Keep the flight label in sync with the scrubber without reconciling the
 * scene on every animation frame. Expose the result only once the ball stops. */
function ShotPhase({
  simulation,
  slow,
}: {
  simulation: CourseTwinReplaySimulation;
  slow: boolean;
}) {
  const context = useContext(PlaybackProgressContext);
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!context || !element) return;
    const update = (progress: number) => {
      const frame = sampleCourseTwinSimulation(simulation, progress);
      if (!frame) return;
      const phase =
        frame.phase === "flight"
          ? "In flight"
          : frame.phase === "stopped"
            ? formatSurface(simulation.finalSurface)
            : frame.phase === "bounce"
              ? "Bounce"
              : simulation.provenance === "putting-contour-model"
                ? "Putting"
                : frame.velocity.x * (simulation.carryPosition.x - simulation.input.position.x) +
                      frame.velocity.z *
                        (simulation.carryPosition.z - simulation.input.position.z) <
                    0
                  ? "Rolling back"
                  : "Rolling";
      const label = slow ? phase + " · 0.55×" : phase;
      if (element.textContent !== label) element.textContent = label;
    };
    update(context.playbackRef.current);
    context.listeners.current.add(update);
    return () => {
      context.listeners.current.delete(update);
    };
  }, [context, simulation, slow]);
  return <span ref={ref} data-course-twin-shot-phase />;
}

function RoundPlaybackControls({
  simulation,
  hole,
  playing,
  slow,
  finished,
  sync,
  autoPutts,
  puttHoled,
  live,
  onToggle,
  onSkip,
  onReview,
  onNext,
  onRetry,
}: {
  simulation: CourseTwinReplaySimulation;
  hole: CourseTwinHole;
  playing: boolean;
  slow: boolean;
  finished: boolean;
  sync: RoundSyncState["status"];
  autoPutts: number | null;
  puttHoled: boolean;
  live: boolean;
  onToggle: () => void;
  onSkip: () => void;
  onReview: () => void;
  onNext: () => void;
  onRetry: () => void;
}) {
  const putt = simulation.provenance === "putting-contour-model";
  const onGreen = simulation.finalSurface === "green" && !simulation.penalty;
  const remainingM = Math.hypot(
    hole.green[0] - simulation.finalPosition.x,
    hole.green[2] - simulation.finalPosition.z,
  );
  const distance = onGreen
    ? (remainingM / 0.3048).toFixed(1) + " ft"
    : (remainingM / 0.9144).toFixed(1) + " yd";
  const label = simulation.penalty
    ? formatPenalty(simulation.penalty) + " · +1 stroke"
    : autoPutts === 0
      ? "Holed out"
      : puttHoled
        ? "Modelled putt holed"
        : formatSurface(simulation.finalSurface) + " · " + distance + " left";
  return (
    <div className={mobileStyles.compactResultTray}>
      <div className={mobileStyles.progressTrack} aria-hidden="true">
        <PlaybackProgress className={mobileStyles.progressFill} />
      </div>
      {!finished ? (
        <>
          <button type="button" className={mobileStyles.landingAction} onClick={onToggle}>
            {playing ? <CirclePause aria-hidden /> : <CirclePlay aria-hidden />}
            {playing ? "Pause" : "Resume"}
            <ShotPhase simulation={simulation} slow={slow} />
          </button>
          <button type="button" className={mobileStyles.resultNext} onClick={onSkip}>
            <SkipForward aria-hidden /> Skip to finish
          </button>
        </>
      ) : (
        <>
          <button type="button" className={mobileStyles.landingAction} onClick={onReview}>
            <RotateCcw aria-hidden />
            {putt ? "Replay putt" : "Watch landing"}
            <span>{label}</span>
          </button>
          {sync === "error" ? (
            <button type="button" className={mobileStyles.resultNext} onClick={onRetry}>
              Retry save
            </button>
          ) : autoPutts !== null || puttHoled ? (
            <span className={mobileStyles.autoScore} role="status">
              {puttHoled || autoPutts === 0
                ? "Hole complete"
                : autoPutts + (autoPutts === 1 ? " auto putt" : " auto putts")}
            </span>
          ) : (
            <button
              type="button"
              className={mobileStyles.resultNext}
              disabled={sync !== "ready"}
              onClick={onNext}
            >
              {sync === "saving"
                ? "Saving…"
                : simulation.penalty
                  ? "Return to last lie"
                  : putt && onGreen
                    ? "Read next putt"
                    : onGreen
                      ? "Line up putt"
                      : live
                        ? "Ready for next shot"
                        : "Play next shot"}
            </button>
          )}
        </>
      )}
      <p className="sr-only">
        {live
          ? "Measured launch · reconstructed flight and mapped placement"
          : putt
            ? "Modelled break. The outcome is not measured."
            : "Landing and roll are simulated."}
      </p>
    </div>
  );
}

function MobileReplayControls({
  simulation,
  shot,
  shots,
  onWatchLanding,
  slowLanding,
  onOpenDetails,
  ...transport
}: {
  shot: CourseTwinReplayShot | null;
  simulation: CourseTwinReplaySimulation | null;
  shots: CourseTwinReplayShot[];
  onWatchLanding: (() => void) | null;
  slowLanding: boolean;
  onOpenDetails: () => void;
} & Omit<Parameters<typeof ReplayTransport>[0], "count">) {
  if (!shot) {
    return (
      <MobileSummaryTray
        title="No replay on this hole"
        detail="Choose a hole with recorded shots."
        evidence=""
        actionLabel="Details"
        onAction={onOpenDetails}
      />
    );
  }
  return (
    <div className={mobileStyles.replayTray}>
      <button
        type="button"
        onClick={onOpenDetails}
        className={mobileStyles.shotFacts}
        aria-label="View shot details"
      >
        <span>
          Shot {transport.shotIndex + 1} of {shots.length}
          <strong>{formatClubType(shot.clubType)}</strong>
        </span>
        <span>
          Carry<strong>{formatYards(shot.metrics.carryYd.value)}</strong>
        </span>
        <span>
          Total<strong>{formatYards(shot.metrics.totalYd.value)}</strong>
        </span>
      </button>
      <ReplayTransport {...transport} count={shots.length} />
      {onWatchLanding && (
        <button type="button" onClick={onWatchLanding} className={mobileStyles.landingAction}>
          <RotateCcw aria-hidden />
          Watch landing{" "}
          {transport.playing && simulation ? (
            <ShotPhase simulation={simulation} slow={slowLanding} />
          ) : (
            <span>Slow motion</span>
          )}
        </button>
      )}
    </div>
  );
}

function shortClubName(type: string) {
  return formatClubType(type).replace(
    /^(Pitching|Sand|Gap|Lob|Approach) Wedge$/i,
    (name) => name[0].toUpperCase() + "W",
  );
}

function MobileStrategyControls({
  aimControls,
  state,
  selectedClub,
  onSelectClub,
  onOpenDetails,
  mapped,
  placingTee,
  onCancelTee,
}: {
  aimControls: ReactNode;
  state: StrategyLoadState;
  selectedClub: CourseTwinStrategyClub | null;
  onSelectClub: (clubId: string) => void;
  onOpenDetails: () => void;
  mapped: boolean;
  placingTee: boolean;
  onCancelTee: () => void;
}) {
  if (placingTee)
    return (
      <button type="button" className={mobileStyles.secondaryAction} onClick={onCancelTee}>
        Cancel tee placement
      </button>
    );
  if (state.issue || (state.status === "ready" && !selectedClub)) {
    const isPro = state.issue === "plan";
    return (
      <MobileSummaryTray
        title={isPro ? "Round plan · Pro" : "Build your bag"}
        detail={
          isPro ? "Hole 1 is free to plan." : "Add five full swings with carry and side data."
        }
        evidence=""
        actionLabel={isPro ? "View Pro" : "Quick Bag"}
        href={isPro ? "/billing?required=pro&feature=course_twin_round_plan" : "/quick-bag"}
      />
    );
  }
  if (state.status !== "ready" || !state.document || !selectedClub) {
    return (
      <MobileSummaryTray
        title={state.status === "error" ? "Strategy unavailable" : "Finding your club"}
        detail={state.error ?? "Checking your measured carry distances."}
        evidence=""
        actionLabel="Details"
        onAction={onOpenDetails}
      />
    );
  }

  return (
    <div className={mobileStyles.strategyTray}>
      <div className={mobileStyles.strategyDecision} aria-live="polite">
        <label className={mobileStyles.clubPicker}>
          <span>
            Plan club <ChevronDown aria-hidden />
          </span>
          <strong>{shortClubName(selectedClub.clubType)}</strong>
          <select
            aria-label="Plan club"
            value={selectedClub.clubId}
            onChange={(event) => onSelectClub(event.target.value)}
          >
            {state.document.clubs.map((club) => (
              <option key={club.clubId} value={club.clubId}>
                {formatClubType(club.clubType)} · {club.carryMedianYd.toFixed(0)} yd
              </option>
            ))}
          </select>
        </label>
        <span>
          Carry
          <strong>
            {Math.round(selectedClub.carryMedianYd)} <small>yd</small>
          </strong>
        </span>
        <span>
          Est. leave
          <strong>
            {Math.round(selectedClub.averageRemainingYd)} <small>yd</small>
          </strong>
        </span>
      </div>
      {aimControls}
      <button type="button" className={mobileStyles.evidenceButton} onClick={onOpenDetails}>
        <span>
          {mapped ? formatProbability(selectedClub.probabilities.fairway) + " fairway" : "Modelled"}{" "}
          · {selectedClub.sampleSize} shots
        </span>
        <span>
          Tee & details <ChevronRight aria-hidden />
        </span>
      </button>
    </div>
  );
}

function ShotTypeButtons({
  options,
  selected,
  onSelect,
}: {
  options: CourseTwinVirtualShotKind[];
  selected: CourseTwinVirtualShotKind;
  onSelect: (kind: CourseTwinVirtualShotKind) => void;
}) {
  if (options.length < 2) return null;
  return (
    <div role="group" aria-label="Shot type" className={mobileStyles.shotTypes}>
      {options.map((kind) => (
        <button
          key={kind}
          type="button"
          aria-pressed={kind === selected}
          onClick={() => onSelect(kind)}
        >
          {kind === "bunker-splash" ? "Splash" : formatVirtualShotKind(kind).split(" ")[0]}
        </button>
      ))}
    </div>
  );
}

function MobileVirtualRoundControls({
  state,
  selectedClub,
  availableClubs,
  shotSource,
  shotKind,
  shotKindOptions,
  onShotKindChange,
  onSelectClub,
  aimDirectionDeg,
  onAimDirectionChange,
  shotNumber,
  strokes,
  remainingYd,
  sync,
  onPlay,
  onOpenDetails,
}: {
  state: StrategyLoadState;
  selectedClub: CourseTwinStrategyClub | null;
  availableClubs: CourseTwinStrategyClub[];
  shotSource: "saved" | "scaled" | "unavailable";
  shotKind: CourseTwinVirtualShotKind;
  shotKindOptions: CourseTwinVirtualShotKind[];
  onShotKindChange: (kind: CourseTwinVirtualShotKind) => void;
  onSelectClub: (clubId: string) => void;
  aimDirectionDeg: number;
  onAimDirectionChange: (value: number) => void;
  shotNumber: number;
  strokes: number;
  remainingYd: number;
  sync: RoundSyncState["status"];
  onPlay: () => void;
  onOpenDetails: () => void;
}) {
  if (state.status !== "ready" || !state.document || !selectedClub) {
    return (
      <MobileSummaryTray
        title={state.status === "error" ? "My Bag unavailable" : "Loading My Bag"}
        detail={state.error ?? "Loading your saved swings."}
        evidence="Play uses swings from the last 3 months."
        actionLabel="Details"
        onAction={onOpenDetails}
      />
    );
  }

  const aimLimit = courseTwinAimLimitDeg(shotKind);
  const effectiveAim = THREE.MathUtils.clamp(aimDirectionDeg, -aimLimit, aimLimit);
  return (
    <div className={mobileStyles.compactPlayTray}>
      <ShotTypeButtons options={shotKindOptions} selected={shotKind} onSelect={onShotKindChange} />
      <div className={mobileStyles.compactShotToolbar}>
        <label className={mobileStyles.compactClubSelect}>
          <span className="sr-only">Club</span>
          <select
            className={mobileStyles.select}
            aria-label="Club and modelled carry in yards"
            value={selectedClub.clubId}
            onChange={(event) => onSelectClub(event.target.value)}
          >
            {availableClubs.map((club) => (
              <option key={club.clubId} value={club.clubId}>
                {shortClubName(club.clubType).replace(/^(\d) Iron$/i, "$1i")}
                {shotKind === "full" ? " · " + club.carryMedianYd.toFixed(0) + " yd" : ""}
              </option>
            ))}
          </select>
        </label>
        <input
          className={mobileStyles.compactAimRange}
          type="range"
          min={-aimLimit}
          max={aimLimit}
          step={0.5}
          value={effectiveAim}
          aria-label="Shot start direction"
          aria-valuetext={formatMobileAim(effectiveAim)}
          onChange={(event) => onAimDirectionChange(Number(event.target.value))}
        />
        <button
          type="button"
          className={cn(mobileStyles.primaryAction, mobileStyles.compactPlayAction)}
          disabled={sync !== "ready" || shotSource === "unavailable"}
          onClick={onPlay}
          aria-label={`Play ${selectedClub.clubType}`}
        >
          Play
        </button>
      </div>
      <p className="sr-only">
        Shot {shotNumber}. {strokes} {strokes === 1 ? "stroke" : "strokes"}.{" "}
        {remainingYd.toFixed(0)}
        yards to the pin.{" "}
        {shotSource === "unavailable"
          ? "No eligible swing for this shot in the last 3 months."
          : shotSource === "scaled"
            ? "Scaled from one saved full swing."
            : "Random swing from the last 3 months with this club. Newer swings are more likely."}{" "}
        Landing and roll are simulated.
      </p>
    </div>
  );
}

function MobilePuttingControls({
  greenRead,
  hole,
  start,
  puttNumber,
  aimOffsetDeg,
  pacePercent,
  sync,
  verified,
  onAimChange,
  onPaceChange,
  onPlay,
}: {
  greenRead: string | null;
  hole: CourseTwinHole;
  start: CourseTwinPoint;
  puttNumber: number;
  aimOffsetDeg: number;
  pacePercent: number;
  sync: RoundSyncState["status"];
  verified: boolean;
  onAimChange: (value: number) => void;
  onPaceChange: (value: number) => void;
  onPlay: () => void;
}) {
  const distanceFt = Math.hypot(hole.green[0] - start[0], hole.green[2] - start[2]) * 3.280_84;

  return (
    <div className={cn(mobileStyles.playTray, mobileStyles.puttingTray)}>
      <div className={mobileStyles.playMeta}>
        <p className={mobileStyles.playMetaPrimary}>
          {verified ? "Surveyed" : "Approx."} · {greenRead ?? "Reading green"}
        </p>
        <span className="sr-only">
          Putt {puttNumber} · {distanceFt.toFixed(1)} ft to cup
        </span>
      </div>
      <div className={mobileStyles.shotActionRow}>
        <div className={mobileStyles.selectors}>
          <label className={mobileStyles.compactSelect}>
            <span className="sr-only">Putt aim</span>
            <select
              className={mobileStyles.select}
              aria-label="Putt aim"
              value={aimOffsetDeg}
              onChange={(event) => onAimChange(Number(event.target.value))}
            >
              {Array.from(
                new Set([-15, -10, -6, -4, -3, -2, -1, 0, 1, 2, 3, 4, 6, 10, 15, aimOffsetDeg]),
              )
                .sort((a, b) => a - b)
                .map((value) => (
                  <option key={value} value={value}>
                    {value === 0 ? "At cup" : Math.abs(value) + "° " + (value < 0 ? "L" : "R")}
                  </option>
                ))}
            </select>
          </label>
          <label className={mobileStyles.compactSelect}>
            <span className="sr-only">Putt pace</span>
            <select
              className={mobileStyles.select}
              aria-label="Putt pace"
              value={pacePercent}
              onChange={(event) => onPaceChange(Number(event.target.value))}
            >
              {[72, 80, 88, 94, 100, 106, 112, 120, 130, 145].map((value) => (
                <option key={value} value={value}>
                  {value}%
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="button"
          className={mobileStyles.primaryAction}
          disabled={sync === "saving"}
          onClick={onPlay}
        >
          Play putt
        </button>
      </div>
      <p className="sr-only">
        {verified
          ? "Modelled break uses the reviewed survey · outcome is not measured"
          : "Modelled from mapped terrain · approximate, not measured"}
      </p>
    </div>
  );
}

function MobileLiveControls({
  bridge,
  pairingCode,
  strategy,
  selectedClub,
  roundActive,
  onPairingCodeChange,
  onDetect,
  onPair,
  onSelectClub,
  onOpenDetails,
}: {
  bridge: BridgeLoadState;
  pairingCode: string;
  strategy: StrategyLoadState;
  selectedClub: CourseTwinStrategyClub | null;
  roundActive: boolean;
  onPairingCodeChange: (code: string) => void;
  onDetect: () => void;
  onPair: () => void;
  onSelectClub: (clubId: string) => void;
  onOpenDetails: () => void;
}) {
  const connected = bridge.status === "connected";

  if (!connected) {
    const pairing = bridge.status === "available" || bridge.status === "pairing";
    return (
      <div className={mobileStyles.playTray}>
        <div className={mobileStyles.playMeta}>
          <p className={mobileStyles.playMetaPrimary}>Local live bridge</p>
          <p className={mobileStyles.playMetaSecondary}>
            {bridge.status === "detecting"
              ? "Finding bridge…"
              : pairing
                ? "Enter pairing code"
                : "Not connected"}
          </p>
        </div>
        {pairing ? (
          <div className={mobileStyles.shotActionRow}>
            <input
              className={cn(mobileStyles.select, mobileStyles.pairingInput)}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={pairingCode}
              onChange={(event) =>
                onPairingCodeChange(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              aria-label="Six-digit pairing code"
              placeholder="000000"
            />
            <button
              type="button"
              className={mobileStyles.primaryAction}
              disabled={bridge.status === "pairing" || pairingCode.length !== 6}
              onClick={onPair}
            >
              {bridge.status === "pairing" ? "Pairing…" : "Pair"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={mobileStyles.primaryAction}
            disabled={bridge.status === "detecting"}
            onClick={onDetect}
          >
            {bridge.status === "detecting" ? "Finding bridge…" : "Find local bridge"}
          </button>
        )}
        <p className={mobileStyles.provenance}>
          {bridge.error ?? "Pairing stays on this device; no monitor data leaves the computer"}
        </p>
      </div>
    );
  }

  if (!roundActive) {
    return (
      <MobileSummaryTray
        title="Live bridge connected"
        detail="Choose round rules before accepting a measured shot."
        evidence="Launch is measured; flight and course placement are reconstructed."
        actionLabel="Set up round"
        onAction={onOpenDetails}
      />
    );
  }

  return (
    <div className={mobileStyles.playTray}>
      <div className={mobileStyles.playMeta}>
        <p className={mobileStyles.playMetaPrimary}>
          {bridge.launchMonitorConnected ? "Ready for measured shot" : "Bridge paired"}
        </p>
        <p className={mobileStyles.playMetaSecondary}>
          {bridge.launchMonitorConnected ? "Monitor ready" : "Waiting for monitor"}
        </p>
      </div>
      {strategy.status === "ready" && strategy.document && selectedClub ? (
        <label className={mobileStyles.compactSelect}>
          <span className="sr-only">Live club</span>
          <select
            className={mobileStyles.select}
            aria-label="Live club"
            value={selectedClub.clubId}
            onChange={(event) => onSelectClub(event.target.value)}
          >
            {strategy.document.clubs.map((club) => (
              <option key={club.clubId} value={club.clubId}>
                {club.clubType}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <button type="button" className={mobileStyles.secondaryAction} onClick={onOpenDetails}>
          Open live details
        </button>
      )}
      <p className={mobileStyles.provenance}>
        Next launch is measured · flight and course placement are reconstructed
      </p>
    </div>
  );
}

function MobileExploreControls({
  transport,
  onTransportChange,
}: {
  transport: ExploreTransport;
  onTransportChange: (value: ExploreTransport) => void;
}) {
  return (
    <div className={mobileStyles.playTray}>
      <div className={mobileStyles.playMeta}>
        <p className={mobileStyles.playMetaPrimary}>Explore the mapped course</p>
        <p className={mobileStyles.playMetaSecondary}>
          {transport === "walk" ? "Walking" : "Cart"}
        </p>
      </div>
      <div className={mobileStyles.selectors} role="group" aria-label="Explore transport">
        {(["walk", "cart"] as const).map((item) => (
          <button
            key={item}
            type="button"
            className={cn(
              mobileStyles.secondaryAction,
              transport === item && mobileStyles.primaryAction,
            )}
            aria-pressed={transport === item}
            onClick={() => onTransportChange(item)}
          >
            {item === "walk" ? "Walk" : "Cart"}
          </button>
        ))}
      </div>
      <div className={mobileStyles.exploreControls} role="group" aria-label="Explore movement">
        {[
          ["Left", { turn: 1 }],
          ["Forward", { forward: 1 }],
          ["Back", { forward: -1 }],
          ["Right", { turn: -1 }],
        ].map(([label, movement]) => (
          <button
            key={String(label)}
            type="button"
            className={mobileStyles.secondaryAction}
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent("course-twin-roam-step", {
                  detail: movement,
                }),
              );
            }}
          >
            {String(label)}
          </button>
        ))}
      </div>
      <p className={mobileStyles.provenance}>
        Tap to move and turn · movement follows the mapped terrain
      </p>
    </div>
  );
}

function runtimeModeLabel(mode: RuntimeMode) {
  return mode.charAt(0).toUpperCase() + mode.slice(1);
}

function formatMobileAim(directionDeg: number) {
  if (Math.abs(directionDeg) < 0.25) return "Centre";
  return `${Math.abs(directionDeg).toFixed(directionDeg % 1 === 0 ? 0 : 1)}° ${directionDeg < 0 ? "left" : "right"}`;
}

function formatStrategyTarget(aimOffsetYd: number) {
  if (Math.abs(aimOffsetYd) < 0.5) return "Centre line";
  return `${Math.abs(aimOffsetYd).toFixed(0)} yd ${aimOffsetYd < 0 ? "left" : "right"}`;
}

function formatStrategyMissPattern(club: CourseTwinStrategyClub | null) {
  if (!club) return "—";
  const mean = club.shotModel.sideMeanYd;
  const spread = club.shotModel.sideStdDevYd;
  if (Math.abs(mean) < 1.5) return `±${spread.toFixed(0)} yd`;
  return `${Math.abs(mean).toFixed(0)} yd ${mean < 0 ? "L" : "R"} · ±${spread.toFixed(0)}`;
}

function CourseWorld({
  tour,
  golden,
  terrainBounds,
  frame,
  onReady,
  planHole,
  sceneryData,
  presentation,
  manifest,
  terrainSamples,
  sampleTerrain,
  selectedHole,
  selectedShot,
  selectedSimulation,
  followBall,
  completedTracers,
  putting,
  nextShotStart,
  aimStart,
  aimEnd,
  onAimPoint,
  cameraStart,
  cameraEnd,
  cameraUsesShotFraming,
  strategyClub,
  playbackRef,
  cameraView,
  cameraCommand,
  exploreTransport,
  renderQuality,
}: {
  tour: FlightClock | null;
  golden: boolean;
  frame: CourseTwinFrame | null;
  onReady: (value: boolean) => void;
  planHole: CourseTwinHole;
  sceneryData: ReturnType<typeof useCourseTwinContext>;
  terrainBounds: CourseTwinManifest["bounds"];
  presentation: boolean;
  manifest: CourseTwinManifest;
  terrainSamples: Float32Array;
  sampleTerrain: CourseTwinTerrainSampler;
  selectedHole: CourseTwinHole;
  selectedShot: CourseTwinReplayShot | null;
  selectedSimulation: CourseTwinReplaySimulation | null;
  followBall: boolean;
  completedTracers: Array<{
    id: string;
    shotNumber: number;
    simulation: CourseTwinReplaySimulation;
  }>;
  putting: boolean;
  nextShotStart: CourseTwinPoint | null;
  aimStart: CourseTwinPoint | null;
  aimEnd: CourseTwinPoint | null;
  onAimPoint: ((point: CourseTwinPoint) => void) | null;
  cameraStart: CourseTwinPoint;
  cameraEnd: CourseTwinPoint;
  cameraUsesShotFraming: boolean;
  strategyClub: CourseTwinStrategyClub | null;
  playbackRef: PlaybackRef;
  cameraView: CameraView;
  cameraCommand: CameraCommand;
  exploreTransport: ExploreTransport | null;
  renderQuality: Exclude<CourseTwinRenderQuality, "fallback">;
}) {
  useEffect(() => {
    onReady(true);
  }, [onReady]);
  const foreground = useRef<THREE.Group>(null);
  const { context, displayManifest } = sceneryData;
  const gl = useThree((state) => state.gl);
  const evening = useProgressiveCourseImagery(
    golden ? "/course-twins/common/low-sun.webp" : null,
    gl,
  );
  const panorama = useProgressiveCourseImagery("/course-twins/common/summer-sky.webp", gl);
  const grass = useTiledCourseColour(
    renderQuality === "balanced" ? "/course-twins/common/materials/Grass005-Color.jpg" : null,
    gl,
  );
  const mappedFeatures = useMemo(
    () => courseTwinVisualFeatures(displayManifest.features),
    [displayManifest.features],
  );
  const visibleFeatures = useMemo(() => mappedFeatures.map(visualContour), [mappedFeatures]);
  const visualManifest = useMemo(
    () => ({ ...displayManifest, features: visibleFeatures }),
    [displayManifest, visibleFeatures],
  );
  const imageBounds = manifest.terrain.heightmap?.localBounds ?? manifest.bounds;
  const mowingDirections = useMemo(
    () => createMowingDirections(visibleFeatures, manifest.holes, terrainBounds),
    [visibleFeatures, manifest.holes, terrainBounds],
  );
  useEffect(() => () => mowingDirections.dispose(), [mowingDirections]);
  const planSurfaceAt = useMemo(
    () =>
      createCourseTwinSurfaceClassifier(
        {
          features: mappedFeatures,
        },
        selectedHole.holeNumber,
      ),
    [mappedFeatures, selectedHole.holeNumber],
  );
  const sampleRenderedTerrain = useMemo(
    () =>
      manifest.terrain.heightmap
        ? createCourseTwinRenderSampler(
            manifest.terrain.heightmap,
            terrainSamples,
            renderQuality === "high",
          )
        : sampleTerrain,
    [manifest.terrain.heightmap, terrainSamples, renderQuality, sampleTerrain],
  );
  const overlays = useMemo(
    () =>
      visibleFeatures.filter(
        (f) =>
          f.type === "water" ||
          (["green", "tee", "bunker"].includes(f.type) && f.source !== "estimated_centerline"),
      ),
    [visibleFeatures],
  );
  const visibleGround = useMemo(() => {
    const overlayAt = createCourseTwinSurfaceClassifier(
      { features: overlays },
      selectedHole.holeNumber,
    );
    const putting = manifest.puttingSurfaces?.find((s) => s.holeNumber === selectedHole.holeNumber);
    return (x: number, z: number) => {
      const surface = overlayAt(x, z);
      let y =
        sampleRenderedTerrain(x, z) +
        (surface === "rough" ? 0 : surface === "water" ? 0.18 : CUT_CLEARANCE_M);
      if (putting) {
        const b = putting.localBounds;
        if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ)
          y = Math.max(y, sampleTerrain(x, z) + 0.012);
      }
      return y;
    };
  }, [
    overlays,
    manifest.puttingSurfaces,
    selectedHole.holeNumber,
    sampleTerrain,
    sampleRenderedTerrain,
  ]);
  const displaySimulation = useMemo(
    () =>
      selectedSimulation
        ? drapeCourseTwinSimulation(selectedSimulation, sampleTerrain, visibleGround)
        : null,
    [selectedSimulation, sampleTerrain, visibleGround],
  );
  const shotCamera = useMemo(() => {
    if (!frame) return null;
    if (putting && cameraView === "golfer") {
      return frameCourseTwinPutt(
        terrainSurfacePoint(cameraStart, visibleGround, 0),
        terrainSurfacePoint(cameraEnd, visibleGround, 0),
        frame,
        visibleGround,
      );
    }
    const start = terrainSurfacePoint(cameraStart, sampleRenderedTerrain);
    const end = terrainSurfacePoint(cameraEnd, sampleRenderedTerrain);
    if (cameraView === "golfer")
      return frameCourseTwinGolfer(
        start,
        end,
        frame,
        cameraUsesShotFraming ? GOLFER_SHOT_CAMERA : GOLFER_TEE_CAMERA,
        sampleRenderedTerrain,
      );
    const route = cameraUsesShotFraming ? [] : planHole.centerline;
    return frameCourseTwinHole(
      start,
      end,
      route.map((point) => terrainSurfacePoint(point, sampleRenderedTerrain)),
      frame,
      cameraView,
      sampleRenderedTerrain,
    );
  }, [
    cameraStart,
    cameraEnd,
    putting,
    visibleGround,
    cameraUsesShotFraming,
    cameraView,
    frame,
    planHole.centerline,
    sampleRenderedTerrain,
  ]);

  const bunkers = overlays.some((feature) => feature.type === "bunker");
  const sand = useTiledCourseColour(
    bunkers && renderQuality === "balanced"
      ? "/course-twins/common/materials/Ground080-Color.jpg"
      : null,
    gl,
  );
  return (
    <CourseSurfaceDetail bunkers={bunkers}>
      <CourseAtmosphere distance={followBall ? 12 : (shotCamera?.distance ?? 0)} />
      <group
        name="Course landscape"
        userData={
          process.env.NODE_ENV === "development" ? { holes: manifest.holes, sampleTerrain } : {}
        }
      >
        <Terrain
          bounds={terrainBounds}
          mowing={mowingDirections}
          grass={grass}
          manifest={visualManifest}
          samples={terrainSamples}
          onAimPoint={onAimPoint}
          renderQuality={renderQuality}
        />
        <CourseTwinBuildings context={context} />
        <CourseTwinRoads
          terrain={manifest.terrain.heightmap}
          context={context}
          sampleTerrain={sampleRenderedTerrain}
          high={renderQuality === "high"}
        />
        {(manifest.puttingSurfaces ?? [])
          .filter((surface) => surface.holeNumber === selectedHole.holeNumber)
          .map((surface) => (
            <PuttingSurfaceMesh key={surface.holeNumber} surface={surface} />
          ))}
        <CourseTwinSky panorama={panorama} evening={evening} />
        {manifest.course.country !== "Dominican Republic" && (
          <CourseHorizon bounds={terrainBounds} holes={manifest.holes} ground={sampleTerrain} />
        )}
        {cameraView === "golfer" && !exploreTransport && !putting && (
          <CourseTwinTee
            start={cameraStart}
            end={selectedHole.centerline[1] ?? selectedHole.green}
            features={visibleFeatures}
            ground={visibleGround}
            referenceTee={courseTwinGroundPositionsCoincide(
              { x: cameraStart[0], z: cameraStart[2] },
              selectedHole.tee,
            )}
          />
        )}
        {overlays
          .filter((f) => f.type !== "water")
          .map((feature) => (
            <SemanticFeature
              terrain={manifest.terrain.heightmap}
              key={feature.id}
              texture={feature.type === "bunker" ? sand : grass}
              feature={feature}
              sampleTerrain={sampleRenderedTerrain}
              high={renderQuality === "high"}
            />
          ))}
        {
          <InstancedVegetation
            context={context}
            mowing={mowingDirections}
            tropical={manifest.course.country === "Dominican Republic"}
            features={visibleFeatures}
            selectedHole={selectedHole}
            imageBounds={imageBounds}
            cameraStart={cameraStart}
            cameraPosition={shotCamera?.position}
            imageryUrl={manifest.terrain.imagery!.url}
            holes={manifest.holes}
            terrainBounds={terrainBounds}
            sampleTerrain={sampleRenderedTerrain}
            renderQuality={renderQuality}
          />
        }
        <group ref={foreground}>
          {manifest.holes
            .filter((hole) => cameraView === "golfer" || hole === selectedHole)
            .map((hole) => (
              <HoleGeometry
                key={hole.holeNumber}
                hole={hole === selectedHole && strategyClub ? planHole : hole}
                selected={hole === selectedHole}
                dimmed={
                  presentation ||
                  (hole === selectedHole &&
                    (Boolean(selectedShot) ||
                      completedTracers.length > 0 ||
                      Boolean(nextShotStart)))
                }
                showNumber={!presentation && hole === selectedHole && cameraView !== "golfer"}
                showPin={
                  !presentation &&
                  !followBall &&
                  hole === selectedHole &&
                  (cameraView !== "golfer" ||
                    Math.hypot(cameraStart[0] - hole.green[0], cameraStart[2] - hole.green[2]) > 50)
                }
                sampleTerrain={visibleGround}
              />
            ))}
          {selectedShot && displaySimulation ? (
            <>
              <CourseTwinBall
                shot={{ simulation: displaySimulation, playback: playbackRef }}
                ground={visibleGround}
              />
              {followBall ? (
                <FlightRibbon simulation={displaySimulation} playback={playbackRef} />
              ) : (
                !presentation && (
                  <ReplayTracer
                    key={selectedShot.id}
                    simulation={displaySimulation}
                    playback={playbackRef}
                    active
                    label={
                      cameraView === "aerial"
                        ? (selectedShot.holeShotNumber ?? undefined)
                        : undefined
                    }
                  />
                )
              )}
            </>
          ) : null}
          <group visible={!presentation && !followBall}>
            {!followBall &&
              completedTracers.map((tracer) => (
                <ReplayTracer
                  key={tracer.id}
                  simulation={tracer.simulation}
                  playback={1}
                  active={false}
                  label={cameraView === "aerial" ? tracer.shotNumber : undefined}
                  colourOverride={completedTracerColour(tracer.shotNumber)}
                  showCarryMarker={false}
                  showFinishMarker={
                    !nextShotStart ||
                    !courseTwinGroundPositionsCoincide(
                      tracer.simulation.finalPosition,
                      nextShotStart,
                    )
                  }
                />
              ))}
            {nextShotStart ? (
              <NextShotMarker
                position={nextShotStart}
                sampleTerrain={visibleGround}
                teed={courseTwinGroundPositionsCoincide(
                  { x: nextShotStart[0], z: nextShotStart[2] },
                  selectedHole.tee,
                )}
              />
            ) : null}
            {aimStart && aimEnd ? (
              <ShotAimGuide
                start={aimStart}
                end={aimEnd}
                putting={putting}
                sampleTerrain={visibleGround}
              />
            ) : null}
            {strategyClub ? (
              <NextShotMarker position={planHole.tee} sampleTerrain={visibleGround} teed />
            ) : null}
            {strategyClub ? (
              <StrategyLandingCloud
                club={strategyClub}
                aerial={cameraView === "aerial"}
                sampleTerrain={sampleRenderedTerrain}
                surfaceAt={planSurfaceAt}
                hole={planHole}
              />
            ) : null}
          </group>
        </group>
        {tour ? (
          <FlightCamera
            clock={tour}
            terrain={sampleRenderedTerrain}
            hole={strategyClub ? planHole : selectedHole}
          />
        ) : followBall && displaySimulation && frame ? (
          <BallFlightCamera
            address={cameraView === "golfer" ? shotCamera : null}
            simulation={displaySimulation}
            playback={playbackRef}
            ground={visibleGround}
            pin={selectedHole.green}
            frame={frame}
          />
        ) : !exploreTransport && shotCamera && frame ? (
          <>
            <CameraFocus frame={frame} shotCamera={shotCamera} command={cameraCommand} />
            <OrbitControls
              makeDefault
              target={shotCamera.target}
              minDistance={2.4}
              maxDistance={Math.max(950, shotCamera.distance * 1.5)}
              maxPolarAngle={cameraView === "golfer" ? Math.PI / 2 + 0.13 : Math.PI / 2.08}
              enableDamping
            />
          </>
        ) : null}
        <CourseTwinWater
          impact={displaySimulation?.penalty === "water" ? displaySimulation.finalPosition : null}
          playback={playbackRef}
          features={overlays}
          ground={sampleRenderedTerrain}
          foreground={foreground}
          high={renderQuality === "high"}
          panorama={panorama}
          evening={evening}
        />
      </group>
    </CourseSurfaceDetail>
  );
}

function PuttingSurfaceMesh({ surface }: { surface: CourseTwinPuttingSurface }) {
  const relief = useSurfaceRelief();
  const geometry = useMemo(() => {
    const positions = new Float32Array(surface.width * surface.height * 3);
    const uv = new Float32Array(surface.width * surface.height * 2);
    const indices: number[] = [];
    const xSpan = surface.localBounds.maxX - surface.localBounds.minX;
    const zSpan = surface.localBounds.maxZ - surface.localBounds.minZ;
    for (let row = 0; row < surface.height; row += 1) {
      for (let column = 0; column < surface.width; column += 1) {
        const sampleIndex = row * surface.width + column;
        const positionIndex = sampleIndex * 3;
        positions[positionIndex] =
          surface.localBounds.minX + (column / (surface.width - 1)) * xSpan;
        positions[positionIndex + 1] = surface.elevationsM[sampleIndex] + 0.012;
        positions[positionIndex + 2] =
          surface.localBounds.minZ + (row / (surface.height - 1)) * zSpan;
        uv[sampleIndex * 2] = positions[positionIndex] / pbrSurfaceAssets.green.metresPerTile;
        uv[sampleIndex * 2 + 1] =
          positions[positionIndex + 2] / pbrSurfaceAssets.green.metresPerTile;
        if (row < surface.height - 1 && column < surface.width - 1) {
          const nextRow = sampleIndex + surface.width;
          indices.push(
            sampleIndex,
            nextRow,
            sampleIndex + 1,
            sampleIndex + 1,
            nextRow,
            nextRow + 1,
          );
        }
      }
    }
    const mesh = new THREE.BufferGeometry();
    mesh.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    mesh.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    mesh.setIndex(indices);
    mesh.computeVertexNormals();
    return mesh;
  }, [surface]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial
        key={relief?.normalMap.uuid ?? "flat"}
        color="#83ab62"
        {...relief}
        normalScale={[0.56, 0.56]}
        roughness={1}
        onBeforeCompile={courseGrassLighting}
        polygonOffset
        polygonOffsetFactor={-1}
      />
    </mesh>
  );
}

function Terrain({
  bounds,
  mowing,
  grass,
  manifest,
  samples,
  onAimPoint,
  renderQuality,
}: {
  bounds: CourseTwinManifest["bounds"];
  mowing: THREE.CanvasTexture;
  grass: THREE.Texture | null;
  manifest: CourseTwinManifest;
  samples: Float32Array;
  onAimPoint: ((point: CourseTwinPoint) => void) | null;
  renderQuality: Exclude<CourseTwinRenderQuality, "fallback">;
}) {
  const asset = manifest.terrain.heightmap;
  const imagery = manifest.terrain.imagery;
  if (!asset || !imagery) return null;
  if (renderQuality === "balanced")
    return (
      <BalancedTerrain
        highDetailImageryUrl={balancedImageryUrl(manifest.course.id, imagery)}
        bounds={bounds}
        mowing={mowing}
        grass={grass}
        holes={manifest.holes}
        asset={asset}
        samples={samples}
        imageryUrl={imagery.url}
        features={manifest.features}
        onAimPoint={onAimPoint}
      />
    );
  return (
    <LidarTerrain
      bounds={bounds}
      mowingDirections={mowing}
      asset={asset}
      imageryUrl={imagery.url}
      highDetailImageryUrl={courseTwinHighDetailRuntimeUrl(manifest.course.id, imagery)}
      samples={samples}
      features={manifest.features}
      holes={manifest.holes}
      onAimPoint={onAimPoint}
    />
  );
}

function createTerrainGeometry(
  asset: NonNullable<CourseTwinManifest["terrain"]["heightmap"]>,
  samples: Float32Array,
  bounds: CourseTwinManifest["bounds"],
  high: boolean,
) {
  const grid = courseTwinTerrainRenderGrid(asset, samples, high ? "native" : 192, bounds);
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute("position", new THREE.BufferAttribute(grid.positions, 3));
  mesh.setAttribute("uv", new THREE.BufferAttribute(grid.uv, 2));
  mesh.setIndex(new THREE.BufferAttribute(grid.indices, 1));
  mesh.computeVertexNormals();
  return mesh;
}

function BalancedTerrain({
  highDetailImageryUrl,
  bounds,
  mowing,
  holes,
  grass,
  asset,
  samples,
  imageryUrl,
  features,
  onAimPoint,
}: {
  highDetailImageryUrl: string | null;
  bounds: CourseTwinManifest["bounds"];
  mowing: THREE.CanvasTexture;
  grass: THREE.Texture | null;
  holes: CourseTwinHole[];
  asset: NonNullable<CourseTwinManifest["terrain"]["heightmap"]>;
  samples: Float32Array;
  imageryUrl: string;
  features: CourseTwinFeature[];
  onAimPoint: ((point: CourseTwinPoint) => void) | null;
}) {
  const relief = useSurfaceRelief();
  const loadedTexture = useTexture(imageryUrl);
  const sourceImage = loadedTexture.image as HTMLImageElement;
  const gl = useThree((state) => state.gl);
  const saveData =
    typeof navigator !== "undefined" &&
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  const highDetailTexture = useProgressiveCourseImagery(
    !saveData &&
      gl.capabilities.maxTextureSize >= 3072 &&
      Math.max(sourceImage.width, sourceImage.height) < 3072
      ? highDetailImageryUrl
      : null,
    gl,
  );
  const masks = useMemo(
    () => createCourseTwinTerrainMasks(features, holes, bounds),
    [features, holes, bounds],
  );
  useEffect(
    () => () => {
      masks.surface.dispose();
      masks.water.dispose();
    },
    [masks],
  );
  const texture = useMemo(() => {
    const copy = loadedTexture.clone();
    copy.colorSpace = THREE.SRGBColorSpace;
    copy.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    copy.needsUpdate = true;
    return copy;
  }, [loadedTexture, gl]);
  const geometry = useMemo(
    () => createTerrainGeometry(asset, samples, bounds, false),
    [asset, samples, bounds],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      geometry={geometry}
      receiveShadow
      onClick={
        onAimPoint
          ? (event) => {
              if (event.delta > 5) return;
              event.stopPropagation();
              onAimPoint([event.point.x, event.point.y, event.point.z]);
            }
          : undefined
      }
    >
      <meshStandardMaterial
        key={`${grass?.uuid ?? "base"}-${relief?.normalMap.uuid ?? "flat"}`}
        map={highDetailTexture ?? texture}
        {...relief}
        normalScale={[0.8, 0.8]}
        roughness={0.96}
        metalness={0}
        onBeforeCompile={(shader) => {
          courseGrassLighting(shader);
          const { minX, maxX, minZ, maxZ } = bounds;
          shader.uniforms.coursePhotoTransform = {
            value: new THREE.Vector4(...courseTwinPhotoTransform(asset.localBounds, bounds)),
          };
          shader.uniforms.courseSurfaceMask = { value: masks.surface };
          shader.uniforms.courseWaterMask = { value: masks.water };
          shader.uniforms.courseMowingDirections = { value: mowing };
          shader.uniforms.courseTerrainSize = {
            value: new THREE.Vector2(maxX - minX, maxZ - minZ),
          };
          shader.uniforms.courseGrass = { value: grass };
          shader.uniforms.grassStrength = { value: grass ? 1.0 : 0.0 };
          shader.vertexShader =
            "uniform vec2 courseTerrainSize;\n" +
            shader.vertexShader.replace(
              "#include <uv_vertex>",
              `#include <uv_vertex>
            #if defined(USE_NORMALMAP) && defined(USE_ROUGHNESSMAP)
              vNormalMapUv = vRoughnessMapUv = vMapUv * courseTerrainSize / 2.25;
            #endif`,
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              "#include <map_pars_fragment>",
              `#include <map_pars_fragment>
              ${aerialDetailShader}
              uniform vec4 coursePhotoTransform;
              uniform sampler2D courseSurfaceMask;
              uniform sampler2D courseWaterMask;
              uniform sampler2D courseMowingDirections;
              uniform sampler2D courseGrass;
              uniform vec2 courseTerrainSize;
              uniform float grassStrength;`,
            )
            .replace("#include <map_fragment>", balancedCourseColour);
        }}
        customProgramCacheKey={() => "course-balanced-turf-v7"}
      />
    </mesh>
  );
}

function LidarTerrain({
  bounds,
  mowingDirections,
  asset,
  imageryUrl,
  highDetailImageryUrl,
  samples,
  features,
  holes,
  onAimPoint,
}: {
  bounds: CourseTwinManifest["bounds"];
  asset: NonNullable<CourseTwinManifest["terrain"]["heightmap"]>;
  imageryUrl: string;
  mowingDirections: THREE.CanvasTexture;
  highDetailImageryUrl: string | null;
  samples: Float32Array;
  features: CourseTwinFeature[];
  holes: CourseTwinHole[];
  onAimPoint: ((point: CourseTwinPoint) => void) | null;
}) {
  const [
    loadedAerialTexture,
    loadedRoughTexture,
    loadedFairwayTexture,
    loadedGreenTexture,
    loadedBunkerTexture,
    loadedSurfaceNormalAtlas,
    loadedSurfaceRoughnessAtlas,
  ] = useTexture([
    imageryUrl,
    highDetailSurfaceMaps.rough.colour,
    highDetailSurfaceMaps.fairway.colour,
    highDetailSurfaceMaps.green.colour,
    highDetailSurfaceMaps.bunker.colour,
    highDetailSurfaceNormalAtlas,
    highDetailSurfaceRoughnessAtlas,
  ]);
  const masks = useMemo(
    () => createCourseTwinTerrainMasks(features, holes, bounds),
    [features, holes, bounds],
  );
  const { gl } = useThree();
  const maxAnisotropy = gl.capabilities.getMaxAnisotropy();
  const [
    texture,
    roughTexture,
    fairwayTexture,
    greenTexture,
    bunkerTexture,
    surfaceNormalAtlas,
    surfaceRoughnessAtlas,
  ] = useMemo(() => {
    const aerialTexture = loadedAerialTexture.clone();
    aerialTexture.colorSpace = THREE.SRGBColorSpace;
    aerialTexture.wrapS = THREE.ClampToEdgeWrapping;
    aerialTexture.wrapT = THREE.ClampToEdgeWrapping;
    aerialTexture.anisotropy = Math.min(12, maxAnisotropy);
    aerialTexture.needsUpdate = true;

    const surfaceTextures = [
      loadedRoughTexture.clone(),
      loadedFairwayTexture.clone(),
      loadedGreenTexture.clone(),
      loadedBunkerTexture.clone(),
    ];
    for (const surfaceTexture of surfaceTextures) {
      surfaceTexture.colorSpace = THREE.SRGBColorSpace;
      surfaceTexture.wrapS = THREE.RepeatWrapping;
      surfaceTexture.wrapT = THREE.RepeatWrapping;
      surfaceTexture.anisotropy = Math.min(12, maxAnisotropy);
      surfaceTexture.needsUpdate = true;
    }

    const dataTextures = [loadedSurfaceNormalAtlas.clone(), loadedSurfaceRoughnessAtlas.clone()];
    for (const dataTexture of dataTextures) {
      dataTexture.colorSpace = THREE.NoColorSpace;
      dataTexture.wrapS = THREE.RepeatWrapping;
      dataTexture.wrapT = THREE.RepeatWrapping;
      dataTexture.anisotropy = Math.min(12, maxAnisotropy);
      dataTexture.needsUpdate = true;
    }

    return [aerialTexture, ...surfaceTextures, ...dataTextures] as const;
  }, [
    loadedAerialTexture,
    loadedBunkerTexture,
    loadedFairwayTexture,
    loadedGreenTexture,
    loadedRoughTexture,
    loadedSurfaceNormalAtlas,
    loadedSurfaceRoughnessAtlas,
    maxAnisotropy,
  ]);
  const highDetailTexture = useProgressiveCourseImagery(highDetailImageryUrl, gl);
  const aerialTexture = highDetailTexture ?? texture;
  const enhanced = new URLSearchParams(window.location.search).get("scenery") !== "off";
  const sandTexture = useProgressiveCourseImagery(
    enhanced ? "/course-twins/common/blender-v1/sand-colour.webp" : null,
    gl,
  );
  const loadedRoughAo = useProgressiveCourseImagery(
    enhanced ? "/course-twins/common/blender-v1/rough-ao.png" : null,
    gl,
  );
  const roughAo = useMemo(() => {
    if (!loadedRoughAo) return null;
    const copy = loadedRoughAo.clone();
    copy.colorSpace = THREE.NoColorSpace;
    copy.wrapS = copy.wrapT = THREE.RepeatWrapping;
    copy.needsUpdate = true;
    return copy;
  }, [loadedRoughAo]);
  useEffect(() => () => roughAo?.dispose(), [roughAo]);
  const geometry = useMemo(
    () => createTerrainGeometry(asset, samples, bounds, true),
    [asset, samples, bounds],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(
    () => () => {
      texture.dispose();
      roughTexture.dispose();
      fairwayTexture.dispose();
      greenTexture.dispose();
      bunkerTexture.dispose();
      surfaceNormalAtlas.dispose();
      surfaceRoughnessAtlas.dispose();
    },
    [
      bunkerTexture,
      fairwayTexture,
      greenTexture,
      roughTexture,
      surfaceNormalAtlas,
      surfaceRoughnessAtlas,
      texture,
    ],
  );
  useEffect(
    () => () => {
      masks.surface.dispose();
      masks.water.dispose();
    },
    [masks],
  );
  const terrainWidth = bounds.maxX - bounds.minX;
  const terrainDepth = bounds.maxZ - bounds.minZ;
  return (
    <mesh
      geometry={geometry}
      receiveShadow
      onClick={
        onAimPoint
          ? (event) => {
              if (event.delta > 5) return;
              event.stopPropagation();
              onAimPoint([event.point.x, event.point.y, event.point.z]);
            }
          : undefined
      }
    >
      <meshStandardMaterial
        key={`${sandTexture?.uuid ?? "base-surfaces"}-${roughAo?.uuid ?? "no-ao"}`}
        map={aerialTexture}
        normalMap={surfaceNormalAtlas}
        normalScale={new THREE.Vector2(0.36, 0.36)}
        color="#ffffff"
        roughness={0.92}
        metalness={0}
        onBeforeCompile={(shader) => {
          courseGrassLighting(shader);
          if (process.env.NODE_ENV === "development") {
            const modes = ["none", "masks", "albedo", "normals", "roughness", "shadows", "aerial"];
            const debug = Math.max(
              0,
              modes.indexOf(new URLSearchParams(location.search).get("terrainDebug") ?? "none"),
            );
            shader.fragmentShader = shader.fragmentShader.replace(
              "#include <shadowmap_pars_fragment>",
              "#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>",
            );
            shader.fragmentShader = shader.fragmentShader.replace(
              "#include <opaque_fragment>",
              `${debug === 1 ? "outgoingLight = texture2D(courseSurfaceMask,vMapUv).rgb;" : debug === 2 ? "outgoingLight = diffuseColor.rgb;" : debug === 3 ? "outgoingLight = normal * 0.5 + 0.5;" : debug === 4 ? "outgoingLight = vec3(roughnessFactor);" : debug === 5 ? "outgoingLight = vec3(getShadowMask());" : debug === 6 ? "outgoingLight = aerialColour.rgb;" : ""}\n#include <opaque_fragment>`,
            );
          }
          shader.uniforms.courseRoughAo = { value: roughAo ?? roughTexture };
          shader.uniforms.courseRoughAoStrength = { value: roughAo ? 0.32 : 0 };
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <aomap_fragment>",
            `#include <aomap_fragment>
#ifdef USE_MAP
 float roughContact = texture2D(courseRoughAo,vMapUv * courseTerrainSize / 2.0).r;
 reflectedLight.indirectDiffuse *= mix(1.0,roughContact,courseRoughAoStrength * roughWeight * (1.0-smoothstep(30.0,90.0,length(vViewPosition))));
#endif`,
          );
          shader.uniforms.courseSurfaceMask = { value: masks.surface };
          shader.uniforms.courseWaterMask = { value: masks.water };
          shader.uniforms.coursePhotoTransform = {
            value: new THREE.Vector4(...courseTwinPhotoTransform(asset.localBounds, bounds)),
          };
          shader.uniforms.roughColourMap = { value: roughTexture };
          shader.uniforms.fairwayColourMap = { value: fairwayTexture };
          shader.uniforms.greenColourMap = { value: greenTexture };
          shader.uniforms.bunkerColourMap = { value: sandTexture ?? bunkerTexture };
          shader.uniforms.courseMowingDirections = { value: mowingDirections };
          shader.uniforms.courseEnhanced = { value: enhanced ? 1 : 0 };
          shader.uniforms.courseSurfaceRoughnessAtlas = { value: surfaceRoughnessAtlas };
          shader.uniforms.courseTerrainSize = {
            value: new THREE.Vector2(terrainWidth, terrainDepth),
          };
          shader.uniforms.courseSurfaceTileSize = {
            value: new THREE.Vector4(
              highDetailSurfaceMaps.rough.visualMetresPerTile,
              highDetailSurfaceMaps.fairway.visualMetresPerTile,
              highDetailSurfaceMaps.green.visualMetresPerTile,
              highDetailSurfaceMaps.bunker.visualMetresPerTile,
            ),
          };
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <map_pars_fragment>",
            `#include <map_pars_fragment>
${aerialDetailShader}
uniform vec4 coursePhotoTransform;
uniform sampler2D courseRoughAo;
uniform float courseRoughAoStrength;
uniform sampler2D courseSurfaceMask;
uniform sampler2D courseWaterMask;
uniform sampler2D roughColourMap;
uniform sampler2D fairwayColourMap;
uniform sampler2D greenColourMap;
uniform sampler2D bunkerColourMap;
uniform sampler2D courseSurfaceRoughnessAtlas;
uniform sampler2D courseMowingDirections;
uniform float courseEnhanced;
uniform vec2 courseTerrainSize;
uniform vec4 courseSurfaceTileSize;`,
          );
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <map_fragment>",
            `#ifdef USE_MAP
  ${courseAerial}
  vec3 surfaceWeights = texture2D(courseSurfaceMask, vMapUv).rgb;
  vec2 contextWeights = smoothstep(vec2(0.42), vec2(0.58), texture2D(courseWaterMask, vMapUv).rg);
  float mappedGround = max(1.0 - coverage, texture2D(courseWaterMask, vMapUv).b);
  float waterWeight = contextWeights.r;
  if (textureLod(courseWaterMask,vMapUv,0.).r>0.55) discard;
  float teeWeight = contextWeights.g;
  vec2 roughSurfaceCoordinate = vMapUv * courseTerrainSize / courseSurfaceTileSize.x;
  vec2 fairwaySurfaceCoordinate = vMapUv * courseTerrainSize / courseSurfaceTileSize.y;
  vec2 greenSurfaceCoordinate = vMapUv * courseTerrainSize / courseSurfaceTileSize.z;
  vec2 bunkerSurfaceCoordinate = vMapUv * courseTerrainSize / courseSurfaceTileSize.w;
  vec2 roughSurfaceUv = fract(roughSurfaceCoordinate);
  vec2 fairwaySurfaceUv = fract(fairwaySurfaceCoordinate);
  vec2 greenSurfaceUv = fract(greenSurfaceCoordinate);
  vec2 bunkerSurfaceUv = fract(bunkerSurfaceCoordinate);
  vec3 roughColour = texture2D(roughColourMap, roughSurfaceCoordinate).rgb;
  vec3 fairwayColour = texture2D(fairwayColourMap, fairwaySurfaceCoordinate).rgb;
  vec3 greenColour = texture2D(greenColourMap, greenSurfaceCoordinate).rgb;
  vec3 bunkerColour = texture2D(bunkerColourMap, bunkerSurfaceCoordinate).rgb;
  float roughWeight = clamp(
    1.0 - surfaceWeights.r - surfaceWeights.g - surfaceWeights.b,
    0.0,
    1.0
  );
  float surfaceDetailNearness = 1.0 - smoothstep(160.0, 780.0, length(vViewPosition));
  vec3 roughSurfaceColour = clamp((roughColour - vec3(0.33)) * 1.42 + vec3(0.33), 0.0, 1.0);
  vec3 fairwaySurfaceColour = clamp(
    (fairwayColour - vec3(0.47)) * 1.38 + vec3(0.47),
    0.0,
    1.0
  );
  vec3 greenSurfaceColour = clamp((greenColour - vec3(0.47)) * 1.14 + vec3(0.47), 0.0, 1.0);
  vec3 bunkerSurfaceColour = clamp((bunkerColour - vec3(0.63)) * 1.42 + vec3(0.63), 0.0, 1.0);
  float aerialLuma = dot(aerialColour.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 gradedAerial = mix(vec3(aerialLuma), aerialColour.rgb, 0.72) * vec3(1.14, 1.09, 0.98);
  gradedAerial = pow(clamp((gradedAerial - 0.5) * 1.02 + 0.518, 0.0, 1.0), vec3(0.9));
  vec3 courseColour = mix(
    gradedAerial,
    mix(roughSurfaceColour * vec3(0.88, 0.91, 0.79), vec3(0.18, 0.225, 0.095) * (0.72 + dot(roughColour, vec3(0.2126, 0.7152, 0.0722)) * 0.9), 0.64),
    roughWeight * mix(0.48, 0.68, surfaceDetailNearness)
  );
  courseColour = mix(courseColour, vec3(0.105,0.215,0.060) * (0.84 + dot(roughColour,vec3(0.2126,0.7152,0.0722))*0.42), mappedGround * roughWeight * 0.86);
  courseColour = mix(
    courseColour,
    mix(fairwaySurfaceColour * vec3(0.86, 0.93, 0.79), vec3(0.163, 0.349, 0.092) * (0.84 + dot(fairwayColour, vec3(0.2126, 0.7152, 0.0722)) * 0.4), 0.72),
    sqrt(surfaceWeights.r) * 0.97
  );
  courseColour = mix(
    courseColour,
    mix(greenSurfaceColour * vec3(0.85, 0.95, 0.8), vec3(0.19, 0.34, 0.115) * (0.94 + dot(greenColour, vec3(0.2126, 0.7152, 0.0722)) * 0.12), 0.86),
    surfaceWeights.g * 0.98
  );
  courseColour = mix(
    courseColour,
    mix(bunkerSurfaceColour, vec3(0.62, 0.55, 0.40) * (0.90 + dot(bunkerColour, vec3(0.2126,0.7152,0.0722)) * 0.2), 0.88),
    surfaceWeights.b * 0.99
  );
  mat2 courseSurfaceDetailRotation = mat2(0.8, -0.6, 0.6, 0.8);
  vec2 roughFineCoordinate = courseSurfaceDetailRotation * roughSurfaceCoordinate * 1.35 + vec2(0.19, 0.43);
  vec2 fairwayFineCoordinate = courseSurfaceDetailRotation * fairwaySurfaceCoordinate * 1.85 + vec2(0.37, 0.11);
  vec2 greenFineCoordinate = courseSurfaceDetailRotation * greenSurfaceCoordinate * 1.35 + vec2(0.63, 0.29);
  vec2 bunkerFineCoordinate = courseSurfaceDetailRotation * bunkerSurfaceCoordinate * 1.55 + vec2(0.73, 0.31);
  vec3 roughFineColour = texture2D(roughColourMap, roughFineCoordinate).rgb;
  vec3 fairwayFineColour = texture2D(fairwayColourMap, fairwayFineCoordinate).rgb;
  vec3 greenFineColour = texture2D(greenColourMap, greenFineCoordinate).rgb;
  vec3 bunkerFineColour = texture2D(bunkerColourMap, bunkerFineCoordinate).rgb;
  float roughFineLuma = dot(roughFineColour, vec3(0.2126, 0.7152, 0.0722));
  float fairwayFineLuma = dot(fairwayFineColour, vec3(0.2126, 0.7152, 0.0722));
  float greenFineLuma = dot(greenFineColour, vec3(0.2126, 0.7152, 0.0722));
  float bunkerFineLuma = dot(bunkerFineColour, vec3(0.2126, 0.7152, 0.0722));
  float roughFineFootprint = max(fwidth(roughFineCoordinate.x), fwidth(roughFineCoordinate.y));
  float fairwayFineFootprint = max(fwidth(fairwayFineCoordinate.x), fwidth(fairwayFineCoordinate.y));
  float greenFineFootprint = max(fwidth(greenFineCoordinate.x), fwidth(greenFineCoordinate.y));
  float bunkerFineFootprint = max(fwidth(bunkerFineCoordinate.x), fwidth(bunkerFineCoordinate.y));
  float roughFineVisible = (1.0 - smoothstep(0.04, 0.115, roughFineFootprint)) * surfaceDetailNearness;
  float fairwayFineVisible = (1.0 - smoothstep(0.04, 0.115, fairwayFineFootprint)) * surfaceDetailNearness;
  float greenFineVisible = (1.0 - smoothstep(0.04, 0.115, greenFineFootprint)) * surfaceDetailNearness;
  float bunkerFineVisible = (1.0 - smoothstep(0.04, 0.115, bunkerFineFootprint)) * surfaceDetailNearness;
  float roughFineGrain = clamp(
    1.0 + (roughFineLuma - 0.33) * 0.72,
    0.82,
    1.18
  );
  float fairwayFineGrain = clamp(
    1.0 + (fairwayFineLuma - 0.195) * 2.0,
    0.84,
    1.16
  );
  float greenFineGrain = clamp(
    1.0 + (greenFineLuma - 0.194) * 1.2,
    0.92,
    1.08
  );
  float bunkerFineGrain = clamp(
    1.0 + (bunkerFineLuma - 0.356) * 1.3,
    0.82,
    1.18
  );
  courseColour = mix(
    courseColour,
    roughFineColour * vec3(0.88, 0.91, 0.79),
    roughWeight * roughFineVisible * 0.18
  );
  courseColour = mix(
    courseColour,
    fairwayFineColour * vec3(0.86, 0.93, 0.79),
    surfaceWeights.r * fairwayFineVisible * 0.16
  );
  courseColour = mix(
    courseColour,
    greenFineColour * vec3(0.85, 0.95, 0.8),
    surfaceWeights.g * greenFineVisible * 0.08
  );
  courseColour = mix(
    courseColour,
    bunkerFineColour * vec3(1.04, 0.98, 0.88),
    surfaceWeights.b * bunkerFineVisible * 0.2
  );
  courseColour *= mix(
    1.0,
    roughFineGrain,
    roughWeight * roughFineVisible * 0.82
  );
  courseColour *= mix(
    1.0,
    fairwayFineGrain,
    surfaceWeights.r * fairwayFineVisible * 0.72
  );
  courseColour *= mix(
    1.0,
    greenFineGrain,
    surfaceWeights.g * greenFineVisible * 0.35
  );
  courseColour *= mix(
    1.0,
    bunkerFineGrain,
    surfaceWeights.b * bunkerFineVisible * 0.82
  );
  float patchLight = dot(texture2D(roughColourMap,roughSurfaceCoordinate/9.0).rgb,vec3(0.2126,0.7152,0.0722));
  float finePatch = dot(texture2D(fairwayColourMap,fairwaySurfaceCoordinate/5.0).rgb,vec3(0.2126,0.7152,0.0722));
  float field = clamp((patchLight-0.09)*2.1+(finePatch-0.195)*1.48,-0.22,0.24);
  courseColour *= 1.0 + field*(1.0-surfaceWeights.b)*(1.0-waterWeight);
  ${courseTurfCut}
  // Low-frequency albedo variation remains visible above the fine-grass fade.
  // It changes reflectance only; source elevations and boundaries are untouched.
  vec2 broadUv = vMapUv * courseTerrainSize / 85.0;
  float broadTurf = dot(textureLod(roughColourMap, broadUv, 6.0).rgb, vec3(0.2126,0.7152,0.0722));
  float broadTurf2 = dot(textureLod(roughColourMap, broadUv * 0.37 + vec2(0.27,0.61), 6.0).rgb, vec3(0.2126,0.7152,0.0722));
  // Coarse mip levels retain metre-scale patches rather than enlarged grass blades.
  // Grass001 mean luminance is 0.090 in linear space (not 0.35 sRGB).
  courseColour *= 1.0 + clamp((broadTurf + broadTurf2 - 0.18) * 2.0, -0.085, 0.085) * (1.0-surfaceWeights.b) * (1.0-waterWeight);
  // Contact shading follows the existing semantic mask; geometry/depth stays untouched.
  float bunkerEdge = surfaceWeights.b * (1.0 - smoothstep(0.48, 0.94, surfaceWeights.b));
  courseColour *= 1.0 - bunkerEdge * 0.2;
  vec2 collarOffset = vec2(1.5) / courseTerrainSize;
  float greenNeighbour = max(max(texture2D(courseSurfaceMask, vMapUv + vec2(collarOffset.x,0.0)).g, texture2D(courseSurfaceMask, vMapUv - vec2(collarOffset.x,0.0)).g), max(texture2D(courseSurfaceMask, vMapUv + vec2(0.0,collarOffset.y)).g, texture2D(courseSurfaceMask, vMapUv - vec2(0.0,collarOffset.y)).g));
  float collar = smoothstep(0.4,0.6,greenNeighbour) * (1.0 - surfaceWeights.g) * (1.0-surfaceWeights.b) * (1.0-waterWeight);
  courseColour = mix(courseColour, vec3(0.105,0.205,0.055), collar * 0.22);
  float greenEdge = surfaceWeights.g * (1.0 - smoothstep(0.38, 0.9, surfaceWeights.g));
  courseColour *= 1.0 - greenEdge * 0.11;
  float teeCut = 0.97 + 0.03 * sin(vMapUv.x * courseTerrainSize.x * 1.4);
  courseColour = mix(courseColour, vec3(0.20, 0.36, 0.15) * teeCut, teeWeight);
  courseColour = mix(courseColour, vec3(0.017, 0.06, 0.052), waterWeight);
  courseColour = pow(max(courseColour, vec3(0.0)), vec3(0.98));
  diffuseColor *= vec4(courseColour, aerialColour.a);
#endif`,
          );
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <normal_fragment_maps>",
            `#include <normal_fragment_maps>
#ifdef USE_NORMALMAP_TANGENTSPACE
  vec3 courseNormalWeights = texture2D(courseSurfaceMask, vMapUv).rgb;
  float courseRoughWeight = clamp(
    1.0 - courseNormalWeights.r - courseNormalWeights.g - courseNormalWeights.b,
    0.0,
    1.0
  );
  vec2 courseRoughNormalUv = roughSurfaceUv * 0.496 + vec2(0.002, 0.502);
  vec2 courseFairwayNormalUv = fairwaySurfaceUv * 0.496 + vec2(0.502, 0.502);
  vec2 courseGreenNormalUv = greenSurfaceUv * 0.496 + vec2(0.002, 0.002);
  vec2 courseBunkerNormalUv = bunkerSurfaceUv * 0.496 + vec2(0.502, 0.002);
  vec3 courseRoughNormal = textureGrad(normalMap, courseRoughNormalUv, dFdx(roughSurfaceCoordinate) * 0.496, dFdy(roughSurfaceCoordinate) * 0.496).xyz * 2.0 - 1.0;
  vec3 courseFairwayNormal = textureGrad(normalMap, courseFairwayNormalUv, dFdx(fairwaySurfaceCoordinate) * 0.496, dFdy(fairwaySurfaceCoordinate) * 0.496).xyz * 2.0 - 1.0;
  vec3 courseGreenNormal = textureGrad(normalMap, courseGreenNormalUv, dFdx(greenSurfaceCoordinate) * 0.496, dFdy(greenSurfaceCoordinate) * 0.496).xyz * 2.0 - 1.0;
  vec3 courseBunkerNormal = textureGrad(normalMap, courseBunkerNormalUv, dFdx(bunkerSurfaceCoordinate) * 0.496, dFdy(bunkerSurfaceCoordinate) * 0.496).xyz * 2.0 - 1.0;
  courseRoughNormal.xy *= 0.95;
  courseFairwayNormal.xy *= 0.66;
  courseGreenNormal.xy *= 0.14;
  courseBunkerNormal.xy *= 0.78;
  vec3 courseBlendedNormal = normalize(
    courseRoughNormal * courseRoughWeight +
    courseFairwayNormal * courseNormalWeights.r +
    courseGreenNormal * courseNormalWeights.g +
    courseBunkerNormal * courseNormalWeights.b
  );
  courseBlendedNormal.xy *= 1.0 - smoothstep(25.0, 100.0, length(vViewPosition));
  normal = normalize(tbn * courseBlendedNormal);
#endif`,
          );
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <roughnessmap_fragment>",
            `float roughnessFactor = roughness;
  vec3 courseRoughnessWeights = texture2D(courseSurfaceMask, vMapUv).rgb;
  float courseRoughnessRoughWeight = clamp(
    1.0 - courseRoughnessWeights.r - courseRoughnessWeights.g - courseRoughnessWeights.b,
    0.0,
    1.0
  );
  vec2 courseRoughRoughnessUv = roughSurfaceUv * 0.496 + vec2(0.002, 0.502);
  vec2 courseFairwayRoughnessUv = fairwaySurfaceUv * 0.496 + vec2(0.502, 0.502);
  vec2 courseGreenRoughnessUv = greenSurfaceUv * 0.496 + vec2(0.002, 0.002);
  vec2 courseBunkerRoughnessUv = bunkerSurfaceUv * 0.496 + vec2(0.502, 0.002);
  float courseSurfaceRoughness =
    textureGrad(courseSurfaceRoughnessAtlas, courseRoughRoughnessUv, dFdx(roughSurfaceCoordinate) * 0.496, dFdy(roughSurfaceCoordinate) * 0.496).g * courseRoughnessRoughWeight +
    textureGrad(courseSurfaceRoughnessAtlas, courseFairwayRoughnessUv, dFdx(fairwaySurfaceCoordinate) * 0.496, dFdy(fairwaySurfaceCoordinate) * 0.496).g * courseRoughnessWeights.r +
    textureGrad(courseSurfaceRoughnessAtlas, courseGreenRoughnessUv, dFdx(greenSurfaceCoordinate) * 0.496, dFdy(greenSurfaceCoordinate) * 0.496).g * courseRoughnessWeights.g +
    textureGrad(courseSurfaceRoughnessAtlas, courseBunkerRoughnessUv, dFdx(bunkerSurfaceCoordinate) * 0.496, dFdy(bunkerSurfaceCoordinate) * 0.496).g * courseRoughnessWeights.b;
  roughnessFactor *= mix(1.0, courseSurfaceRoughness, 1.0 - smoothstep(25.0, 100.0, length(vViewPosition)));`,
          );
        }}
        customProgramCacheKey={() => "course-twin-terrain-splat-v12-photo-cut"}
      />
    </mesh>
  );
}

function createCourseTwinTerrainMasks(
  features: CourseTwinFeature[],
  holes: CourseTwinHole[],
  bounds: CourseTwinManifest["bounds"],
) {
  features = courseTwinVisualFeatures(features);
  const size = 2048;
  const surfaceSource = document.createElement("canvas");
  const waterSource = document.createElement("canvas");
  surfaceSource.width = size;
  surfaceSource.height = size;
  waterSource.width = size;
  waterSource.height = size;
  const surfaceContext = surfaceSource.getContext("2d");
  const waterContext = waterSource.getContext("2d");
  if (!surfaceContext || !waterContext) throw new Error("Course surface masks are unavailable.");
  surfaceContext.fillStyle = "#000000";
  surfaceContext.fillRect(0, 0, size, size);
  waterContext.fillStyle = "#000000";
  waterContext.fillRect(0, 0, size, size);

  const orderedTypes: Array<{ type: CourseTwinFeature["type"]; colour: string }> = [
    { type: "fairway", colour: "#ff0000" },
    { type: "tee", colour: "#000000" },
    { type: "green", colour: "#00ff00" },
    { type: "bunker", colour: "#0000ff" },
  ];
  for (const { type, colour } of orderedTypes) {
    surfaceContext.fillStyle = colour;
    for (const feature of features.filter((candidate) => candidate.type === type)) {
      const estimated = feature.source === "estimated_centerline";
      const hole =
        estimated && type === "fairway"
          ? holes.find((h) => h.holeNumber === feature.holeNumber)
          : null;
      surfaceContext.save();
      surfaceContext.globalAlpha = hole ? 0.002 : estimated ? 0.32 : 1;
      drawCourseTwinMaskFeature(surfaceContext, feature, bounds, size);
      if (type === "bunker" && feature.source !== "estimated_centerline") {
        // The antialiased sand mesh owns the visible edge. Keep its coarse
        // underlay slightly inset so bilinear filtering cannot create a halo.
        surfaceContext.strokeStyle = "#000000";
        surfaceContext.lineWidth = 2.5;
        surfaceContext.lineJoin = "round";
        surfaceContext.stroke();
      }
      if (hole) {
        // Feather the decorative cut inside the estimate. Never use this
        // presentation mask to classify a shot or imply a surveyed boundary.
        surfaceContext.clip("evenodd");
        drawCentrelineCut(surfaceContext, hole, bounds, size);
      }
      surfaceContext.restore();
    }
  }
  waterContext.fillStyle = "#0000ff";
  for (const feature of features.filter(
    (f) =>
      (f.type === "rough" || f.type === "course_boundary") && f.source !== "estimated_centerline",
  )) {
    drawCourseTwinMaskFeature(waterContext, feature, bounds, size);
  }
  waterContext.fillStyle = "#00ff00";
  for (const feature of features.filter((candidate) => candidate.type === "tee")) {
    drawCourseTwinMaskFeature(waterContext, feature, bounds, size);
  }
  waterContext.fillStyle = "#ff0000";
  for (const feature of features.filter((candidate) => candidate.type === "water")) {
    drawCourseTwinMaskFeature(waterContext, feature, bounds, size);
  }

  return {
    surface: featherCourseTwinMask(surfaceSource, 0.2),
    water: featherCourseTwinMask(waterSource, 0.35),
  };
}

function createMowingDirections(
  features: CourseTwinFeature[],
  holes: CourseTwinHole[],
  bounds: CourseTwinManifest["bounds"],
) {
  const canvas = document.createElement("canvas");
  const size = 1024;
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "rgb(128,128,0)";
  context.fillRect(0, 0, size, size);
  for (const feature of features.filter((f) => f.type === "fairway")) {
    const ring = feature.rings[0];
    if (!ring?.length) continue;
    const x = ring.reduce((sum, p) => sum + p[0], 0) / ring.length;
    const z = ring.reduce((sum, p) => sum + p[2], 0) / ring.length;
    const hole =
      holes.find((h) => h.holeNumber === feature.holeNumber) ??
      [...holes].sort(
        (a, b) =>
          Math.hypot((a.tee[0] + a.green[0]) / 2 - x, (a.tee[2] + a.green[2]) / 2 - z) -
          Math.hypot((b.tee[0] + b.green[0]) / 2 - x, (b.tee[2] + b.green[2]) / 2 - z),
      )[0];
    if (!hole) continue;
    const dx = hole.green[0] - hole.tee[0],
      dz = hole.green[2] - hole.tee[2];
    const length = Math.hypot(dx, dz) || 1;
    context.fillStyle = `rgb(${Math.round(((-dz / length) * 0.5 + 0.5) * 255)},${Math.round(((-dx / length) * 0.5 + 0.5) * 255)},0)`;
    drawCourseTwinMaskFeature(context, feature, bounds, size);
    context.strokeStyle = context.fillStyle;
    context.lineWidth = 4;
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

function drawCourseTwinMaskFeature(
  context: CanvasRenderingContext2D,
  feature: CourseTwinFeature,
  bounds: CourseTwinManifest["bounds"],
  size: number,
) {
  const width = Math.max(1, bounds.maxX - bounds.minX);
  const depth = Math.max(1, bounds.maxZ - bounds.minZ);
  context.beginPath();
  for (const ring of feature.rings) {
    if (ring.length < 3) continue;
    ring.forEach((point, index) => {
      const x = ((point[0] - bounds.minX) / width) * size;
      const y = ((point[2] - bounds.minZ) / depth) * size;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
  }
  context.fill("evenodd");
}

function featherCourseTwinMask(source: HTMLCanvasElement, blurPx: number) {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Course surface mask feathering is unavailable.");
  context.fillStyle = "#000000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.filter = `blur(${blurPx}px)`;
  context.drawImage(source, 0, 0);
  context.filter = "none";
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function SemanticFeature({
  texture,
  high,
  terrain,
  feature,
  sampleTerrain,
}: {
  texture: THREE.Texture | null;
  high: boolean;
  terrain?: CourseTwinTerrainAsset | null;
  feature: CourseTwinFeature;
  sampleTerrain: CourseTwinTerrainSampler;
}) {
  const geometry = useMemo(
    () =>
      terrain && feature.rings[0]?.length
        ? buildCourseSurface(
            feature,
            terrain,
            high,
            sampleTerrain,
            isPbrSurface(feature.type) ? pbrSurfaceAssets[feature.type].metresPerTile : 1,
          )
        : null,
    [feature, terrain, high, sampleTerrain],
  );
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry ? (
    <mesh geometry={geometry} receiveShadow>
      {high ? (
        <DetailedSemanticTurfMaterial type={feature.type} />
      ) : (
        <CutTurfMaterial texture={texture} type={feature.type} />
      )}
    </mesh>
  ) : null;
}

function DetailedSemanticTurfMaterial({ type }: { type: CourseTwinFeature["type"] }) {
  // Reuse the terrain's already loaded textures; no additional material downloads.
  const loadedTexture = useTexture(
    type === "bunker"
      ? highDetailSurfaceMaps.bunker.colour
      : type === "tee"
        ? highDetailSurfaceMaps.fairway.colour
        : highDetailSurfaceMaps.green.colour,
  );
  const texture = useMemo(() => {
    const copy = loadedTexture.clone();
    copy.colorSpace = THREE.SRGBColorSpace;
    copy.wrapS = copy.wrapT = THREE.RepeatWrapping;
    copy.needsUpdate = true;
    return copy;
  }, [loadedTexture]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <CutTurfMaterial texture={texture} type={type} />;
}

function CutTurfMaterial({
  texture,
  type,
}: {
  texture: THREE.Texture | null;
  type: CourseTwinFeature["type"];
}) {
  const sand = type === "bunker";
  const relief = useSurfaceRelief(sand);
  const strength = sand ? 1.45 : type === "tee" ? 0.87 : 0.56;
  return (
    <meshStandardMaterial
      key={`${texture?.uuid ?? "base"}-${relief?.normalMap.uuid ?? "flat"}`}
      map={texture}
      color={sand ? "#e6d7b6" : type === "tee" ? "#6b954e" : "#83ab62"}
      {...relief}
      normalScale={[strength, strength]}
      roughness={sand ? 0.97 : 1}
      polygonOffset
      polygonOffsetFactor={-1}
      polygonOffsetUnits={-2}
      onBeforeCompile={(shader) => courseTwinCutMaterial(shader, type)}
      customProgramCacheKey={() => "mapped-cut-" + type}
    />
  );
}

function isPbrSurface(type: CourseTwinFeature["type"]): type is PbrSurfaceType {
  return type in pbrSurfaceAssets;
}

function InstancedVegetation({
  context,
  imageBounds,
  cameraStart,
  mowing,
  imageryUrl,
  cameraPosition,
  selectedHole,
  tropical,
  features,
  holes,
  terrainBounds,
  sampleTerrain,
  renderQuality,
}: {
  context: ReturnType<typeof useCourseTwinContext>["context"];
  mowing: THREE.CanvasTexture;
  imageryUrl: string;
  imageBounds: CourseTwinManifest["bounds"];
  cameraStart: CourseTwinPoint;
  cameraPosition?: CourseTwinPoint;
  selectedHole: CourseTwinHole;
  tropical: boolean;
  features: CourseTwinFeature[];
  holes: CourseTwinHole[];
  terrainBounds: CourseTwinManifest["bounds"];
  sampleTerrain: CourseTwinTerrainSampler;
  renderQuality: Exclude<CourseTwinRenderQuality, "fallback">;
}) {
  const gl = useThree((state) => state.gl);
  const palmTexture = useProgressiveCourseImagery(
    tropical ? "/course-twins/common/blender-v1/palm-billboard.png" : null,
    gl,
  );
  const palmCrown = useProgressiveCourseImagery(
    tropical ? "/course-twins/common/palm-crown.webp" : null,
    gl,
  );
  const aerialTexture = useTexture(imageryUrl);
  const foliage = useMemo(() => {
    if (!(aerialTexture.image instanceof HTMLImageElement)) return null;
    const size = 384;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    try {
      context.drawImage(aerialTexture.image, 0, 0, size, size);
      const image = context.getImageData(0, 0, size, size);
      return { size, pixels: image.data, image };
    } catch {
      return null;
    }
  }, [aerialTexture]);
  const clear = useMemo(() => meadowClearance(features, context), [features, context]);
  const meadow = useMemo(
    () => fairwayMeadow(selectedHole, features, clear, sampleTerrain, renderQuality === "high"),
    [selectedHole, features, clear, sampleTerrain, renderQuality],
  );
  const {
    trees: placements,
    bushes,
    grass,
    distant,
  } = useMemo(
    () =>
      courseTwinHoleVegetation(
        features,
        holes,
        selectedHole,
        terrainBounds,
        sampleTerrain,
        renderQuality === "high",
        foliage,
        imageBounds,
      ),
    [
      features,
      holes,
      selectedHole,
      renderQuality,
      sampleTerrain,
      terrainBounds,
      foliage,
      imageBounds,
    ],
  );
  const trees = useMemo(
    () =>
      visibleCourseTwinTrees(
        placements.filter((p) => clear(p.x, p.z) && clearsTeeView(p, holes, 6)),
        cameraPosition,
        terrainSurfacePoint(cameraStart, sampleTerrain),
      ),
    [placements, cameraPosition, cameraStart, sampleTerrain, clear, holes],
  );
  const enhanced = new URLSearchParams(location.search).get("scenery") !== "off";
  const sun = useCourseSun();
  useLayoutEffect(() => {
    drawWoodlandShade(mowing, terrainBounds, trees, sun);
  }, [mowing, terrainBounds, trees, sun]);
  const crown = useProgressiveCourseImagery(
    enhanced && !tropical ? "/course-twins/common/oak-crown.webp" : null,
    gl,
  );
  const oak = useProgressiveCourseImagery(
    tropical ? null : "/course-twins/common/vegetation/high-detail/tree-oak-hq.webp?v=1",
    gl,
    treeBillboards[0].url,
  );
  const sycamore = useProgressiveCourseImagery(
    !tropical ? "/course-twins/common/vegetation/high-detail/tree-sycamore-hq.webp?v=1" : null,
    gl,
  );
  const bushTexture = useProgressiveCourseImagery(
    "/course-twins/common/vegetation/high-detail/shrub-hawthorn-hq.webp?v=1",
    gl,
    bushBillboards[0].url,
  );

  // Keep one bounded set of distant crowns. On courses without mapped tree
  // rings, use the photo's own bounds rather than the extended terrain bounds.
  const skyline = useMemo(() => {
    const outer = distant.filter((t) => clear(t.x, t.z));
    const capacity = renderQuality === "high" ? 1400 : 820;
    if (
      !foliage ||
      tropical ||
      outer.length >= capacity ||
      features.some((f) => f.type === "trees")
    )
      return outer;
    const extra = surroundingCanopy(foliage.image, imageBounds, selectedHole, clear, sampleTerrain);
    return [...outer, ...extra.slice(0, capacity - outer.length)];
  }, [
    clear,
    distant,
    features,
    foliage,
    imageBounds,
    renderQuality,
    sampleTerrain,
    selectedHole,
    tropical,
  ]);
  if (trees.length === 0 && bushes.length === 0 && !skyline.length && !meadow.length) return null;
  return (
    <group>
      <BlenderVegetation
        key={`grass-${renderQuality}`}
        asset="rough_grass"
        instances={grass}
        high={renderQuality === "high"}
        fallback={() => null}
      />
      {enhanced && meadow.length > 0 && (
        <BlenderVegetation
          key={`fescue-${renderQuality}`}
          asset="fescue"
          instances={meadow}
          high={renderQuality === "high"}
          fallback={() => null}
        />
      )}
      {enhanced && (tropical ? palmTexture : oak) && (
        <FoliageLayer
          layer="distant"
          texture={(tropical ? palmTexture : oak)!}
          instances={skyline}
        />
      )}
      {palmCrown && <FoliageLayer texture={palmCrown} layer="fronds" instances={trees} />}
      <BlenderVegetation
        key={`trees-${renderQuality}-${tropical}`}
        asset={tropical ? "palm" : enhanced ? "park_oak" : "tree_small_02"}
        instances={trees}
        high={renderQuality === "high"}
        detail={crown ? (near) => <BranchLeaves texture={crown} instances={near} /> : undefined}
        fallback={(far) =>
          tropical ? (
            palmTexture && <FoliageLayer texture={palmTexture} layer="palm" instances={far} />
          ) : (
            <>
              {oak && (
                <FoliageLayer
                  texture={oak}
                  layer="tree"
                  instances={sycamore ? far.filter((p) => p.variant !== 1) : far}
                />
              )}
              {sycamore && (
                <FoliageLayer
                  texture={sycamore}
                  layer="tree"
                  instances={far.filter((p) => p.variant === 1)}
                />
              )}
              {crown && <FoliageLayer texture={crown} layer="top" instances={far} />}
            </>
          )
        }
      />
      <BlenderVegetation
        key={`bushes-${renderQuality}`}
        asset="shrub_04"
        instances={bushes}
        high={renderQuality === "high"}
        fallback={(far) =>
          bushTexture && <FoliageLayer texture={bushTexture} layer="shrub" instances={far} />
        }
        detail={
          bushTexture
            ? (near) => <FoliageLayer texture={bushTexture} layer="shrub" instances={near} />
            : undefined
        }
      />
    </group>
  );
}

function HoleGeometry({
  hole,
  selected,
  dimmed,
  showNumber,
  showPin,
  sampleTerrain,
}: {
  hole: CourseTwinHole;
  selected: boolean;
  dimmed: boolean;
  showNumber: boolean;
  showPin: boolean;
  sampleTerrain: CourseTwinTerrainSampler;
}) {
  const points = hole.centerline.map((point) => terrainSurfacePoint(point, sampleTerrain, 0.08));
  const tee = terrainSurfacePoint(hole.tee, sampleTerrain, 0.08);
  const green = terrainSurfacePoint(hole.green, sampleTerrain, 0);
  return (
    <group>
      {showNumber && !dimmed ? (
        <Line points={points} color="#ffffff" lineWidth={1.65} transparent opacity={0.65} />
      ) : null}
      {showNumber && !dimmed ? <HoleNumberMarker position={tee} number={hole.holeNumber} /> : null}
      {showPin ? <CourseMarker kind="flag" position={green} /> : null}
      {selected ? <HoleFlag position={green} ground={sampleTerrain} marker={showPin} /> : null}
    </group>
  );
}

function NextShotMarker({
  position,
  sampleTerrain,
  teed,
}: {
  position: CourseTwinPoint;
  sampleTerrain: CourseTwinTerrainSampler;
  teed: boolean;
}) {
  const [x, , z] = position;
  const base = sampleTerrain(x, z);
  const teeHeight = teed ? 0.034 : 0;
  return (
    <group>
      {teed && (
        <mesh position={[x, base + 0.016, z]} castShadow>
          <cylinderGeometry args={[0.007, 0.004, 0.038, 12]} />
          <meshStandardMaterial
            color="#f6eee2"
            roughness={0.64}
            emissive="#f7dfcc"
            emissiveIntensity={0.2}
          />
        </mesh>
      )}
      <CourseTwinBall
        resting={{ x, y: base + teeHeight + BALL_RADIUS_M, z }}
        ground={sampleTerrain}
      />
    </group>
  );
}

function ShotAimGuide({
  putting,
  start,
  end,
  sampleTerrain,
}: {
  putting: boolean;
  start: CourseTwinPoint;
  end: CourseTwinPoint;
  sampleTerrain: CourseTwinTerrainSampler;
}) {
  const length = Math.max(0.05, Math.hypot(end[0] - start[0], end[2] - start[2]));
  const gap = Math.min(0.4, (putting ? 0.04 : 0.14) / length);
  const radius = putting
    ? Math.min(0.26, Math.max(0.043, length * 0.018))
    : Math.min(1.65, length * 0.019);
  const points = Array.from({ length: 33 }, (_, index) => {
    const progress = gap + ((1 - gap) * index) / 32;
    const x = start[0] + (end[0] - start[0]) * progress;
    const z = start[2] + (end[2] - start[2]) * progress;
    return [x, sampleTerrain(x, z) + (putting ? 0.007 : 0.024), z] satisfies [
      number,
      number,
      number,
    ];
  });
  const target = points.at(-1) ?? points[0];
  return (
    <group>
      <Line
        points={points}
        color={putting ? "#fff7ad" : "#f9f7d0"}
        lineWidth={putting ? 1.9 : 1.65}
        dashed={putting}
        dashSize={Math.min(0.18, length * 0.038)}
        gapSize={Math.min(0.108, length * 0.022)}
        transparent
        opacity={0.74}
        depthTest={false}
        depthWrite={false}
        renderOrder={12}
      />
      <mesh position={target} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius * 0.83, radius, 48]} />
        <meshBasicMaterial
          color="#f0ff9b"
          depthTest={false}
          transparent
          opacity={0.9}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function ReplayTracer({
  simulation,
  playback,
  active,
  label,
  colourOverride,
  showCarryMarker = true,
  showFinishMarker = true,
}: {
  simulation: CourseTwinReplaySimulation;
  playback: number | PlaybackRef;
  active: boolean;
  label?: number;
  colourOverride?: string;
  showCarryMarker?: boolean;
  showFinishMarker?: boolean;
}) {
  const flightLine = useRef<LineSegments2>(null);
  const glow = useRef<LineSegments2>(null);
  const groundLine = useRef<LineSegments2>(null);
  const finish = useRef<THREE.Group>(null);
  const carry = useRef<THREE.Group>(null);
  const { flight, ground, landingIndex } = useMemo(() => {
    const index = simulation.frames.findIndex((f) => f.timeS >= simulation.flightTimeS - 1e-6);
    const landingIndex = index === -1 ? simulation.frames.length - 1 : index;
    const points = simulation.frames.map((f) => replayFramePoint(f, active ? 0 : 0.12));
    return {
      flight: points.slice(0, landingIndex + 1),
      ground: points.slice(landingIndex),
      landingIndex,
    };
  }, [simulation, active]);
  const tracerColour = simulation.penalty
    ? "#fb7185"
    : (colourOverride ?? (active ? "#edff8c" : "#9ee3ff"));
  useFrame(() => {
    if (!active || typeof playback === "number") return;
    const time = playback.current * simulation.totalTimeS;
    let low = 0,
      high = simulation.frames.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >>> 1;
      if (simulation.frames[mid].timeS <= time) low = mid;
      else high = mid - 1;
    }
    const landed = time >= simulation.flightTimeS;
    const count = Math.min(landingIndex, low);
    if (flightLine.current) {
      flightLine.current.geometry.instanceCount = count;
      flightLine.current.visible = count > 0;
    }
    if (glow.current) {
      glow.current.geometry.instanceCount = count;
      glow.current.visible = count > 0;
    }
    if (groundLine.current) {
      groundLine.current.geometry.instanceCount = Math.max(0, low - landingIndex);
      groundLine.current.visible = low > landingIndex;
    }
    if (carry.current) carry.current.visible = landed;
    if (finish.current) finish.current.visible = playback.current >= 1;
  });
  return (
    <group>
      {flight.length > 1 && (
        <>
          {active && (
            <Line
              ref={glow}
              points={flight}
              color={tracerColour}
              lineWidth={7}
              transparent
              opacity={0.14}
              depthWrite={false}
              depthTest={false}
              renderOrder={23}
            />
          )}
          <Line
            ref={flightLine}
            points={flight}
            color={tracerColour}
            lineWidth={active ? 3.1 : 1.75}
            transparent
            opacity={active ? 0.95 : 0.58}
            depthWrite={false}
            depthTest={false}
            renderOrder={24}
          />
        </>
      )}
      {ground.length > 1 && (
        <Line
          ref={groundLine}
          points={ground}
          color={active ? "#fff" : tracerColour}
          lineWidth={active ? 2.2 : 1.6}
          transparent
          opacity={active ? 0.9 : 0.56}
          depthWrite={false}
          depthTest={false}
          renderOrder={25}
        />
      )}
      {showCarryMarker && (
        <group ref={carry} position={replayVectorPoint(simulation.carryPosition, 0.03)}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={26}>
            <ringGeometry args={[0.55, 0.73, 36]} />
            <meshBasicMaterial
              color={tracerColour}
              transparent
              opacity={0.8}
              depthTest={false}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}
      {showFinishMarker && (
        <group ref={finish} position={replayVectorPoint(simulation.finalPosition, 0.03)}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={27}>
            <ringGeometry args={[0.82, 1.06, 40]} />
            <meshBasicMaterial
              color={tracerColour}
              transparent
              opacity={0.88}
              depthTest={false}
              depthWrite={false}
            />
          </mesh>
          {label ? <TracerNumberMarker label={label} colour={tracerColour} /> : null}
        </group>
      )}
    </group>
  );
}

function completedTracerColour(shotNumber: number) {
  const palette = ["#6ed7ff", "#ffcb4f", "#ff8f5a", "#ff78b4", "#83e7b0"];
  return palette[(Math.max(1, shotNumber) - 1) % palette.length];
}

function TracerNumberMarker({ label, colour }: { label: number; colour: string }) {
  const texture = useMemo(() => tracerNumberTexture(label, colour), [colour, label]);
  return (
    <sprite position={[0, 3.2, 0]} scale={[4.2, 4.2, 1]} renderOrder={30}>
      <spriteMaterial
        map={texture}
        transparent
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
      />
    </sprite>
  );
}

function tracerNumberTexture(label: number, colour: string) {
  const key = `tracer-number:${label}:${colour}`;
  const cached = proceduralTextureCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Shot marker textures are unavailable.");
  context.shadowColor = colour;
  context.shadowBlur = 18;
  context.fillStyle = "rgba(8, 22, 14, 0.94)";
  context.beginPath();
  context.arc(64, 64, 43, 0, Math.PI * 2);
  context.fill();
  context.shadowBlur = 0;
  context.strokeStyle = colour;
  context.lineWidth = 8;
  context.stroke();
  context.fillStyle = "#ffffff";
  context.font = "800 54px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(label), 64, 67);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  proceduralTextureCache.set(key, texture);
  return texture;
}

function courseTwinGroundPositionsCoincide(
  finish: { x: number; z: number },
  nextStart: CourseTwinPoint,
) {
  return Math.hypot(finish.x - nextStart[0], finish.z - nextStart[2]) <= 0.25;
}

function replayFramePoint(
  frame: CourseTwinSimulationFrame,
  lift: number,
): [number, number, number] {
  return replayVectorPoint(frame.position, lift);
}

function replayVectorPoint(
  point: { x: number; y: number; z: number },
  verticalOffset: number,
): [number, number, number] {
  return [point.x, point.y + verticalOffset, point.z];
}

function StrategyLandingCloud({
  aerial,
  surfaceAt,
  club,
  sampleTerrain,
  hole,
}: {
  aerial: boolean;
  surfaceAt: (x: number, z: number) => CourseTwinSurface;
  club: CourseTwinStrategyClub;
  sampleTerrain: CourseTwinTerrainSampler;
  hole: CourseTwinHole;
}) {
  const positions = useMemo(() => {
    const values = new Float32Array(club.landingCloud.length * 3);
    for (let index = 0; index < club.landingCloud.length; index += 1) {
      const point = club.landingCloud[index];
      values[index * 3] = point[0];
      values[index * 3 + 1] = sampleTerrain(point[0], point[2]) + 0.42;
      values[index * 3 + 2] = point[2];
    }
    return values;
  }, [club.landingCloud, sampleTerrain]);
  const colours = useMemo(() => {
    const values = new Float32Array(club.landingCloud.length * 3);
    const palette: Record<CourseTwinSurface, string> = {
      fairway: "#dfff65",
      green: "#65e6ff",
      tee: "#dfff65",
      rough: "#ffbf72",
      bunker: "#ffbf72",
      water: "#ff7181",
      trees: "#ff7181",
      out_of_bounds: "#ff7181",
    };
    club.landingCloud.forEach((p, i) =>
      new THREE.Color(palette[surfaceAt(p[0], p[2])]).toArray(values, i * 3),
    );
    return values;
  }, [club.landingCloud, surfaceAt]);
  const pointTexture = useMemo(() => strategyPointTexture(), []);
  const areaTexture = useMemo(() => strategyAreaTexture(), []);
  const cloudCenter = useMemo(() => {
    if (club.landingCloud.length === 0) return toTerrainPoint(hole.green, sampleTerrain);
    const total = club.landingCloud.reduce(
      (sum, point) => ({ x: sum.x + point[0], z: sum.z + point[2] }),
      { x: 0, z: 0 },
    );
    const x = total.x / club.landingCloud.length;
    const z = total.z / club.landingCloud.length;
    return [x, sampleTerrain(x, z) + 0.48, z] as [number, number, number];
  }, [club.landingCloud, hole.green, sampleTerrain]);
  const tee = terrainSurfacePoint(hole.tee, sampleTerrain, 0.13);
  const spread = useMemo(() => {
    if (club.landingCloud.length === 0) return { width: 6, depth: 6 };
    const xs = club.landingCloud.map((point) => point[0]);
    const zs = club.landingCloud.map((point) => point[2]);
    return {
      width: THREE.MathUtils.clamp((Math.max(...xs) - Math.min(...xs)) * 0.58, 5, 28),
      depth: THREE.MathUtils.clamp((Math.max(...zs) - Math.min(...zs)) * 0.58, 5, 28),
    };
  }, [club.landingCloud]);

  return (
    <group>
      <CourseMarker
        kind="carry"
        position={cloudCenter}
        label={Math.round(club.carryMedianYd) + " yd"}
      />
      <Line
        points={[tee, cloudCenter]}
        color="#142719"
        lineWidth={4}
        transparent
        opacity={0.48}
        depthTest={false}
        renderOrder={21}
      />
      <Line
        points={[tee, cloudCenter]}
        color="#efff63"
        lineWidth={2}
        dashed={aerial}
        dashSize={6}
        gapSize={3}
        transparent
        opacity={0.98}
        depthTest={false}
        renderOrder={22}
      />
      <mesh
        position={[cloudCenter[0], cloudCenter[1] - 0.34, cloudCenter[2]]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[spread.width, spread.depth, 1]}
        renderOrder={18}
      >
        <circleGeometry args={[1, 64]} />
        <meshBasicMaterial
          map={areaTexture}
          color="#dfff4d"
          transparent
          opacity={0.34}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
        />
      </mesh>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[colours, 3]} />
        </bufferGeometry>
        <pointsMaterial
          vertexColors
          toneMapped={false}
          map={pointTexture}
          alphaTest={0.08}
          size={aerial ? 2.9 : 2}
          sizeAttenuation={false}
          transparent
          opacity={0.88}
          depthWrite={false}
          depthTest={false}
        />
      </points>
      <mesh position={cloudCenter} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.5, 3.2, 44]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.96}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>
      <mesh
        position={[cloudCenter[0], cloudCenter[1] - 0.25, cloudCenter[2]]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={20}
      >
        <ringGeometry args={[4.7, 5.15, 72]} />
        <meshBasicMaterial
          color="#66d9ff"
          transparent
          opacity={0.76}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>
    </group>
  );
}

function strategyAreaTexture() {
  const cached = proceduralTextureCache.get("strategy-area");
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Strategy area textures are unavailable.");
  const gradient = context.createRadialGradient(128, 128, 12, 128, 128, 126);
  gradient.addColorStop(0, "rgba(245,255,196,0.72)");
  gradient.addColorStop(0.48, "rgba(226,255,96,0.42)");
  gradient.addColorStop(0.82, "rgba(183,235,45,0.16)");
  gradient.addColorStop(1, "rgba(150,211,25,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  proceduralTextureCache.set("strategy-area", texture);
  return texture;
}

function strategyPointTexture() {
  const cached = proceduralTextureCache.get("strategy-point");
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Strategy point textures are unavailable.");
  const gradient = context.createRadialGradient(32, 32, 3, 32, 32, 30);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.55, "rgba(255,255,255,0.9)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  proceduralTextureCache.set("strategy-point", texture);
  return texture;
}

function RoamController({
  hole,
  transport,
  bounds,
  sampleTerrain,
  onPosition,
}: {
  hole: CourseTwinHole;
  transport: ExploreTransport;
  bounds: CourseTwinManifest["bounds"];
  sampleTerrain: CourseTwinTerrainSampler;
  onPosition: (position: CourseTwinPoint) => void;
}) {
  const { camera } = useThree();
  const keys = useRef(new Set<string>());
  const position = useRef(new THREE.Vector3(hole.tee[0], hole.tee[1], hole.tee[2]));
  const yaw = useRef(Math.atan2(hole.green[0] - hole.tee[0], hole.green[2] - hole.tee[2]));
  const reportElapsed = useRef(0);

  useLayoutEffect(() => {
    const pressedKeys = keys.current;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      pressedKeys.add(event.code);
    };
    const onKeyUp = (event: KeyboardEvent) => pressedKeys.delete(event.code);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      pressedKeys.clear();
    };
  }, []);

  useLayoutEffect(() => {
    const height = transport === "cart" ? 2.35 : 1.72;
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.clearViewOffset();
      setPerspectiveFov(camera, GOLFER_SHOT_CAMERA.fov);
    }
    const point = position.current;
    point.y = sampleTerrain(point.x, point.z);
    camera.position.set(point.x, point.y + height, point.z);
    camera.lookAt(
      point.x + Math.sin(yaw.current) * 12,
      point.y + height * 0.82,
      point.z + Math.cos(yaw.current) * 12,
    );
    camera.updateProjectionMatrix();
    onPosition([point.x, point.y, point.z]);
  }, [camera, onPosition, sampleTerrain, transport]);

  const advanceMovement = useCallback(
    (rawDelta: number, directInput?: { forward?: number; lateral?: number; turn?: number }) => {
      const delta = Math.min(directInput ? 0.16 : 0.05, rawDelta);
      const pressed = keys.current;
      const forwardInput =
        (pressed.has("KeyW") || pressed.has("ArrowUp") ? 1 : 0) -
        (pressed.has("KeyS") || pressed.has("ArrowDown") ? 1 : 0) +
        (directInput?.forward ?? 0);
      const lateralInput =
        (pressed.has("KeyD") || pressed.has("ArrowRight") ? 1 : 0) -
        (pressed.has("KeyA") || pressed.has("ArrowLeft") ? 1 : 0) +
        (directInput?.lateral ?? 0);
      const directTurnInput = directInput?.turn ?? 0;
      const isCart = transport === "cart";
      if (directTurnInput !== 0) {
        yaw.current += directTurnInput * delta * 1.65;
      } else if (isCart && lateralInput !== 0) {
        const direction = forwardInput === 0 ? 1 : Math.sign(forwardInput);
        yaw.current -= lateralInput * direction * delta * 1.35;
      } else {
        const turnInput = (pressed.has("ArrowLeft") ? 1 : 0) - (pressed.has("ArrowRight") ? 1 : 0);
        yaw.current += turnInput * delta * 1.65;
      }
      const fast = pressed.has("ShiftLeft") || pressed.has("ShiftRight");
      const speed = isCart ? (fast ? 24 : 14) : fast ? 7 : 4.5;
      const point = position.current;
      const forwardX = Math.sin(yaw.current);
      const forwardZ = Math.cos(yaw.current);
      point.x += forwardX * forwardInput * speed * delta;
      point.z += forwardZ * forwardInput * speed * delta;
      if (!isCart) {
        point.x += Math.cos(yaw.current) * lateralInput * speed * delta;
        point.z -= Math.sin(yaw.current) * lateralInput * speed * delta;
      }
      point.x = THREE.MathUtils.clamp(point.x, bounds.minX + 2, bounds.maxX - 2);
      point.z = THREE.MathUtils.clamp(point.z, bounds.minZ + 2, bounds.maxZ - 2);
      point.y = sampleTerrain(point.x, point.z);
      const height = isCart ? 2.35 : 1.72;
      camera.position.set(point.x, point.y + height, point.z);
      camera.lookAt(point.x + forwardX * 12, point.y + height * 0.82, point.z + forwardZ * 12);
      reportElapsed.current += delta;
      if (reportElapsed.current >= 0.2) {
        reportElapsed.current = 0;
        onPosition([point.x, point.y, point.z]);
      }
    },
    [
      bounds.maxX,
      bounds.maxZ,
      bounds.minX,
      bounds.minZ,
      camera,
      onPosition,
      sampleTerrain,
      transport,
    ],
  );

  useEffect(() => {
    const onAdvanceTime = (event: Event) => {
      const milliseconds = (event as CustomEvent<number>).detail;
      if (Number.isFinite(milliseconds)) advanceMovement(milliseconds / 1000);
    };
    const onRoamStep = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          forward?: number;
          lateral?: number;
          turn?: number;
        }>
      ).detail;
      if (!detail || typeof detail !== "object") return;
      advanceMovement(0.16, {
        forward: THREE.MathUtils.clamp(Number(detail.forward) || 0, -1, 1),
        lateral: THREE.MathUtils.clamp(Number(detail.lateral) || 0, -1, 1),
        turn: THREE.MathUtils.clamp(Number(detail.turn) || 0, -1, 1),
      });
    };
    window.addEventListener("course-twin-advance-time", onAdvanceTime);
    window.addEventListener("course-twin-roam-step", onRoamStep);
    return () => {
      window.removeEventListener("course-twin-advance-time", onAdvanceTime);
      window.removeEventListener("course-twin-roam-step", onRoamStep);
    };
  }, [advanceMovement]);

  useFrame((_, rawDelta) => advanceMovement(rawDelta));
  return null;
}

function CameraFocus({
  frame,
  shotCamera,
  command,
}: {
  frame: CourseTwinFrame;
  shotCamera: ReturnType<typeof frameCourseTwinHole>;
  command: CameraCommand;
}) {
  const { camera } = useThree();
  // A resize (including an expanded tray) reframes the hole. Do not reapply
  // an already handled incremental zoom or orbit command on the new frame.
  const lastCommand = useRef<CameraCommand>(null);
  useLayoutEffect(() => {
    const target = new THREE.Vector3(...shotCamera.target);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.setViewOffset(
        frame.width,
        frame.height,
        (frame.right - frame.left) / 2,
        (frame.bottom - frame.top) / 2,
        frame.width,
        frame.height,
      );
    }

    const isNew = lastCommand.current !== command;
    lastCommand.current = command;
    if (isNew && command && command.action !== "reset") {
      if (
        (command.action === "zoom-in" || command.action === "zoom-out") &&
        camera instanceof THREE.PerspectiveCamera
      ) {
        setPerspectiveFov(
          camera,
          THREE.MathUtils.clamp(camera.fov + (command.action === "zoom-in" ? -3 : 3), 36, 60),
        );
        return;
      }
      const offset = camera.position.clone().sub(target);
      if (command.action === "orbit-left" || command.action === "orbit-right") {
        offset.applyAxisAngle(
          new THREE.Vector3(0, 1, 0),
          command.action === "orbit-left" ? Math.PI / 10 : -Math.PI / 10,
        );
      }
      camera.position.copy(target).add(offset);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      return;
    }

    if (camera instanceof THREE.PerspectiveCamera) setPerspectiveFov(camera, shotCamera.fov);
    camera.position.set(...shotCamera.position);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
  }, [camera, command, frame, shotCamera]);
  return null;
}

function ReplayControls({
  replay,
  shots,
  selectedShot,
  shotIndex,
  playing,
  simulation,
  onSelectShot,
  onToggle,
  onReset,
}: {
  replay: CourseTwinReplayDocument | null;
  shots: CourseTwinReplayShot[];
  selectedShot: CourseTwinReplayShot | null;
  shotIndex: number;
  playing: boolean;
  simulation: CourseTwinReplaySimulation | null;
  onSelectShot: (index: number) => void;
  onToggle: () => void;
  onReset: () => void;
}) {
  return (
    <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/60">
        {replay?.session.title ?? "Shot replay"}
      </p>
      {selectedShot ? (
        <>
          <div className="mt-3 flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold">Shot {selectedShot.holeShotNumber ?? shotIndex + 1}</p>
              <p className="text-sm text-emerald-100/60">
                {selectedShot.clubType} · {formatYards(selectedShot.metrics.carryYd.value)} carry
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="!border-white/15 !bg-transparent !text-white hover:!bg-white/10 hover:!text-white"
                onClick={onToggle}
                aria-label={playing ? "Pause replay" : "Play replay"}
              >
                {playing ? <CirclePause className="size-5" /> : <CirclePlay className="size-5" />}
              </Button>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="!border-white/15 !bg-transparent !text-white hover:!bg-white/10 hover:!text-white"
                onClick={onReset}
                aria-label="Reset replay"
              >
                <RotateCcw className="size-4" />
              </Button>
            </div>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <PlaybackProgress className="h-full bg-[#e7ff6a]" />
          </div>
          {simulation ? (
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <ReplayFact label="Landed" value={formatSurface(simulation.landingSurface)} />
              <ReplayFact
                label={simulation.penalty ? "Penalty" : "Finished"}
                value={
                  simulation.penalty
                    ? formatPenalty(simulation.penalty)
                    : formatSurface(simulation.finalSurface)
                }
                alert={Boolean(simulation.penalty)}
              />
              <ReplayFact label="Flight" value={`${simulation.flightTimeS.toFixed(1)} sec`} />
              <ReplayFact
                label="Ground"
                value={`${simulation.bounceCount} ${simulation.bounceCount === 1 ? "bounce" : "bounces"} + roll`}
              />
            </div>
          ) : null}
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {shots.map((shot, index) => (
              <button
                key={shot.id}
                type="button"
                className={cn(
                  "min-w-14 rounded-lg border px-3 py-2 text-sm font-semibold",
                  index === shotIndex
                    ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
                    : "border-white/10 bg-white/5",
                )}
                aria-label={`View shot ${shot.holeShotNumber ?? index + 1}`}
                onClick={() => onSelectShot(index)}
              >
                #{shot.holeShotNumber ?? index + 1}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs leading-5 text-amber-100/70">
            Measured metrics · derived course placement · reconstructed flight and roll.
          </p>
        </>
      ) : (
        <p className="mt-3 text-sm leading-6 text-emerald-100/60">
          No imported launch-monitor shots are assigned to this hole.
        </p>
      )}
    </div>
  );
}

function ReplayFact({
  label,
  value,
  alert = false,
}: {
  label: string;
  value: string;
  alert?: boolean;
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2">
      <p className="text-emerald-100/45">{label}</p>
      <p className={cn("mt-0.5 font-semibold", alert ? "text-rose-200" : "text-emerald-50")}>
        {value}
      </p>
    </div>
  );
}

function StrategyControls({
  aim,
  mapped,
  state,
  selectedClub,
  onSelectClub,
  onRetry,
}: {
  state: StrategyLoadState;
  selectedClub: CourseTwinStrategyClub | null;
  onSelectClub: (clubId: string) => void;
  onRetry: () => void;
  mapped: boolean;
  aim: string;
}) {
  if (state.status === "loading") {
    return (
      <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/60">
          My Bag strategy
        </p>
        <p className="mt-3 text-sm leading-6 text-emerald-100/60">
          Comparing your measured carry and spread…
        </p>
      </div>
    );
  }
  if (state.issue || (state.status === "ready" && !selectedClub)) {
    const isPro = state.issue === "plan";
    return (
      <div className="mt-5 grid gap-3 rounded-xl border border-white/10 p-4 text-sm">
        <p>
          {state.error ?? "Add five trusted full swings with carry and side readings for one club."}
        </p>
        <Link
          className="inline-flex min-h-11 items-center font-semibold text-[#e7ff79]"
          prefetch={false}
          href={isPro ? "/billing?required=pro&feature=course_twin_round_plan" : "/quick-bag"}
        >
          {isPro ? "Compare plans" : "Open Quick Bag"}
        </Link>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="mt-5 rounded-xl border border-amber-200/20 bg-amber-100/5 p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-100/70">
          Strategy unavailable
        </p>
        <p className="mt-3 text-sm leading-6 text-amber-50/70">{state.error}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-3 !border-white/15 !bg-transparent !text-white hover:!bg-white/10"
          onClick={onRetry}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (!state.document || !selectedClub) {
    return (
      <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4 text-sm leading-6 text-emerald-100/60">
        Choose Strategy to compare this hole with your measured bag.
      </div>
    );
  }

  const recommended = state.document.recommended?.clubId === selectedClub.clubId;
  const severeHazardProbability =
    selectedClub.probabilities.water +
    selectedClub.probabilities.out_of_bounds +
    selectedClub.probabilities.trees;
  return (
    <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/60">
            My Bag strategy
          </p>
          <p className="mt-2 text-lg font-semibold">{selectedClub.clubType}</p>
          <p className="text-sm text-emerald-100/60">
            {Math.round(selectedClub.carryMedianYd)} yd{" "}
            {selectedClub.evidenceWindow ? "latest reliable" : "stock"} carry ·{" "}
            {selectedClub.sampleSize} shots
          </p>
        </div>
        {recommended && mapped ? (
          <Badge className="border border-[#e7ff6a]/30 bg-[#e7ff6a]/10 text-[#efffa5] hover:bg-[#e7ff6a]/10">
            Recommended
          </Badge>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <ReplayFact label="Aim" value={aim} />
        <ReplayFact label="Typical miss" value={formatStrategyMissPattern(selectedClub)} />
        <ReplayFact label="Leave" value={`${selectedClub.averageRemainingYd.toFixed(0)} yd avg`} />
        {mapped ? (
          <>
            <ReplayFact
              label="Serious hazard"
              value={formatProbability(severeHazardProbability)}
              alert={severeHazardProbability >= 0.15}
            />
            <ReplayFact
              label="Bunker"
              value={formatProbability(selectedClub.probabilities.bunker)}
              alert={selectedClub.probabilities.bunker >= 0.2}
            />
          </>
        ) : (
          <p className="col-span-2 text-sm text-amber-100">
            Estimated outline. Check hazards on the course.
          </p>
        )}
      </div>

      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {state.document.clubs.map((club) => (
          <button
            key={club.clubId}
            type="button"
            className={cn(
              "min-w-fit rounded-lg border px-3 py-2 text-sm font-semibold",
              club.clubId === selectedClub.clubId
                ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
                : "border-white/10 bg-white/5",
            )}
            aria-label={`Model ${club.clubType}`}
            onClick={() => onSelectClub(club.clubId)}
          >
            {club.clubType}
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs leading-5 text-amber-100/70">
        {strategyConfidenceCopy(selectedClub)} {state.document.disclosure}
      </p>
    </div>
  );
}

function RoundSetupControls({
  mode,
  puttingVerified,
  activeRound,
  holes,
  currentHoleStrokes,
  rules,
  holeCount,
  startingHole,
  sync,
  onRulesChange,
  onHoleCountChange,
  onStartingHoleChange,
  onStart,
  onRetry,
}: {
  mode: "play" | "live";
  puttingVerified: boolean;
  activeRound: CourseTwinRoundClientDocument | null;
  holes: CourseTwinHole[];
  currentHoleStrokes: number;
  rules: CourseTwinRoundRules;
  holeCount: 9 | 18;
  startingHole: 1 | 10;
  sync: RoundSyncState;
  onRulesChange: (rules: CourseTwinRoundRules) => void;
  onHoleCountChange: (count: 9 | 18) => void;
  onStartingHoleChange: (hole: 1 | 10) => void;
  onStart: () => void;
  onRetry: () => void;
}) {
  if (activeRound?.status === "in_progress") {
    const score = courseTwinRoundScore(activeRound.summary.scorecard);
    const lastCompletedHole = activeRound.summary.scorecard.at(-1) ?? null;
    const lastNumber =
      lastCompletedHole &&
      courseTwinRoundPhysicalHoleNumber(
        { ...activeRound, currentHole: lastCompletedHole.holeNumber },
        holes,
      );
    const lastMappedHole = holes.find((hole) => hole.holeNumber === lastNumber);
    const lastGreenShot =
      lastCompletedHole && activeRound.rulesJson.greenRule !== "manual_putts"
        ? activeRound.summary.acceptedShots
            .filter((shot) => shot.holeNumber === lastCompletedHole.holeNumber)
            .at(-1)
        : null;
    const automaticPuttDistanceFt =
      lastMappedHole && lastGreenShot
        ? courseTwinDistanceToPinYd(lastGreenShot.totalEnd, lastMappedHole.green) * 3
        : null;
    const relativeScore =
      score.relativeToPar === 0
        ? "Level par"
        : `${score.relativeToPar > 0 ? "+" : ""}${score.relativeToPar}`;
    const completedHoleCount = activeRound.summary.scorecard.length;
    const playedStrokeCount = score.strokes + currentHoleStrokes;
    return (
      <div className="mt-5 rounded-xl border border-emerald-300/20 bg-emerald-300/5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/70">
              {activeRound.mode === "play"
                ? "Course Twin strategy sandbox"
                : "Verified round ledger"}
            </p>
            <p className="mt-2 font-semibold">
              {activeRound.mode === "play" ? "My Bag test round" : "Live launch-monitor round"}
            </p>
            <p className="text-sm text-emerald-100/60">
              Hole {activeRound.currentHole - activeRound.startingHole + 1} of{" "}
              {activeRound.holeCount}
              {activeRound.startingHole > 1 || activeRound.currentHole > holes.length
                ? " · Playing " + courseTwinRoundPhysicalHoleNumber(activeRound, holes)
                : ""}{" "}
              · {relativeScore} through {completedHoleCount}{" "}
              {completedHoleCount === 1 ? "hole" : "holes"}
            </p>
            <p className="mt-1 text-xs text-emerald-100/50">
              {score.strokes} completed + {currentHoleStrokes} current = {playedStrokeCount} played
            </p>
          </div>
          <Badge className="border border-emerald-300/30 bg-emerald-300/10 text-emerald-100 hover:bg-emerald-300/10">
            {sync.status === "saving" ? "Saving…" : `v${activeRound.version}`}
          </Badge>
        </div>
        {lastCompletedHole ? (
          <div className="mt-3 rounded-lg border border-emerald-300/15 bg-black/10 px-3 py-2">
            <p className="text-xs font-semibold text-emerald-50">
              Last hole · {lastCompletedHole.holeNumber} ·{" "}
              {courseTwinHoleScoreLabel(lastCompletedHole.strokes, lastCompletedHole.par)}
            </p>
            <p className="mt-1 text-xs text-emerald-100/60">
              {lastCompletedHole.strokes} on a par {lastCompletedHole.par}
              {lastCompletedHole.putts === 0
                ? " · Holed out"
                : automaticPuttDistanceFt !== null
                  ? ` · automatic ${lastCompletedHole.putts}-putt from ${automaticPuttDistanceFt.toFixed(1)} ft`
                  : ` · ${lastCompletedHole.putts} ${lastCompletedHole.putts === 1 ? "putt" : "putts"}`}
            </p>
          </div>
        ) : null}
        {activeRound.summary.scorecard.length > 0 ? (
          <div className="mt-3 grid grid-cols-6 gap-1.5" aria-label="Completed-hole scorecard">
            {activeRound.summary.scorecard.map((hole) => {
              const relative = hole.strokes - hole.par;
              return (
                <div
                  key={hole.holeNumber}
                  className="rounded-md border border-white/10 bg-white/5 px-1.5 py-1 text-center"
                  title={`Hole ${hole.holeNumber}: ${courseTwinHoleScoreLabel(hole.strokes, hole.par)}`}
                >
                  <span className="block text-[10px] text-emerald-100/45">H{hole.holeNumber}</span>
                  <span className="block text-xs font-semibold text-emerald-50">
                    {relative === 0 ? "E" : `${relative > 0 ? "+" : ""}${relative}`}
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}
        <p className="mt-3 text-xs leading-5 text-emerald-100/60">
          {activeRound.rulesJson.windSpeedMph} mph wind ·{" "}
          {activeRound.rulesJson.competition
            ? "competition rules"
            : activeRound.rulesJson.mulligansAllowed
              ? "casual mulligans"
              : "no mulligans"}{" "}
          ·{" "}
          {activeRound.rulesJson.greenRule === "manual_putts"
            ? puttingVerified
              ? "playable surveyed putting"
              : "playable approximate putting"
            : "automatic putt-out on mapped greens"}
        </p>
        {activeRound.mode === "play" ? (
          <p className="mt-2 text-xs leading-5 text-amber-100/75">
            Strategy tool only. This test round and its modelled shots are not added to Rounds,
            Shots or performance stats.
          </p>
        ) : null}
        {activeRound.mode !== mode ? (
          <p className="mt-3 rounded-lg border border-amber-200/20 bg-amber-100/5 px-3 py-2 text-xs text-amber-100/80">
            Finish the active {activeRound.mode === "play" ? "My Bag" : "Live"} round before
            starting this mode.
          </p>
        ) : null}
        {sync.status === "error" ? (
          <div className="mt-3 rounded-lg border border-rose-200/20 bg-rose-100/5 p-3 text-xs text-rose-100/85">
            <p>{sync.error}</p>
            <Button type="button" size="sm" variant="outline" className="mt-2" onClick={onRetry}>
              Retry save
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  const completed = activeRound?.status === "complete";
  return (
    <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/60">
        {completed
          ? activeRound?.mode === "play"
            ? "Sandbox complete"
            : "Round saved"
          : mode === "play"
            ? "Start My Bag test round"
            : "Start Live round"}
      </p>
      {mode === "play" ? (
        <p className="mt-2 text-sm leading-5 text-emerald-50/80">
          Each shot uses a random swing from the last 3 months with your chosen club. Newer swings
          are more likely.
        </p>
      ) : null}
      {completed ? (
        <div className="mt-3 rounded-lg border border-emerald-300/20 bg-emerald-300/5 p-3 text-sm text-emerald-100/80">
          <p>
            {activeRound.mode === "play"
              ? "The test remains inside Course Twin for strategy review and is not included in your Rounds, Shots or stats."
              : "Every measured shot is saved with a tamper-evident event chain."}
          </p>
          {activeRound.mode === "live" && activeRound.sessionId ? (
            <a
              className="mt-2 inline-block font-semibold text-[#e7ff6a] underline"
              href={`/rounds/${activeRound.sessionId}`}
            >
              View saved round
            </a>
          ) : null}
        </div>
      ) : null}
      <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/60">
        Holes
      </p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {([18, 9] as const).map((count) => (
          <button
            key={count}
            aria-pressed={count === holeCount && startingHole === 1}
            type="button"
            className={cn(
              "rounded-lg border px-2 py-2 text-xs font-semibold",
              count === holeCount && startingHole === 1
                ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
                : "border-white/10 bg-white/5",
            )}
            onClick={() => {
              onHoleCountChange(count);
              onStartingHoleChange(1);
            }}
          >
            {count === 18 ? "18 holes" : "Front 9"}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={holeCount === 9 && startingHole === 10}
          className={cn(
            "rounded-lg border px-2 py-2 text-xs font-semibold",
            holeCount === 9 && startingHole === 10
              ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
              : "border-white/10 bg-white/5",
          )}
          onClick={() => {
            onHoleCountChange(9);
            onStartingHoleChange(10);
          }}
        >
          Back 9
        </button>
      </div>
      {holes.length === 9 && (
        <p className="mt-2 text-xs text-emerald-100/80">
          This course has nine mapped holes. The back nine plays the same layout again.
        </p>
      )}
      <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/60">
        Wind
      </p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {[0, 8, 15].map((speed) => (
          <button
            key={speed}
            type="button"
            className={cn(
              "rounded-lg border px-2 py-2 text-xs font-semibold",
              rules.windSpeedMph === speed
                ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
                : "border-white/10 bg-white/5",
            )}
            onClick={() => onRulesChange({ ...rules, windSpeedMph: speed })}
          >
            {speed === 0 ? "Calm" : `${speed} mph`}
          </button>
        ))}
      </div>
      {rules.windSpeedMph > 0 ? (
        <div className="mt-2 grid grid-cols-4 gap-2">
          {[
            ["N", 0],
            ["E", 90],
            ["S", 180],
            ["W", 270],
          ].map(([label, direction]) => (
            <button
              key={label}
              type="button"
              className={cn(
                "rounded-lg border px-2 py-2 text-xs font-semibold",
                rules.windDirectionDeg === direction
                  ? "border-emerald-300 bg-emerald-300/15"
                  : "border-white/10 bg-white/5",
              )}
              onClick={() => onRulesChange({ ...rules, windDirectionDeg: Number(direction) })}
            >
              From {label}
            </button>
          ))}
        </div>
      ) : null}
      <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/60">
        Round rules
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={cn(
            "rounded-lg border px-2 py-2 text-xs font-semibold",
            !rules.competition
              ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
              : "border-white/10 bg-white/5",
          )}
          onClick={() =>
            onRulesChange({
              ...rules,
              competition: false,
              greenRule: "automatic_putts",
            })
          }
        >
          Casual
        </button>
        <button
          type="button"
          className={cn(
            "rounded-lg border px-2 py-2 text-xs font-semibold",
            rules.competition
              ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
              : "border-white/10 bg-white/5",
          )}
          onClick={() =>
            onRulesChange({
              ...rules,
              competition: true,
              mulligansAllowed: false,
              greenRule: "competition_gimmes",
            })
          }
        >
          Competition
        </button>
      </div>
      {!rules.competition ? (
        <>
          {mode === "play" ? (
            <>
              <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/60">
                On the green
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className={cn(
                    "rounded-lg border px-2 py-2 text-xs font-semibold",
                    rules.greenRule === "automatic_putts"
                      ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
                      : "border-white/10 bg-white/5",
                  )}
                  onClick={() => onRulesChange({ ...rules, greenRule: "automatic_putts" })}
                >
                  Auto putt-out
                </button>
                <button
                  type="button"
                  className={cn(
                    "rounded-lg border px-2 py-2 text-xs font-semibold",
                    rules.greenRule === "manual_putts"
                      ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
                      : "border-white/10 bg-white/5",
                  )}
                  onClick={() => onRulesChange({ ...rules, greenRule: "manual_putts" })}
                >
                  Play putts
                </button>
              </div>
              <p className="mt-2 text-xs leading-5 text-amber-100/70">
                {puttingVerified
                  ? "Uses the reviewed high-resolution green survey."
                  : "Uses the mapped Grade B green contour and is approximate, not survey-grade."}
              </p>
            </>
          ) : null}
          <label className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/15 px-3 py-2 text-sm">
            <span>Allow mulligans</span>
            <input
              type="checkbox"
              checked={rules.mulligansAllowed}
              onChange={(event) =>
                onRulesChange({ ...rules, mulligansAllowed: event.target.checked })
              }
            />
          </label>
        </>
      ) : null}
      <Button
        type="button"
        className="mt-4 w-full"
        disabled={sync.status === "saving"}
        onClick={onStart}
      >
        {sync.status === "saving"
          ? "Starting…"
          : completed
            ? `Start another ${mode === "play" ? "My Bag" : "Live"} round`
            : `Start ${holeCount}-hole ${mode === "play" ? "My Bag" : "Live"} round`}
      </Button>
      {sync.status === "error" ? (
        <p className="mt-3 text-xs leading-5 text-rose-100/85">{sync.error}</p>
      ) : null}
    </div>
  );
}

function ManualPuttingControls({
  greenRead,
  hole,
  start,
  puttNumber,
  strokes,
  aimOffsetDeg,
  pacePercent,
  result,
  playback,
  sync,
  verified,
  onAimChange,
  onPaceChange,
  onPlay,
  onContinue,
  onRetry,
}: {
  greenRead: string | null;
  hole: CourseTwinHole;
  start: CourseTwinPoint;
  puttNumber: number;
  strokes: number;
  aimOffsetDeg: number;
  pacePercent: number;
  result: CourseTwinPuttResult | null;
  playback: number;
  sync: RoundSyncState;
  verified: boolean;
  onAimChange: (value: number) => void;
  onPaceChange: (value: number) => void;
  onPlay: () => void;
  onContinue: () => void;
  onRetry: () => void;
}) {
  const distanceM = Math.hypot(hole.green[0] - start[0], hole.green[2] - start[2]);
  const distanceFt = distanceM * 3.280_84;
  return (
    <div className="mt-5 rounded-xl border border-emerald-300/20 bg-emerald-300/5 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/70">
            {verified ? "Surveyed green" : "Approximate green"} · putt {puttNumber}
          </p>
          <p className="mt-2 text-lg font-semibold">
            {distanceFt < 10 ? distanceFt.toFixed(1) : distanceFt.toFixed(0)} ft to the cup
          </p>
          <p className="text-sm text-emerald-100/60">{strokes} strokes played</p>
          {greenRead && <p className="mt-2 text-sm text-lime-100">{greenRead}</p>}
        </div>
        <Badge className="border border-emerald-300/30 bg-emerald-300/10 text-emerald-100 hover:bg-emerald-300/10">
          Putter
        </Badge>
      </div>

      {result ? (
        <>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <PlaybackProgress className="h-full bg-[#e7ff6a]" />
          </div>
          {playback < 1 ? (
            <p className="mt-3 text-xs text-emerald-100/60">Putt rolling over the contour…</p>
          ) : result.holed ? (
            <div
              className="mt-3 rounded-lg border border-emerald-300/25 bg-emerald-300/10 px-3 py-2 text-sm text-emerald-100"
              role="status"
              aria-live="polite"
            >
              <p className="font-semibold">Holed</p>
              <p className="mt-1 text-xs text-emerald-100/65">
                Saving the putting event and advancing to the next hole…
              </p>
            </div>
          ) : (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <ReplayFact
                  label="Putt length"
                  value={`${(result.totalDistanceM * 3.280_84).toFixed(1)} ft`}
                />
                <ReplayFact
                  label="Leave"
                  value={`${(result.remainingDistanceM * 3.280_84).toFixed(1)} ft`}
                />
              </div>
              <Button
                type="button"
                className="mt-3 w-full"
                disabled={sync.status !== "ready"}
                onClick={onContinue}
              >
                {sync.status === "saving"
                  ? "Saving putt…"
                  : surfacePenalty(result.finalSurface)
                    ? "Return to last lie"
                    : "Read next putt"}
              </Button>
            </>
          )}
          {sync.status === "error" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-2 w-full"
              onClick={onRetry}
            >
              Retry saving this putt
            </Button>
          ) : null}
        </>
      ) : (
        <>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/60">
            Aim
          </p>
          <div className="mt-2 grid grid-cols-5 gap-1.5">
            {[-6, -3, 0, 3, 6].map((offset) => (
              <button
                key={offset}
                type="button"
                className={cn(
                  "rounded-lg border px-1 py-2 text-xs font-semibold",
                  aimOffsetDeg === offset
                    ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
                    : "border-white/10 bg-white/5",
                )}
                aria-label={`Aim putt ${offset === 0 ? "at the cup" : `${Math.abs(offset)} degrees ${offset < 0 ? "left" : "right"}`}`}
                onClick={() => onAimChange(offset)}
              >
                {offset === 0 ? "Cup" : `${offset > 0 ? "+" : ""}${offset}°`}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/60">
            Pace
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[
              [88, "Die"],
              [100, "Cup"],
              [112, "Firm"],
            ].map(([pace, label]) => (
              <button
                key={pace}
                type="button"
                className={cn(
                  "rounded-lg border px-2 py-2 text-xs font-semibold",
                  pacePercent === pace
                    ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
                    : "border-white/10 bg-white/5",
                )}
                onClick={() => onPaceChange(Number(pace))}
              >
                {label}
              </button>
            ))}
          </div>
          <Button
            type="button"
            className={mobileStyles.playShot}
            disabled={sync.status === "saving"}
            onClick={onPlay}
          >
            Play putt
          </Button>
          <p className="mt-3 text-xs leading-5 text-amber-100/70">
            {verified
              ? "Break and pace use the reviewed high-resolution putting grid."
              : "Break and pace use the mapped terrain. Treat this Grade B result as approximate."}
          </p>
        </>
      )}
    </div>
  );
}

function VirtualRoundControls({
  state,
  hole,
  selectedClub,
  availableClubs,
  shotSource,
  lieSurface,
  shotKind,
  shotKindOptions,
  onShotKindChange,
  onSelectClub,
  start,
  aimDirectionDeg,
  onAimDirectionChange,
  shotNumber,
  strokes,
  penaltyStrokes,
  shot,
  simulation,
  playback,
  sync,
  rules,
  onPlay,
  onContinue,
  onMulligan,
  onRetry,
  onStrategyRetry,
}: {
  state: StrategyLoadState;
  hole: CourseTwinHole;
  selectedClub: CourseTwinStrategyClub | null;
  availableClubs: CourseTwinStrategyClub[];
  shotSource: "saved" | "scaled" | "unavailable";
  lieSurface: CourseTwinSurface;
  shotKind: CourseTwinVirtualShotKind;
  shotKindOptions: CourseTwinVirtualShotKind[];
  onShotKindChange: (kind: CourseTwinVirtualShotKind) => void;
  onSelectClub: (clubId: string) => void;
  start: CourseTwinPoint;
  aimDirectionDeg: number;
  onAimDirectionChange: (directionDeg: number) => void;
  shotNumber: number;
  strokes: number;
  penaltyStrokes: number;
  shot: CourseTwinVirtualShot | null;
  simulation: CourseTwinReplaySimulation | null;
  playback: number;
  sync: RoundSyncState["status"];
  rules: CourseTwinRoundRules;
  onPlay: () => void;
  onContinue: () => void;
  onMulligan: () => void;
  onRetry: () => void;
  onStrategyRetry: () => void;
}) {
  if (state.status === "loading") {
    return (
      <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/60">
          Virtual round · My Bag
        </p>
        <p className="mt-3 text-sm leading-6 text-emerald-100/60">Loading your saved swings…</p>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="mt-5 rounded-xl border border-amber-200/20 bg-amber-100/5 p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-100/70">
          My Bag play unavailable
        </p>
        <p className="mt-3 text-sm leading-6 text-amber-50/70">{state.error}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-3 !border-white/15 !bg-transparent !text-white hover:!bg-white/10"
          onClick={onStrategyRetry}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (!state.document || !selectedClub) {
    return (
      <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4 text-sm leading-6 text-emerald-100/60">
        Play needs a measured bag profile from imported launch-monitor shots.
      </div>
    );
  }

  const resultPosition = simulation?.finalPosition ?? {
    x: start[0],
    y: start[1],
    z: start[2],
  };
  const remainingYd =
    Math.hypot(hole.green[0] - resultPosition.x, hole.green[2] - resultPosition.z) / 0.9144;
  const onGreen = simulation?.finalSurface === "green";
  const shortGameActive = shotKind !== "full";
  const aimLimitDeg = courseTwinAimLimitDeg(shotKind);
  const effectiveAimDirectionDeg = THREE.MathUtils.clamp(
    aimDirectionDeg,
    -aimLimitDeg,
    aimLimitDeg,
  );

  return (
    <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/60">
            Virtual round · My Bag
          </p>
          <p className="mt-2 text-lg font-semibold">Stroke {shotNumber + penaltyStrokes}</p>
          <p className="text-sm text-emerald-100/60">
            {strokes} {strokes === 1 ? "stroke" : "strokes"}
            {penaltyStrokes > 0 ? ` · ${penaltyStrokes} penalty` : ""}
          </p>
          <p className="mt-1 text-xs text-emerald-100/50">
            {remainingYd.toFixed(0)} yd to mapped pin
          </p>
        </div>
        <Badge className="border border-emerald-300/30 bg-emerald-300/10 text-emerald-100 hover:bg-emerald-300/10">
          Par {hole.par}
        </Badge>
      </div>

      {shot && simulation ? (
        <>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <PlaybackProgress className="h-full bg-[#e7ff6a]" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <ReplayFact label="Club" value={shot.shot.clubType} />
            <ReplayFact label="Shot" value={formatVirtualShotKind(shot.sampled.shotKind)} />
            <ReplayFact
              label={shot.sampled.scaled ? "Scaled" : "Recorded"}
              value={`${shot.sampled.carryYd.toFixed(0)} yd carry`}
            />
            <ReplayFact
              label="Aim"
              value={
                Math.abs(shot.sampled.aimDirectionDeg) < 0.05
                  ? "Target line"
                  : `${Math.abs(shot.sampled.aimDirectionDeg).toFixed(1)}° ${
                      shot.sampled.aimDirectionDeg < 0 ? "left" : "right"
                    }`
              }
            />
            <ReplayFact label="Shape" value={formatVirtualShape(shot.sampled.spinAxisDeg)} />
            <ReplayFact
              label={shot.sampled.scaled ? "Scaled from" : "Saved shot"}
              value={formatSavedSwing(shot.sampled)}
            />
            <ReplayFact
              label={simulation.penalty ? "Penalty" : "Lie"}
              value={
                simulation.penalty
                  ? formatPenalty(simulation.penalty)
                  : formatSurface(simulation.finalSurface)
              }
              alert={Boolean(simulation.penalty)}
            />
            <ReplayFact label="Remaining" value={`${remainingYd.toFixed(0)} yd`} />
          </div>
          {playback >= 1 ? (
            <>
              {onGreen && !simulation.penalty ? (
                rules.greenRule === "manual_putts" ? (
                  <Button
                    type="button"
                    className="mt-3 w-full"
                    disabled={sync !== "ready"}
                    onClick={onContinue}
                  >
                    {sync === "saving" ? "Saving green position…" : "Read putt"}
                  </Button>
                ) : (
                  <RoundAutoPuttStatus remainingYd={remainingYd} saving={sync === "saving"} />
                )
              ) : (
                <Button
                  type="button"
                  className="mt-3 w-full"
                  disabled={sync !== "ready"}
                  onClick={onContinue}
                >
                  {sync === "saving"
                    ? "Saving shot…"
                    : simulation.penalty
                      ? "Return to last lie"
                      : "Play next shot"}
                </Button>
              )}
              {rules.mulligansAllowed ? (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-2 w-full !border-white/15 !bg-transparent !text-white hover:!bg-white/10"
                  disabled={sync !== "ready"}
                  onClick={onMulligan}
                >
                  Mulligan
                </Button>
              ) : null}
              {sync === "error" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-2 w-full"
                  onClick={onRetry}
                >
                  Retry saving this shot
                </Button>
              ) : null}
            </>
          ) : (
            <p className="mt-3 text-xs text-emerald-100/50">Shot in progress…</p>
          )}
        </>
      ) : (
        <>
          <ShotTypeButtons
            options={shotKindOptions}
            selected={shotKind}
            onSelect={onShotKindChange}
          />
          {shotSource === "scaled" ? (
            <div className="mt-3 rounded-lg border border-sky-200/20 bg-sky-100/5 px-3 py-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sky-100/80">
                {formatVirtualShotKind(shotKind)} · {formatSurface(lieSurface)}
              </p>
              <p className="mt-1 text-xs leading-5 text-sky-50/65">
                No {formatVirtualShotKind(shotKind).toLowerCase()} with this club in the last 3
                months. A recent full swing will be scaled for {remainingYd.toFixed(0)} yd.
              </p>
            </div>
          ) : null}
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {availableClubs.map((club) => (
              <button
                key={club.clubId}
                type="button"
                className={cn(
                  "min-w-fit rounded-lg border px-3 py-2 text-sm font-semibold",
                  club.clubId === selectedClub.clubId
                    ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
                    : "border-white/10 bg-white/5",
                )}
                aria-label={`Select ${club.clubType} for virtual shot`}
                onClick={() => onSelectClub(club.clubId)}
              >
                {club.clubType}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/60">
                Start direction
              </p>
              <p className="mt-1 text-xs text-emerald-100/50">
                Click the course or move the slider
              </p>
            </div>
            <p className="text-sm font-semibold text-[#e7ff6a]">
              {Math.abs(effectiveAimDirectionDeg) < 0.05
                ? "Target line"
                : `${Math.abs(effectiveAimDirectionDeg).toFixed(1)}° ${
                    effectiveAimDirectionDeg < 0 ? "left" : "right"
                  }`}
            </p>
          </div>
          <input
            className="mt-3 w-full accent-[#e7ff6a]"
            type="range"
            min={-aimLimitDeg}
            max={aimLimitDeg}
            step={0.5}
            value={effectiveAimDirectionDeg}
            aria-label="Shot start direction"
            onChange={(event) => onAimDirectionChange(Number(event.target.value))}
          />
          <div className="mt-2 grid grid-cols-3 gap-2">
            <button
              type="button"
              className="rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-xs font-semibold"
              aria-label="Aim five degrees left"
              onClick={() =>
                onAimDirectionChange(Math.max(-aimLimitDeg, effectiveAimDirectionDeg - 5))
              }
            >
              5° left
            </button>
            <button
              type="button"
              className={cn(
                "rounded-lg border px-2 py-2 text-xs font-semibold",
                Math.abs(effectiveAimDirectionDeg) < 0.05
                  ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
                  : "border-white/10 bg-white/5",
              )}
              aria-label="Aim at mapped target"
              onClick={() => onAimDirectionChange(0)}
            >
              Centre
            </button>
            <button
              type="button"
              className="rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-xs font-semibold"
              aria-label="Aim five degrees right"
              onClick={() =>
                onAimDirectionChange(Math.min(aimLimitDeg, effectiveAimDirectionDeg + 5))
              }
            >
              5° right
            </button>
          </div>
          <Button
            type="button"
            className={mobileStyles.playShot}
            disabled={sync !== "ready" || shotSource === "unavailable"}
            onClick={onPlay}
            aria-label={`Play ${selectedClub.clubType}`}
          >
            {shortGameActive
              ? `Play ${formatVirtualShotKind(shotKind).toLowerCase()} · ${selectedClub.clubType}`
              : `Play ${selectedClub.clubType}`}
          </Button>
          <p className="mt-3 text-xs leading-5 text-amber-100/70">
            {shotSource === "unavailable"
              ? Math.round(remainingYd) <= 100
                ? "No eligible swing in the last 3 months. Try another shot type."
                : "No swing with carry and direction for this club in the last 3 months. Choose another club."
              : shotSource === "scaled"
                ? "The landing surface controls bounce and roll."
                : "Newer swings from the last 3 months are more likely. Course conditions affect the result."}
          </p>
        </>
      )}
    </div>
  );
}

function LiveRoundControls({
  bridge,
  pairingCode,
  onPairingCodeChange,
  onDetect,
  onPair,
  onDownloadDiagnostics,
  hole,
  strategy,
  selectedClub,
  onSelectClub,
  handed,
  onHandedChange,
  shotNumber,
  strokes,
  penaltyStrokes,
  shot,
  simulation,
  playback,
  sync,
  rules,
  onContinue,
  onMulligan,
  onRetry,
}: {
  bridge: BridgeLoadState;
  pairingCode: string;
  onPairingCodeChange: (code: string) => void;
  onDetect: () => void;
  onPair: () => void;
  onDownloadDiagnostics: () => void;
  hole: CourseTwinHole;
  strategy: StrategyLoadState;
  selectedClub: CourseTwinStrategyClub | null;
  onSelectClub: (clubId: string) => void;
  handed: "RH" | "LH";
  onHandedChange: (handed: "RH" | "LH") => void;
  shotNumber: number;
  strokes: number;
  penaltyStrokes: number;
  shot: CourseTwinReplayShot | null;
  simulation: CourseTwinReplaySimulation | null;
  playback: number;
  sync: RoundSyncState["status"];
  rules: CourseTwinRoundRules;
  onContinue: () => void;
  onMulligan: () => void;
  onRetry: () => void;
}) {
  const connected = bridge.status === "connected";
  const resultPosition = simulation?.finalPosition;
  const remainingYd = resultPosition
    ? Math.hypot(hole.green[0] - resultPosition.x, hole.green[2] - resultPosition.z) / 0.9144
    : null;
  const onGreen = simulation?.finalSurface === "green";

  return (
    <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/60">
            Live launch monitor
          </p>
          <p className="mt-2 text-lg font-semibold">
            {connected
              ? bridge.launchMonitorConnected
                ? "Ready for shot"
                : "Bridge paired"
              : "Local bridge"}
          </p>
          <p className="text-sm text-emerald-100/60">
            {connected
              ? bridge.launchMonitorConnected
                ? "GSPro feed detected on this computer"
                : "Waiting for the launch monitor in GSPro mode"
              : "Loopback only · no monitor data leaves this computer"}
          </p>
        </div>
        <div
          className={cn(
            "grid size-9 place-items-center rounded-full border",
            connected
              ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-200"
              : "border-white/10 bg-white/5 text-white/45",
          )}
          aria-label={connected ? "Bridge connected" : "Bridge disconnected"}
        >
          {connected ? <Wifi className="size-4" /> : <WifiOff className="size-4" />}
        </div>
      </div>

      {bridge.status === "detecting" ? (
        <p className="mt-4 text-sm text-emerald-100/60">Looking for Course Twin Bridge…</p>
      ) : bridge.status === "available" || bridge.status === "pairing" ? (
        <div className="mt-4">
          <label
            htmlFor="course-twin-pairing-code"
            className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/60"
          >
            Six-digit pairing code
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="course-twin-pairing-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={pairingCode}
              onChange={(event) =>
                onPairingCodeChange(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/20 px-3 py-2 font-mono text-lg tracking-[0.22em] text-white outline-none focus:border-emerald-300"
              placeholder="000000"
            />
            <Button type="button" disabled={bridge.status === "pairing"} onClick={onPair}>
              {bridge.status === "pairing" ? "Pairing…" : "Pair"}
            </Button>
          </div>
        </div>
      ) : !connected ? (
        <Button type="button" className="mt-4 w-full" onClick={onDetect}>
          Find local bridge
        </Button>
      ) : null}

      {bridge.error ? (
        <div className="mt-3 rounded-lg border border-amber-200/20 bg-amber-100/5 px-3 py-2 text-xs leading-5 text-amber-100/80">
          {bridge.error}
        </div>
      ) : null}

      {bridge.health || connected ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-3 w-full"
          onClick={onDownloadDiagnostics}
        >
          Download connection report
        </Button>
      ) : null}

      {connected ? (
        <div className="mt-4 border-t border-white/10 pt-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200/60">
                Hole {hole.holeNumber} · shot {shotNumber}
              </p>
              <p className="mt-1 text-sm text-emerald-100/60">
                {strokes} {strokes === 1 ? "stroke" : "strokes"}
                {penaltyStrokes > 0 ? ` · ${penaltyStrokes} penalty` : ""}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/15 p-1">
              {(["RH", "LH"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={cn(
                    "rounded px-2 py-1 text-xs font-semibold",
                    handed === value ? "bg-[#e7ff6a] text-[#102217]" : "text-white/60",
                  )}
                  onClick={() => onHandedChange(value)}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

          {shot && simulation ? (
            <>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                <PlaybackProgress className="h-full bg-[#e7ff6a]" />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <ReplayFact label="Club" value={shot.clubType} />
                <ReplayFact
                  label="Ball speed"
                  value={`${shot.metrics.ballSpeedMph.value?.toFixed(1)} mph`}
                />
                <ReplayFact
                  label={simulation.penalty ? "Penalty" : "Lie"}
                  value={
                    simulation.penalty
                      ? formatPenalty(simulation.penalty)
                      : formatSurface(simulation.finalSurface)
                  }
                  alert={Boolean(simulation.penalty)}
                />
                <ReplayFact label="Remaining" value={`${remainingYd?.toFixed(0)} yd`} />
              </div>
              {playback >= 1 ? (
                <>
                  {onGreen && !simulation.penalty ? (
                    <RoundAutoPuttStatus
                      remainingYd={remainingYd ?? 0}
                      saving={sync === "saving"}
                    />
                  ) : (
                    <Button
                      type="button"
                      className="mt-3 w-full"
                      disabled={sync !== "ready"}
                      onClick={onContinue}
                    >
                      {sync === "saving"
                        ? "Saving shot…"
                        : simulation.penalty
                          ? "Return to last lie"
                          : "Ready for next shot"}
                    </Button>
                  )}
                  {rules.mulligansAllowed ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-2 w-full !border-white/15 !bg-transparent !text-white hover:!bg-white/10"
                      disabled={sync !== "ready"}
                      onClick={onMulligan}
                    >
                      Mulligan
                    </Button>
                  ) : null}
                  {sync === "error" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="mt-2 w-full"
                      onClick={onRetry}
                    >
                      Retry saving this shot
                    </Button>
                  ) : null}
                </>
              ) : (
                <p className="mt-3 text-xs text-emerald-100/50">Simulating measured shot…</p>
              )}
            </>
          ) : strategy.status === "loading" ? (
            <p className="mt-3 text-sm text-emerald-100/60">Loading your measured bag…</p>
          ) : selectedClub && strategy.document ? (
            <>
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {strategy.document.clubs.map((club) => (
                  <button
                    key={club.clubId}
                    type="button"
                    className={cn(
                      "min-w-fit rounded-lg border px-3 py-2 text-sm font-semibold",
                      club.clubId === selectedClub.clubId
                        ? "border-[#e7ff6a] bg-[#e7ff6a] text-[#102217]"
                        : "border-white/10 bg-white/5",
                    )}
                    aria-label={`Tell launch monitor ${club.clubType} is selected`}
                    onClick={() => onSelectClub(club.clubId)}
                  >
                    {club.clubType}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-300/20 bg-emerald-300/5 px-3 py-2 text-xs text-emerald-100/75">
                <Radio className="size-4 shrink-0 text-emerald-300" />
                Hit {selectedClub.clubType} when the monitor reports ready. Only the next shot will
                be shown.
              </div>
            </>
          ) : (
            <p className="mt-3 text-sm leading-6 text-amber-100/70">
              Live play needs a measured bag profile so Course Twin can send the selected club to
              GSPro.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function RoundAutoPuttStatus({ remainingYd, saving }: { remainingYd: number; saving: boolean }) {
  const putts = courseTwinAutomaticPuttCount(remainingYd);
  return (
    <div
      className="mt-3 rounded-lg border border-emerald-300/20 bg-emerald-300/5 px-3 py-2 text-sm text-emerald-100/80"
      role="status"
      aria-live="polite"
    >
      <p className="font-semibold">Green reached · automatic putt-out</p>
      <p className="mt-1 text-xs text-emerald-100/60">
        {putts} modelled {putts === 1 ? "putt" : "putts"} added
        {saving ? " · saving and advancing…" : " · advancing to the next hole…"}
      </p>
      <p className="mt-1 text-xs text-emerald-100/50">
        10 ft or less counts as one putt; farther away counts as two.
      </p>
    </div>
  );
}

function CameraControlButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className="grid min-h-9 place-items-center rounded-lg border border-white/10 bg-white/5 text-emerald-50 transition-colors hover:border-emerald-300/30 hover:bg-emerald-300/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function ModeButton({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        "min-h-10 rounded-lg text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        active ? "bg-[#e7ff79] text-[#102217]" : "text-emerald-100/85 hover:bg-white/5",
      )}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function toTerrainPoint(
  point: CourseTwinPoint,
  sampleTerrain: CourseTwinTerrainSampler,
): [number, number, number] {
  return [point[0], sampleTerrain(point[0], point[2]) + 1.1, point[2]];
}

function terrainSurfacePoint(
  point: CourseTwinPoint,
  sampleTerrain: CourseTwinTerrainSampler,
  lift = 0,
): [number, number, number] {
  return [point[0], sampleTerrain(point[0], point[2]) + lift, point[2]];
}

function setPerspectiveFov(camera: THREE.PerspectiveCamera, fov: number) {
  const focalLength =
    (0.5 * camera.getFilmHeight()) / Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
  camera.setFocalLength(focalLength);
}

function formatYards(value: number | null) {
  return value === null ? "—" : `${Math.round(value)} yd`;
}

function formatSurface(surface: CourseTwinSurface) {
  return surface
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatPenalty(penalty: NonNullable<CourseTwinReplaySimulation["penalty"]>) {
  return penalty === "water" ? "Water" : "Out of bounds";
}

const savedSwingDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/London",
});
function formatSavedSwing(sample: CourseTwinVirtualShot["sampled"]) {
  const date = savedSwingDate.format(new Date(sample.recordedAt));
  return sample.recordedNumber === null ? date : date + " #" + sample.recordedNumber;
}
function formatVirtualShape(spinAxisDeg: number | null) {
  if (spinAxisDeg === null) return "Axis unavailable";
  const magnitude = Math.abs(spinAxisDeg);
  if (magnitude < 0.1) return "Straight";
  const strength = magnitude < 4 ? "Soft" : magnitude < 9 ? "Shaped" : "Strong";
  return `${strength} ${spinAxisDeg > 0 ? "left" : "right"} · ${magnitude.toFixed(1)}°`;
}

function formatVirtualShotKind(kind: CourseTwinVirtualShotKind) {
  if (kind === "bunker-splash") return "Bunker splash";
  if (kind === "half") return "Half shot";
  if (kind === "full") return "Full swing";
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

function formatProbability(probability: number) {
  return `${Math.round(probability * 100)}%`;
}

function strategyConfidenceCopy(club: CourseTwinStrategyClub) {
  if (club.confidence === "measured") {
    return `Measured confidence (${Math.round(club.confidenceScore)}%).`;
  }
  if (club.confidence === "developing") {
    return `Developing confidence from ${club.sampleSize} measured shots.`;
  }
  return `Low sample: only ${club.sampleSize} measured shots.`;
}

function courseTwinWindVector(rules: CourseTwinRoundRules) {
  const speedMps = rules.windSpeedMph * 0.44704;
  const flowBearingRadians = THREE.MathUtils.degToRad((rules.windDirectionDeg + 180) % 360);
  return {
    x: Math.sin(flowBearingRadians) * speedMps,
    y: 0,
    z: -Math.cos(flowBearingRadians) * speedMps,
  };
}

function buildRoundShotPayload({
  shot,
  clubSpeedMph = null,
  simulation,
  clubId,
  source,
  ledgerHoleNumber,
}: {
  shot: CourseTwinReplayShot;
  simulation: CourseTwinReplaySimulation;
  clubId: string;
  source: CourseTwinShotEventPayload["source"];
  ledgerHoleNumber: number;
  clubSpeedMph?: number | null;
}): CourseTwinShotEventPayload {
  return {
    holeNumber: ledgerHoleNumber,
    shotNumber: shot.holeShotNumber ?? 1,
    clubId,
    clubType: shot.clubType,
    source,
    start: shot.start,
    carryEnd: [simulation.carryPosition.x, simulation.carryPosition.y, simulation.carryPosition.z],
    totalEnd: [simulation.finalPosition.x, simulation.finalPosition.y, simulation.finalPosition.z],
    metrics: {
      carryYd:
        source === "modelled" && shot.metrics.carryYd.value !== null
          ? shot.metrics.carryYd.value
          : simulation.carryDistanceM / 0.9144,
      ...(source === "modelled" &&
      shot.metrics.sideCarryYd.provenance === "measured" &&
      shot.metrics.sideCarryYd.value !== null
        ? {
            recordedFlight: {
              sideCarryYd: shot.metrics.sideCarryYd.value,
              apexFt: shot.metrics.apexFt.value,
            },
          }
        : {}),
      totalYd: simulation.totalDistanceM / 0.9144,
      ballSpeedMph: shot.metrics.ballSpeedMph.value,
      clubSpeedMph,
      launchAngleDeg: shot.metrics.launchAngleDeg.value,
      launchDirectionDeg: shot.metrics.launchDirectionDeg?.value ?? null,
      spinRate: shot.metrics.spinRate.value,
      spinAxis: shot.metrics.spinAxis.value,
    },
    result: {
      finalSurface: simulation.finalSurface,
      penalty: simulation.penalty,
      bounceCount: simulation.bounceCount,
      ...(source === "modelled" && simulation.cupEntryTimeS !== undefined
        ? { holed: true as const }
        : {}),
    },
  };
}
