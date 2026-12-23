"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { coursePerspective } from "./course-twin-atmosphere";
import { courseWindShader } from "./course-twin-wind";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { partitionScenery, type SceneryInstance } from "@/lib/course-twin-scenery";
import { meadowPatches } from "@/lib/course-twin-meadow";

type Part = {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  depth?: THREE.MeshDepthMaterial;
};
type Library = { near: Part[]; mid: Part[]; dispose: () => void };

/** The cutouts represent many leaves, rather than one flat opaque face.
 * Shade the crown by its outward direction and transmit warm backlight. */
function oakLighting(shader: THREE.WebGLProgramParametersWithUniforms, leaves: boolean) {
  const varying = "varying vec3 vBranch;\n";
  shader.vertexShader =
    varying +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vBranch = mat3(instanceMatrix) * (position - vec3(0.,.58,0.));`,
    );
  shader.fragmentShader = varying + shader.fragmentShader;
  if (leaves) {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        // The embedded small cutout has black transparent texels. Compensate
        // for dark filtering along a leaf edge and at distant mip levels.
        diffuseColor.rgb *= vec3(4.1,2.45,4.2) / max(.56,diffuseColor.a);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `
        vec3 sunDir = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
        vec3 ray = normalize(vCourseLook);
        vec3 outward = normalize(vBranch);
        float rim = smoothstep(-.64,.92,dot(outward,sunDir));
        float sky = smoothstep(-.7,1.,outward.y);
        float through = pow(max(dot(ray,sunDir),0.),3.5);
        vec3 bounced = mix(vec3(.23,.31,.36),vec3(.84,.79,.47),.55*rim+.45*sky);
        vec3 translucent = vec3(.76,.53,.18)*through*(.16+.84*rim);
        outgoingLight = totalDiffuse*.56 + totalSpecular*.24 + diffuseColor.rgb*(bounced+translucent);
        #include <opaque_fragment>`,
      );
  } else {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
      #include <color_fragment>
      vec2 bark = vBranch.xz + .017*sin(vBranch.y*vec2(9.,13.));
      float ridges = sin(123.*bark.x+2.8*sin(23.*bark.y))*cos(71.*bark.y);
      float fadeGrain = 1.0-smoothstep(.008,.04,length(fwidth(bark)));
      diffuseColor.rgb *= vec3(1.68,1.91,2.08)*(1.+.28*fadeGrain*ridges);`,
    );
  }
}

async function loadLibrary(asset: string, signal: AbortSignal, high: boolean): Promise<Library> {
  const scenes: THREE.Group[] = [];
  const parts: Part[] = [];
  const dispose = () => {
    const textures = new Set<THREE.Texture>();
    const materials = new Set<THREE.Material>();
    for (const scene of scenes)
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        for (const material of Array.isArray(object.material)
          ? object.material
          : [object.material]) {
          materials.add(material);
          for (const value of Object.values(material))
            if (value instanceof THREE.Texture) textures.add(value);
        }
      });
    parts.forEach((p) => {
      p.geometry.dispose();
      p.depth?.dispose();
    });
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };
  try {
    const levels: Part[][] = [];
    // Sequential, optional downloads; terrain and existing billboards stay usable.
    for (const lod of high ? ["near", "mid"] : ["mid"]) {
      const response = await fetch(`/course-twins/common/blender-v1/${asset}-${lod}.glb`, {
        signal,
      });
      if (!response.ok) throw new Error(`Scenery HTTP ${response.status}`);
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength > 6 * 1024 * 1024) throw new Error("Scenery exceeds runtime budget");
      // Decode embedded GLB images through the browser's image pipeline.
      // ImageBitmapLoader would fetch each local blob again as a connection.
      const loader = new GLTFLoader();
      loader.register((parser) => {
        parser.textureLoader = new THREE.TextureLoader(loader.manager);
        return { name: "CourseEmbeddedTextures" };
      });
      const gltf = await loader.parseAsync(bytes, "");
      scenes.push(gltf.scene);
      if (signal.aborted) throw new Error("Scenery load cancelled");
      gltf.scene.updateMatrixWorld(true);
      const level: Part[] = [];
      gltf.scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
        for (const material of Array.isArray(object.material)
          ? object.material
          : [object.material]) {
          if (material instanceof THREE.MeshStandardMaterial) {
            if (asset === "fescue") {
              material.side = THREE.DoubleSide;
              material.emissive.setRGB(0.05, 0.075, 0.018);
            }
            if (asset === "park_oak" && material.map) material.alphaTest = 0.39;
            // Preserve exported opaque bark/paint/glass behaviour. Only cutout
            // foliage needs double-sided rendering and an alpha shadow mask.
            const cutout = material.alphaTest > 0 || /leaf|leaves|foliage/i.test(material.name);
            if (cutout) {
              material.transparent = false;
              material.alphaTest = Math.max(0.35, material.alphaTest);
              material.side = THREE.DoubleSide;
              material.shadowSide = THREE.DoubleSide;
              material.roughness = 0.9;
              // Preserve diffuse light in the textured oak canopy and sunlit grass.
              if (!material.emissiveMap && asset !== "fescue")
                material.emissive.setRGB(0.013, 0.028, 0.006);
            }
          }
        }
        let depth: THREE.MeshDepthMaterial | undefined;
        if (object.material instanceof THREE.MeshStandardMaterial) {
          const leaves = Boolean(object.material.map);
          object.material.onBeforeCompile = (shader) => {
            if (asset !== "parked_car") courseWindShader(shader);
            coursePerspective(shader);
            if (asset === "park_oak") oakLighting(shader, leaves);
          };
          object.material.customProgramCacheKey = () => `course-model-${asset}-${leaves}`;
        }
        if (asset !== "parked_car" && object.material instanceof THREE.MeshStandardMaterial) {
          depth = new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking,
            map: object.material.map,
            alphaTest: object.material.alphaTest,
            side: object.material.side,
          });
          depth.onBeforeCompile = (shader) => courseWindShader(shader);
          depth.customProgramCacheKey = () => "course-model-wind-depth-v1";
        }
        const part = { geometry, material: object.material, depth };
        level.push(part);
        parts.push(part);
      });
      if (!level.length) throw new Error("Empty scenery model");
      levels.push(level);
    }
    return { near: levels[0], mid: levels.at(-1)!, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

export function BlenderVegetation({
  asset,
  instances,
  high,
  fallback,
  detail,
}: {
  asset:
    "fescue" | "park_oak" | "tree_small_02" | "shrub_04" | "rough_grass" | "palm" | "parked_car";
  instances: SceneryInstance[];
  high: boolean;
  fallback: (instances: SceneryInstance[]) => ReactNode;
  detail?: (instances: SceneryInstance[]) => ReactNode;
}) {
  const [library, setLibrary] = useState<Library | null>(null);
  const patches = useMemo(
    () => (asset === "fescue" ? meadowPatches(instances) : []),
    [asset, instances],
  );
  const [partition, setPartition] = useState(() =>
    partitionScenery(instances, { x: 1e9, y: 0, z: 0 }, high),
  );
  const previous = useRef("");
  const frustum = useMemo(() => new THREE.Frustum(), []);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const sphere = useMemo(() => new THREE.Sphere(), []);
  const elapsed = useRef(0);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("scenery") === "off") return;
    const controller = new AbortController();
    let active: Library | null = null;
    const timer = setTimeout(() => {
      loadLibrary(asset, controller.signal, high)
        .then((result) => {
          if (controller.signal.aborted) {
            result.dispose();
            return;
          }
          active = result;
          setLibrary(result);
        })
        .catch((error) => {
          if (!controller.signal.aborted)
            console.warn("Optional Blender scenery unavailable; retaining billboards.", error);
        });
    }, 1200);
    return () => {
      clearTimeout(timer);
      controller.abort();
      active?.dispose();
    };
  }, [asset, high]);
  useFrame(({ camera, size }, delta) => {
    elapsed.current += delta;
    if (asset === "fescue" || elapsed.current < 0.35 || !library) return;
    elapsed.current = 0;
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    const focalPixels = (size.height * camera.projectionMatrix.elements[5]) / 2;
    const next = partitionScenery(instances, camera.position, high, asset === "parked_car", {
      focalPixels,
      previous: partition,
      visible: (p) => {
        sphere.center.set(p.x, p.y + p.height / 2, p.z);
        sphere.radius = p.height * Math.max(0.6, p.widthScale);
        return frustum.intersectsSphere(sphere);
      },
    });
    const key = next.near.join(",") + "/" + next.mid.join(",") + "/" + next.visibleFar;
    if (key !== previous.current) {
      previous.current = key;
      setPartition(next);
    }
  });
  const valid =
    library &&
    partition.far.length + partition.near.length + partition.mid.length === instances.length;
  return (
    <group
      name={`Blender decorative ${asset}`}
      userData={{
        lod: {
          asset,
          loaded: Boolean(library),
          near: partition.near.length,
          mid: partition.mid.length,
          far: partition.far.length,
          visibleFar: partition.visibleFar,
        },
        decorativeOnly: true,
        source:
          asset === "park_oak" ||
          asset === "fescue" ||
          asset === "rough_grass" ||
          asset === "palm" ||
          asset === "parked_car"
            ? "Original Blender procedural model"
            : "Poly Haven CC0",
        inferredPlacement: true,
      }}
    >
      {asset === "fescue" && library
        ? library[high ? "near" : "mid"].flatMap((part, i) =>
            patches.map(([key, patch]) => (
              <ModelInstances
                key={i + "-" + key}
                part={part}
                vehicles={false}
                instances={patch}
                casts={high}
              />
            )),
          )
        : null}
      {asset !== "fescue" && fallback(valid ? partition.far.map((i) => instances[i]) : instances)}
      {valid && detail?.([...partition.near, ...partition.mid].map((i) => instances[i]))}
      {valid && asset !== "fescue"
        ? (["near", "mid"] as const).map((lod) =>
            library[lod].map((part, index) => (
              <ModelInstances
                key={`${lod}-${index}`}
                part={part}
                vehicles={asset === "parked_car"}
                instances={partition[lod].map((i) => instances[i])}
              />
            )),
          )
        : null}
    </group>
  );
}

function ModelInstances({
  part,
  instances,
  vehicles,
  casts = true,
}: {
  part: Part;
  instances: SceneryInstance[];
  vehicles: boolean;
  casts?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const transform = new THREE.Object3D();
    const colour = new THREE.Color();
    instances.forEach((p, i) => {
      transform.position.set(p.x, p.y, p.z);
      transform.rotation.set(0, p.rotation, 0);
      transform.scale.set(p.height * p.widthScale, p.height, p.height * p.widthScale);
      transform.updateMatrix();
      ref.current!.setMatrixAt(i, transform.matrix);
      if (vehicles && !Array.isArray(part.material) && part.material.name === "paint")
        colour.setHex([0xe3e2dc, 0x899198, 0x354b60, 0x833a34, 0x404449, 0x576968][p.variant % 6]);
      else if (!Array.isArray(part.material) && part.material.name === "Grass")
        colour.setRGB(1 + p.tint * 0.36, 1 + p.tint * 0.18, 1 - p.tint * 0.15);
      else colour.setRGB(1 + p.tint * 0.17, 1 + p.tint * 0.09, 1 - p.tint * 0.09);
      ref.current!.setColorAt(i, colour);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [instances, vehicles, part.material]);
  useEffect(() => {
    const mesh = ref.current;
    return () => mesh?.dispose();
  }, [instances.length]);
  if (!instances.length) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[part.geometry, part.material, instances.length]}
      castShadow={casts}
      customDepthMaterial={part.depth}
      receiveShadow
      dispose={null}
    />
  );
}
