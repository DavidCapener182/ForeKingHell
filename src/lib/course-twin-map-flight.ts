import { courseTwinGreenContours } from "./course-twin-green-contours";
import { createCourseTwinTerrainSampler, decodeCourseTwinHeightmap } from "./course-twin-terrain";
import { createCourseTwinSurfaceClassifier } from "./course-twin-surface";
import { sampleCourseTwinSimulation, simulateCourseTwinReplayShot } from "./course-twin-physics";
import { courseTwinPlaybackMs } from "./course-twin-playback";
import type {
  CourseTwinManifest,
  CourseTwinPoint,
  CourseTwinReplayShot,
} from "./course-twin-contract";
import { browserCourseTwinDeviceSignals } from "./course-twin-performance";

// Replay-only chunk. No WebGL or 3D art required, including on a shared map.
export async function mapFlightEnvironment(
  manifest: CourseTwinManifest,
  holeNumber: number,
  signal: AbortSignal,
) {
  const asset = manifest.terrain.heightmap;
  const { saveData, effectiveType } = browserCourseTwinDeviceSignals();
  let groundHeight: (x: number, z: number) => number = () => 0;
  if (
    asset &&
    !saveData &&
    !["2g", "slow-2g"].includes(effectiveType ?? "") &&
    navigator.onLine !== false
  ) {
    try {
      const response = await fetch(asset.url, { signal });
      if (response.ok) {
        const samples = decodeCourseTwinHeightmap(await response.arrayBuffer(), asset);
        groundHeight = createCourseTwinTerrainSampler(
          asset,
          courseTwinGreenContours(manifest, samples),
          manifest.puttingSurfaces,
        );
      }
    } catch {
      // A level reconstruction is still available when the tile is unavailable.
    }
  }
  const surfaceAt = createCourseTwinSurfaceClassifier(manifest, holeNumber);
  return (shot: CourseTwinReplayShot) => {
    const sim = simulateCourseTwinReplayShot(shot, { surfaceAt, groundHeight });
    const flight: CourseTwinPoint[] = [],
      roll: CourseTwinPoint[] = [];
    for (const [i, f] of sim.frames.entries()) {
      if (i % 5 && i !== sim.frames.length - 1 && f.timeS !== sim.flightTimeS) continue;
      const p: CourseTwinPoint = [f.position.x, f.position.y, f.position.z];
      if (f.timeS <= sim.flightTimeS) flight.push(p);
      if (f.timeS >= sim.flightTimeS) roll.push(p);
    }
    return {
      duration: courseTwinPlaybackMs(sim.totalTimeS),
      flight,
      roll,
      position(progress: number): CourseTwinPoint {
        const f = sampleCourseTwinSimulation(sim, progress);
        return f ? [f.position.x, f.position.y, f.position.z] : shot.start;
      },
    };
  };
}
export type MapFlightSolver = Awaited<ReturnType<typeof mapFlightEnvironment>>;
export type MapFlight = ReturnType<MapFlightSolver>;
