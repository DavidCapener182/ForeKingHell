import { Vector3 } from "three";

/** One local daylight shadow, never a map stretched across the entire catalogue. */
// Matched compass bearing at midday and late afternoon keeps terrain and contact shadows aligned.
export const COURSE_SUN_DIRECTION = new Vector3(0.91, 0.82, -0.415).normalize();
export const LATE_SUN_DIRECTION = new Vector3(0.91, 0.27, -0.415).normalize();
const right = new Vector3().crossVectors(new Vector3(0, 1, 0), COURSE_SUN_DIRECTION).normalize();
const upDay = new Vector3().crossVectors(COURSE_SUN_DIRECTION, right).normalize();
const upLate = new Vector3().crossVectors(LATE_SUN_DIRECTION, right).normalize();

export function fitCourseShadow(
  focus: Vector3,
  halfExtent: number,
  resolution: number,
  golden = false,
) {
  const up = golden ? upLate : upDay;
  const direction = golden ? LATE_SUN_DIRECTION : COURSE_SUN_DIRECTION;
  const texel = (halfExtent * 2) / resolution;
  // Snap in light space, not world X/Z: camera pans smaller than a shadow texel
  // must not slide the texture across stationary leaves and grass.
  const centre = right
    .clone()
    .multiplyScalar(Math.round(focus.dot(right) / texel) * texel)
    .addScaledVector(up, Math.round(focus.dot(up) / texel) * texel)
    .addScaledVector(direction, focus.dot(direction));
  return { centre, position: centre.clone().addScaledVector(direction, 550), texel };
}
