"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { CourseTwinFeature, CourseTwinPoint } from "@/lib/course-twin-contract";
import type { CourseTwinTerrainSampler } from "@/lib/course-twin-terrain";
import { courseTwinFeatureContains } from "@/lib/course-twin-surface";
import { useCourseSun } from "./course-twin-sunlight";
import { seededRandom } from "@/lib/course-twin-vegetation-placement";

/** A turned tee block with brass inlays. Vertex colours keep the two blocks
 * on a single geometry and material, with no extra texture downloads. */
function turnMarker() {
  const enamel = new THREE.Color("#24725a");
  const brass = new THREE.Color("#ffd788");
  const dark = new THREE.Color("#103e34");
  const foot = new THREE.Color("#092f29");
  const profile: [number, number, THREE.Color][] = [
    [0.094, -0.014, foot],
    [0.105, 0.002, foot],
    [0.111, 0.011, dark],
    [0.111, 0.016, brass],
    [0.109, 0.021, brass],
    [0.107, 0.022, enamel],
    [0.091, 0.085, enamel],
    [0.09, 0.09, dark],
    [0.09, 0.091, brass],
    [0.087, 0.102, brass],
    [0.087, 0.103, dark],
    [0.085, 0.11, enamel],
    [0.079, 0.119, enamel],
    [0.065, 0.122, enamel],
    [0.064, 0.122, brass],
    [0.057, 0.123, brass],
    [0.056, 0.123, dark],
    [0, 0.123, dark],
  ];
  const mesh = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    40,
  );
  const colours = Float32Array.from({ length: mesh.attributes.position.count * 3 }, (_, i) => {
    const color = profile[Math.floor(i / 3) % profile.length][2];
    return i % 3 === 0 ? color.r : i % 3 === 1 ? color.g : color.b;
  });
  mesh.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  return mesh;
}

const markerFinish: THREE.MeshStandardMaterial["onBeforeCompile"] = (shader) => {
  // A soft reflection of sky above the horizon on the enamel and brass.
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `
    vec3 reflected = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    float horizon=smoothstep(-.22,.16,reflected.y);
    float fresnel=.035+.4*pow(1.-max(0.,dot(normalize(vViewPosition),normal)),4.);
    outgoingLight+=vec3(.53,.69,.81)*fresnel*horizon+diffuseColor.rgb*.22;
    #include <opaque_fragment>
  `,
  );
};

// A course-wide shadow texel can cover an entire marker. Drape its soft
// footprint along the actual local light ray, even on sloping tees.
function markerShade(x: number, z: number, ground: CourseTwinTerrainSampler, sun: THREE.Vector3) {
  const height = ground(x, z);
  const direction = new THREE.Vector2(-sun.x, -sun.z).normalize();
  let reach = 0.123 / sun.y;
  for (let i = 0; i < 3; i++)
    reach = Math.max(
      0.01,
      Math.min(1, (height + 0.123 - ground(x - sun.x * reach, z - sun.z * reach)) / sun.y),
    );
  const length = reach * Math.hypot(sun.x, sun.z);
  const plane = new THREE.PlaneGeometry(0.4, length + 0.38, 4, 10);
  const positions = plane.getAttribute("position");
  const local = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const along = positions.getY(i) + length * 0.5;
    const across = positions.getX(i);
    const px = x + along * direction.x - across * direction.y;
    const pz = z + along * direction.y + across * direction.x;
    positions.setXYZ(i, px - x, ground(px, pz) - height + 0.0025, pz - z);
    local.set([across, along, length], i * 3);
  }
  plane.setAttribute("footprint", new THREE.BufferAttribute(local, 3));
  return plane;
}

function teeGrass(
  start: CourseTwinPoint,
  heading: number,
  surface: CourseTwinFeature | undefined,
  ground: CourseTwinTerrainSampler,
) {
  const random = seededRandom(14509);
  const groups = 6650,
    blades = 4;
  const positions = new Float32Array(groups * blades * 9);
  const colours = new Uint8Array(groups * blades * 9);
  let count = 0;
  const sin = Math.sin(heading),
    cos = Math.cos(heading);
  for (let i = 0; i < groups; i++) {
    const along = random() * 5.7 - 4.7;
    const across = (random() - 0.5) * 5.4;
    const x = start[0] + along * cos - across * sin,
      z = start[2] + along * sin + across * cos;
    if (surface && !courseTwinFeatureContains(surface, x, z)) continue;
    const y = ground(x, z) - 0.0015;
    const bend = Math.sin(x * 5.4 + z * 1.9) * 0.006;
    const hue = 0.65 + random() * 0.64;
    for (let j = 0; j < blades; j++) {
      const bx = x + (random() - 0.5) * 0.032,
        bz = z + (random() - 0.5) * 0.032;
      const w = 0.001 + random() * 0.0019,
        h = 0.009 + random() * 0.011;
      const dx = bend + (random() - 0.5) * 0.018,
        dz = (random() - 0.5) * 0.015;
      positions.set(
        [bx - sin * w, y, bz + cos * w, bx + sin * w, y, bz - cos * w, bx + dx, y + h, bz + dz],
        count,
      );
      const light = (0.84 + random() * 0.46) * hue;
      colours.set(
        [15 * hue, 33 * hue, 6, 23 * hue, 46 * hue, 10, 54 * light, 92 * light, 20 * light],
        count,
      );
      count += 9;
    }
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute("position", new THREE.BufferAttribute(positions.subarray(0, count), 3));
  result.setAttribute("color", new THREE.BufferAttribute(colours.subarray(0, count), 3, true));
  return result;
}

export function CourseTwinTee({
  start,
  end,
  features,
  ground,
  referenceTee,
}: {
  start: CourseTwinPoint;
  end: CourseTwinPoint;
  features: CourseTwinFeature[];
  ground: CourseTwinTerrainSampler;
  referenceTee: boolean;
}) {
  const heading = Math.atan2(end[2] - start[2], end[0] - start[0]);
  const sun = useCourseSun();
  const detail = useMemo(() => {
    const surface = features.find(
      (f) => f.type === "tee" && courseTwinFeatureContains(f, start[0], start[2]),
    );
    if (!surface && !referenceTee) return null;
    const markers = [-1, 1].flatMap((side) => {
      const x = start[0] - Math.sin(heading) * side * 1.06;
      const z = start[2] + Math.cos(heading) * side * 1.06;
      return !surface || courseTwinFeatureContains(surface, x, z)
        ? [{ side, x, z, y: ground(x, z), shade: markerShade(x, z, ground, sun) }]
        : [];
    });
    return { grass: teeGrass(start, heading, surface, ground), block: turnMarker(), markers };
  }, [features, ground, heading, referenceTee, start, sun]);
  useEffect(
    () => () => {
      detail?.grass.dispose();
      detail?.block.dispose();
      detail?.markers.forEach(({ shade }) => shade.dispose());
    },
    [detail],
  );
  if (!detail) return null;
  return (
    <group name="Tee box detail" userData={{ decorativeOnly: true }}>
      <mesh geometry={detail.grass}>
        <meshBasicMaterial vertexColors side={THREE.DoubleSide} />
      </mesh>
      {detail.markers.map(({ side, x, y, z, shade }) => (
        <group key={side} position={[x, y, z]}>
          <mesh geometry={detail.block} receiveShadow>
            <meshStandardMaterial
              vertexColors
              roughness={0.46}
              metalness={0.13}
              onBeforeCompile={markerFinish}
            />
          </mesh>
          <mesh geometry={shade} renderOrder={8}>
            <shaderMaterial
              transparent
              polygonOffset
              polygonOffsetFactor={-2}
              polygonOffsetUnits={-3}
              depthWrite={false}
              side={THREE.DoubleSide}
              forceSinglePass
              vertexShader={`attribute vec3 footprint; varying vec3 vShadow;
                void main(){vShadow=footprint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
              fragmentShader={`varying vec3 vShadow;
                void main(){
                  float t=clamp(vShadow.y,0.,vShadow.z);
                  float edge=length(vShadow.xy-vec2(0.,t));
                  float penumbra=.012+t*.046;
                  float r=mix(.11,.077,t/vShadow.z);
                  float occlusion=1.-smoothstep(.06,.168,length(vShadow.xy));
                  float shade=(1.-smoothstep(r-penumbra,r+penumbra,edge))*.52;
                  gl_FragColor=vec4(.008,.022,.012,shade+occlusion*.38);
                  #include <colorspace_fragment>
                }`}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
