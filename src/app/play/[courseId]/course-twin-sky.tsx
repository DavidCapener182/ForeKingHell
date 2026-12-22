"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { CourseTwinManifest } from "@/lib/course-twin-contract";
import type { CourseTwinTerrainSampler } from "@/lib/course-twin-terrain";

import { courseSkySample } from "./course-twin-atmosphere";
import { COURSE_SUN_DIRECTION, LATE_SUN_DIRECTION } from "@/lib/course-twin-shadow-fit";
import { useCourseSun } from "./course-twin-sunlight";

export function CourseAtmosphere({ distance }: { distance: number }) {
  return (
    <fog
      attach="fog"
      args={["#d7e8ee", Math.max(24, distance * 0.81), Math.max(1050, distance * 2.1)]}
    />
  );
}

// One draw for three distant silhouettes with real parallax as the camera
// follows the ball. These sit outside the whole terrain package. They are
// atmosphere only, with no effect on aiming, surface queries or the map.
type HorizonProps = Pick<CourseTwinManifest, "bounds" | "holes"> & {
  ground: CourseTwinTerrainSampler;
};

function horizonGeometry({ bounds, holes, ground }: HorizonProps) {
  const x = (bounds.minX + bounds.maxX) * 0.5;
  const z = (bounds.minZ + bounds.maxZ) * 0.5;
  const radius = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) * 0.5;
  // Some source packages store tee elevations above sea level. The camera
  // and landscape use heights relative to the course's local origin.
  const heights = holes
    .flatMap(({ tee, green }) => [ground(tee[0], tee[2]), ground(green[0], green[2])])
    .filter(Number.isFinite);
  const centre = heights.length ? heights.reduce((sum, h) => sum + h, 0) / heights.length : 0;
  const relief = heights.length
    ? Math.min(1, (Math.max(...heights) - Math.min(...heights)) / 52)
    : 0;
  const positions: number[] = [],
    colours: number[] = [],
    indices: number[] = [];
  // Far to near, with subtle irregularity at the scale of a tree crown.
  const steps = 1536;
  for (let layer = 0; layer < 3; layer++) {
    const start = positions.length / 3;
    const d = radius + 200 + (2 - layer) * 480;
    for (let i = 0; i < steps; i++) {
      const t = (i * Math.PI * 2) / steps;
      const q = t + layer * 2.1 + centre * 0.1;
      const slope =
        0.46 * Math.cos(q * 4) +
        0.24 * Math.sin(q * 9) +
        0.17 * Math.cos(q * 17) +
        0.05 * Math.sin(q * 61);
      const canopy = Math.sin(306 * q) * 1.6 + Math.cos(q * 179) * 1.1 + Math.cos(92 * q) * 1.4;
      const rise = (2 - layer) * (10 + 22 * relief) + 10;
      const height = centre + rise * (1 + slope * 0.7) + canopy;
      const px = x + Math.cos(t) * d,
        pz = z + Math.sin(t) * d;
      const shade = 0.007 * canopy + 0.04 * slope;
      positions.push(px, height, pz, px, centre - 320, pz);
      colours.push(layer, shade, 0, layer, shade, 1);
      const a = start + i * 2,
        b = start + ((i + 1) % steps) * 2;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("profile", new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  return geometry;
}
export function CourseHorizon({ bounds, holes, ground }: HorizonProps) {
  const geometry = useMemo(
    () => horizonGeometry({ bounds, holes, ground }),
    [bounds, holes, ground],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  const sun = useCourseSun();
  const uniforms = useMemo(() => ({ courseSun: { value: sun } }), [sun]);
  return (
    <mesh name="Distant treeline" renderOrder={-90} geometry={geometry}>
      <shaderMaterial
        toneMapped={false}
        uniforms={uniforms}
        depthTest={false}
        depthWrite={false}
        side={THREE.DoubleSide}
        vertexShader={`
   attribute vec3 profile;
   uniform vec3 courseSun;
   varying vec3 tint;
   void main(){
     vec3 look=normalize(position-cameraPosition);
     float sunlit=pow(max(dot(look,courseSun),0.),5.);
     float layer=profile.x*0.5;
     vec3 cool=mix(vec3(0.49,0.596,0.645), vec3(0.265,0.375,0.37), layer);
     vec3 warm=mix(vec3(0.85,0.595,0.408), vec3(0.446,0.347,0.242), layer);
     tint=mix(cool,warm,sunlit) + (profile.y + profile.z*0.12) * (0.34+layer*0.24);
     gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
   }
  `}
        fragmentShader={`
   varying vec3 tint;
   void main(){
     gl_FragColor=vec4(tint,1.);
     #include <colorspace_fragment>
   }
  `}
      />
    </mesh>
  );
}

// A rotation-only sky. A satellite camera and a player at ground level both
// see the horizon at infinity. The sky texture never projects onto the ground.
export function CourseTwinSky({
  panorama,
  evening,
}: {
  panorama: THREE.Texture | null;
  evening: THREE.Texture | null;
}) {
  const sun = useCourseSun();
  const uniforms = useMemo(
    () => ({
      skyMap: { value: panorama },
      skyReady: { value: Boolean(panorama) },
      courseSun: { value: sun },
      evening: { value: evening },
      eveningReady: { value: Boolean(evening) },
    }),
    [panorama, evening, sun],
  );

  if (!panorama && !evening) return <CourseSky golden={sun === LATE_SUN_DIRECTION} />;
  return (
    <mesh raycast={() => null} renderOrder={-100} frustumCulled={false} name="Course sky">
      <sphereGeometry args={[1, 48, 24]} />
      <shaderMaterial
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
        vertexShader={`
          varying vec3 ray;
          void main() {
            ray = position;
            vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
            gl_Position = clip.xyww;
          }
        `}
        fragmentShader={`
          uniform sampler2D skyMap;
          uniform bool skyReady;
          ${courseSkySample}
          varying vec3 ray;
          void main() {
            vec3 d = normalize(ray);
            float altitude = asin(clamp(d.y, -1.0, 1.0));
            float u = abs(atan(d.z, d.x) / 3.14159265);
            float v = clamp(altitude * 1.03 + 0.038, 0.0, 1.0);
            vec3 horizon = vec3(0.68, 0.81, 0.86);
            vec3 zenith = vec3(0.048, 0.21, 0.51);
            vec3 sky = mix(horizon, zenith, smoothstep(-0.06, 0.56, altitude));
            if (skyReady) {
              vec3 clouds = texture2D(skyMap, vec2(u,v)).rgb;
              sky = mix(sky, clouds, 0.94 * (1.0 - smoothstep(0.68, 1.18, altitude)));
            }
            sky = sunset(d,sky);
            gl_FragColor = vec4(sky, 1.0);
            #include <colorspace_fragment>
          }
        `}
      />
    </mesh>
  );
}

// Render the sky at infinity so the horizon is level at every end of the course.
// Directional light and sky use the same sun, including during camera orbits.
const vertexShader = `
varying vec3 ray;
void main(){
 ray=position;
 vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
 gl_Position=clip.xyww;
}`;
const fragmentShader = `
uniform vec3 sun;
uniform float late;
varying vec3 ray;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise2(vec2 p){
 vec2 b=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(b),hash(b+vec2(1,0)),f.x),mix(hash(b+vec2(0,1)),hash(b+1.),f.x),f.y);
}
float vapour(vec2 p){
 float value=0., weight=.54;
 for(int i=0;i<5;i++){
 value+=noise2(p)*weight;
 p=mat2(1.65,1.23,-1.23,1.65)*p+17.2;
 weight*=.5;
 }
 return value;
}
void main(){
 vec3 d=normalize(ray);
 float h=max(0.,d.y);
 float mu=max(0.,dot(d,sun));
 vec3 horizon=mix(vec3(.67,.805,.86),vec3(1.,.692,.395),late);
 vec3 zenith=mix(vec3(.045,.243,.525),vec3(.12,.225,.39),late);
 vec3 sky=mix(horizon,zenith,1.-exp(-h*3.9));
 float fade=smoothstep(.008,.13,h);
 if(h>.008){
 vec2 p=d.xz/(h+.075)*vec2(1.25,1.9);
 float v=vapour(p+vec2(2.1,4.6));
 float cloud=smoothstep(.47,.76,v)*fade;
 vec3 shade=mix(vec3(.54,.65,.76),vec3(.41,.31,.35),late);
 vec3 light=mix(vec3(1.,.985,.94),vec3(1.,.72,.45),late);
 vec3 cloudCol=mix(light,shade,smoothstep(.55,.93,v)*.86);
 sky=mix(sky,cloudCol,cloud*.93);
 sky+=light*(pow(mu,12.)*.13+pow(mu,128.)*.4+smoothstep(.99985,.99996,mu));
 }
 sky=mix(sky,vec3(.19,.295,.22),smoothstep(.01,.18,-d.y));
 gl_FragColor=vec4(sky,1.);
 #include <colorspace_fragment>
}`;

function CourseSky({ golden }: { golden: boolean }) {
  const uniforms = useMemo(
    () => ({
      sun: { value: golden ? LATE_SUN_DIRECTION : COURSE_SUN_DIRECTION },
      late: { value: golden ? 1 : 0 },
    }),
    [golden],
  );
  return (
    <mesh frustumCulled={false} renderOrder={99} raycast={() => null}>
      <sphereGeometry args={[1, 32, 16]} />
      <shaderMaterial
        uniforms={uniforms}
        side={THREE.BackSide}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
