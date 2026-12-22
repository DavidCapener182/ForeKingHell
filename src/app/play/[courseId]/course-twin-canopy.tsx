"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { SceneryInstance } from "@/lib/course-twin-scenery";
import { coursePerspective } from "./course-twin-atmosphere";
import { courseWindShader } from "./course-twin-wind";

type Layer = "distant" | "tree" | "palm" | "shrub" | "top" | "leaves" | "fronds";

/** Orient silhouettes per instance. Crossed planes produce conspicuous X shapes
 * in the aerial view and edge-on gaps when orbiting the tee. Blend in a crown
 * above the trunk as the viewing angle steepens. Shadows use the light's view. */
function foliageShader(
  shader: THREE.WebGLProgramParametersWithUniforms,
  layer: Layer,
  depth: boolean,
) {
  const top = layer === "top";
  const bough = layer === "leaves" || layer === "fronds";
  if (!top && layer !== "distant") courseWindShader(shader, true);
  shader.vertexShader = shader.vertexShader.replace(
    "#include <begin_vertex>",
    `
    #include <begin_vertex>
    #ifdef USE_INSTANCING
    vec3 centre=instanceMatrix[3].xyz;
    vec3 viewDir=normalize(cameraPosition-centre);
    ${
      top
        ? `
      // Lay flat against the tree top, disappearing at grazing angles.
      transformed *= smoothstep(0.26,0.64,viewDir.y);
    `
        : `
      vec3 side=normalize(vec3(viewDir.z+0.00001,0.0,-viewDir.x));
      vec3 up=${bough ? "cross(viewDir,side)" : "vec3(0.,1.,0.)"};
      float width=length(instanceMatrix[0].xyz);
      float height=length(instanceMatrix[1].xyz);
      vec3 facing=side*width*position.x + up*height*position.y;
      ${layer === "tree" || layer === "distant" ? "facing *= 1.0 - smoothstep(0.78,0.99,viewDir.y);" : ""}
      transformed=inverse(mat3(instanceMatrix))*facing;
    `
    }
    #endif
  `,
  );
  if (depth) return;
  coursePerspective(shader);
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <map_fragment>",
    `
    #include <map_fragment>
    // Retain the photographic leaf colours. Add cool shade around the lower branches.
    vec3 lookDir = normalize(vCourseLook);
    vec3 sunSide = normalize(vec3(-lookDir.z,0.,lookDir.x) + vec3(0.00001,0.,0.));
    float sunAngle = dot(courseSun,sunSide);
    float light=smoothstep(0.02,1.08,vMapUv.y + sunAngle * (vMapUv.x - 0.5) * 0.87);
    float backlight=pow(max(dot(lookDir,courseSun),0.), 4.0);
    float leaf = clamp(diffuseColor.g * 3.0,0.,1.);
    diffuseColor.rgb*=mix(vec3(0.26,0.38,0.51),vec3(1.27,1.03,0.66),light);
    diffuseColor.rgb += vec3(0.22,0.115,0.019) * pow(leaf,2.) * backlight * light;
  `,
  );
}

/** Each lobe is a different size and is anchored to the 3D branch structure.
 * The same six clumps are reused on each tree with a seeded rotation and tint. */
export function BranchLeaves({
  instances,
  texture,
}: {
  instances: SceneryInstance[];
  texture: THREE.Texture;
}) {
  const clusters = useMemo(
    () =>
      instances.flatMap((tree) => {
        const { x, y, z, height: h, rotation: r, widthScale: w, tint } = tree;
        return Array.from({ length: 6 }, (_, i) => {
          const angle = r + 2.4 * i;
          const radius = i === 5 ? 0 : (0.16 + 0.024 * Math.sin(i + r)) * w * h;
          const height = h * (0.36 + (Math.sin(i * 4 + r) + 1) * 0.045);
          const level = i === 5 ? 0.85 : 0.58 + i * 0.046;
          return {
            ...tree,
            x: x + radius * Math.cos(angle),
            z: z + radius * Math.sin(angle),
            y: y + level * h - height * 0.5,
            height,
            widthScale: w * 1.12,
            tint: tint * 0.66 + (level - 0.78) * 2.4,
            rotation: angle,
          };
        });
      }),
    [instances],
  );
  return <FoliageLayer texture={texture} instances={clusters} layer="leaves" />;
}
export function FoliageLayer({
  texture,
  instances,
  layer,
}: {
  texture: THREE.Texture;
  instances: SceneryInstance[];
  layer: Layer;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const depth = useMemo(() => {
    const material = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: texture,
      alphaTest: 0.31,
      side: THREE.DoubleSide,
    });
    material.onBeforeCompile = (shader) => foliageShader(shader, layer, true);
    material.customProgramCacheKey = () => "course-foliage-depth-" + layer;
    return material;
  }, [layer, texture]);
  useEffect(() => () => depth.dispose(), [depth]);
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const form = new THREE.Object3D();
    const colour = new THREE.Color();
    instances.forEach((p, index) => {
      const width = p.height * p.widthScale;
      const top = layer === "top";
      const shrub = layer === "shrub";
      form.position.set(p.x, p.y + p.height * (top ? 0.68 : shrub ? 0.37 : 0.47), p.z);
      if (layer === "fronds") {
        form.position.y = p.y + p.height * 0.86;
        form.scale.set(width * 1.08, p.height * 0.55, 1);
      } else if (top) {
        form.rotation.set(-Math.PI / 2, p.rotation * 0.14, 0, "YXZ");
        form.scale.set(width * 0.91, width * 0.86, 1);
      } else {
        form.scale.set(shrub ? width * 1.55 : width, p.height, 1);
      }
      const light = 0.93 + p.tint * 0.25;
      if (layer === "leaves" || layer === "fronds" || top)
        colour.setRGB(light * 0.68, light * 0.86, light * 0.94);
      else colour.setRGB(light * 0.79, light * 1.05, 1.12 - p.tint * 0.15);
      mesh.setColorAt(index, colour);
      form.updateMatrix();
      mesh.setMatrixAt(index, form.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [layer, instances]);
  if (!instances.length) return null;
  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, instances.length]}
      customDepthMaterial={depth}
      castShadow={layer !== "top" && layer !== "distant"}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={texture}
        toneMapped={false}
        alphaTest={0.31}
        side={THREE.DoubleSide}
        onBeforeCompile={(shader) => foliageShader(shader, layer, false)}
        customProgramCacheKey={() => "course-foliage-" + layer}
      />
    </instancedMesh>
  );
}
