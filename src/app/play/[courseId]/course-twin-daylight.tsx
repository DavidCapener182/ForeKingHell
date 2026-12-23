"use client";

import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import {
  DataUtils,
  LightProbe,
  PMREMGenerator,
  SphericalHarmonics3,
  type WebGLRenderTarget,
} from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

// Cosine-weighted irradiance is evaluated by Three. The incident radiance
// coefficients come from the bundled HDR, with the direct sun capped because
// CourseTwinSunlight already supplies that light and its directional shadows.
// See course-twin-daylight.test.ts for the solid-angle integration.
// prettier-ignore
export const courseDaylightSH = [
  0.608792,  0.557245,  0.645846,
 -0.362238, -0.202783,  0.145621,
 -0.039141, -0.046788, -0.072054,
 -0.056317, -0.009409,  0.084989,
  0.165769,  0.158690,  0.184863,
 -0.003373, -0.014911, -0.049145,
 -0.118532, -0.084731, -0.031856,
 -0.046501, -0.044211, -0.045578,
 -0.079195, -0.045160,  0.019525,
];
export const courseEnvironmentYaw = -1.1580435556322675;

/** Both modes share the baked sky irradiance. Detailed mode also prefilters
 * the specular environment. Balanced needs no HDR download or GPU convolution. */
export function CourseTwinDaylight({ high }: { high: boolean }) {
  const { gl, scene } = useThree();
  const probe = useMemo(
    () => new LightProbe(new SphericalHarmonics3().fromArray(courseDaylightSH), 0.68),
    [],
  );
  useEffect(() => {
    if (!high || new URLSearchParams(window.location.search).get("scenery") === "off") return;
    if (
      !gl.extensions.has("EXT_color_buffer_float") &&
      !gl.extensions.has("EXT_color_buffer_half_float")
    )
      return;
    let cancelled = false;
    let target: WebGLRenderTarget | null = null;
    const previous = scene.environment;
    const intensity = scene.environmentIntensity;
    const rotation = scene.environmentRotation.clone();
    const timer = setTimeout(() => {
      new HDRLoader().load(
        "/course-twins/common/blender-v1/daylight.hdr",
        (texture) => {
          if (cancelled) {
            texture.dispose();
            return;
          }
          const generator = new PMREMGenerator(gl);
          try {
            // Match the diffuse bake. RGBE radiance is nonnegative, so the
            // half-float bit patterns sort in the same order as the values.
            const data = texture.image.data;
            const max = DataUtils.toHalfFloat(8);
            if (data instanceof Uint16Array) {
              for (let i = 0; i < data.length; i++) data[i] = Math.min(data[i], max);
            }
            target = generator.fromEquirectangular(texture);
            scene.environment = target.texture;
            scene.environmentRotation.y = -courseEnvironmentYaw;
            scene.environmentIntensity = 0.36;
            probe.intensity = 0.32;
          } finally {
            texture.dispose();
            generator.dispose();
          }
        },
        undefined,
        () => {
          /* The baked probe remains available offline. */
        },
      );
    }, 1800);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (target && scene.environment === target.texture) {
        scene.environment = previous;
        scene.environmentIntensity = intensity;
        scene.environmentRotation.copy(rotation);
        probe.intensity = 0.68;
      }
      target?.dispose();
    };
  }, [high, gl, scene, probe]);
  return <primitive object={probe} />;
}
