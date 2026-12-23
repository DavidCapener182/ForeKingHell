import { readFileSync } from "node:fs";
import { FloatType, SphericalHarmonics3, Vector3 } from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { expect, it } from "vitest";
import { COURSE_SUN_DIRECTION } from "@/lib/course-twin-shadow-fit";
import { courseDaylightSH, courseEnvironmentYaw } from "./course-twin-daylight";

it("keeps the mobile light probe aligned with the current HDR and the shadow sun", () => {
  const file = readFileSync("public/course-twins/common/blender-v1/daylight.hdr");
  const { data, width, height } = new HDRLoader()
    .setDataType(FloatType)
    .parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  if (!(data instanceof Float32Array) || !width || !height) throw Error("Invalid sky map");
  const sh = new SphericalHarmonics3(),
    basis = Array<number>(9);
  const dir = new Vector3(),
    rgb = new Vector3();
  let peak = 0,
    sunHeading = 0;
  for (let y = 0; y < height; y++) {
    const theta = (Math.PI * (y + 0.5)) / height;
    const solidAngle = (2 * Math.PI ** 2 * Math.sin(theta)) / (width * height);
    for (let x = 0; x < width; x++) {
      const phi = 2 * Math.PI * ((x + 0.5) / width - 0.5) + courseEnvironmentYaw;
      dir.set(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi));
      SphericalHarmonics3.getBasisAt(dir, basis);
      rgb.fromArray(data, 4 * (x + y * width));
      if (rgb.y > peak) {
        peak = rgb.y;
        sunHeading = phi;
      }
      rgb.clampScalar(0, 8);
      sh.coefficients.forEach((c, i) => c.addScaledVector(rgb, basis[i] * solidAngle));
    }
  }
  expect(sunHeading).toBeCloseTo(Math.atan2(COURSE_SUN_DIRECTION.z, COURSE_SUN_DIRECTION.x), 4);
  expect(sh.toArray().map((v) => Number(v.toFixed(6)))).toEqual(courseDaylightSH);
});
