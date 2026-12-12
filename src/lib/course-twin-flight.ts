import { CatmullRomCurve3, Vector3, MathUtils } from "three";
import type { CourseTwinHole } from "./course-twin-contract";
import type { CourseTwinTerrainSampler } from "./course-twin-terrain";

// Sample by distance along the mapped centreline. A dogleg should slow the turn,
// not change the speed simply because it contains more surveyed points.
export function buildHoleFlight(hole: CourseTwinHole, terrain: CourseTwinTerrainSampler) {
  const path = [hole.tee, ...hole.centerline, hole.green]
    .map(([x, , z]) => new Vector3(x, 0, z))
    .filter((point, i, all) => !i || point.distanceToSquared(all[i - 1]) > 0.01);
  if (path.length < 2) path.unshift(path[0].clone().add(new Vector3(0, 0, 1)));
  const line = new CatmullRomCurve3(path, false, "centripetal");
  const length = line.getLength();
  const eyes: Vector3[] = [],
    targets: Vector3[] = [];
  const count = 64;
  const behind = Math.min(26, length * 0.19);
  // Some survey lines turn back on themselves. A rear offset along a reversed
  // tangent would jump twice its own length in one frame. On those holes trail
  // the actual path, keeping the lateral sweep on the same side of the bend.
  const doublesBack = length > 1.3 * path[0].distanceTo(path[path.length - 1]);
  const launch = line.getTangentAt(0);
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const tangent = doublesBack ? launch : line.getTangentAt(t);
    const sweep = Math.sin(t * Math.PI) * Math.min(length * 0.055, 14) * (doublesBack ? 2 : 1);
    const eye = doublesBack
      ? line
          .getPointAt(Math.max(0, t - behind / length))
          .addScaledVector(launch, Math.min(0, t * length - behind))
      : line.getPointAt(t).addScaledVector(tangent, -behind);
    eye.x -= tangent.z * sweep;
    eye.z += tangent.x * sweep;
    const lift = Math.sin(t * Math.PI);
    eye.y = terrain(eye.x, eye.z) + 9 + Math.min(47, length * 0.18) * lift + t * 8;
    const target = line.getPointAt(Math.min(1, t + Math.min(0.28, 52 / length)));
    target.y = terrain(target.x, target.z) + 1.5;
    eyes.push(eye);
    targets.push(target);
  }
  const trajectory = new CatmullRomCurve3(eyes);
  const look = new CatmullRomCurve3(targets);
  return {
    seconds: MathUtils.clamp(length / 24, 10, 22),
    sample(progress: number, eye: Vector3, target: Vector3) {
      const t = MathUtils.clamp(progress, 0, 1);
      const eased = t * 0.45 + 0.55 * t * t * (3 - 2 * t);
      trajectory.getPoint(eased, eye);
      eye.y = Math.max(eye.y, terrain(eye.x, eye.z) + 8);
      look.getPoint(eased, target);
    },
  };
}
