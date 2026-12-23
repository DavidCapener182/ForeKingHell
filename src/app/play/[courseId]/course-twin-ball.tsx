"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { BALL_RADIUS_M, GRAVITY } from "@/lib/course-twin-contact";
import { frameCourseTwinBall } from "@/lib/course-twin-playback";
import type { CourseTwinFrame } from "@/lib/course-twin-camera";
import {
  sampleCourseTwinSimulation,
  type CourseTwinReplaySimulation,
} from "@/lib/course-twin-physics";
import type { CourseTwinTerrainSampler } from "@/lib/course-twin-terrain";
import { useCourseSun } from "./course-twin-sunlight";

type TrackingProps = {
  simulation: CourseTwinReplaySimulation;
  playback: { current: number };
  ground: CourseTwinTerrainSampler;
};

export function BallFlightCamera({
  simulation,
  playback,
  ground,
  frame,
  pin,
  address,
}: TrackingProps & {
  frame: CourseTwinFrame;
  pin: readonly [number, number, number];
  address: { position: readonly number[]; target: readonly number[]; fov: number } | null;
}) {
  const camera = useThree((s) => s.camera);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const aim = useMemo(() => new THREE.Vector3(), []);
  const axis = useMemo(() => new THREE.Vector3(), []);
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    camera.setViewOffset(
      frame.width,
      frame.height,
      (frame.right - frame.left) / 2,
      (frame.bottom - frame.top) / 2,
      frame.width,
      frame.height,
    );
  }, [camera, frame]);
  useFrame(({ camera }) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const { position, target, fov } = frameCourseTwinBall(
      simulation,
      playback.current,
      frame,
      ground,
      pin,
    );
    // The tee lens is offset to the side. Blend directions, not points
    // metres apart, to avoid snapping sideways on the first frame.
    const age = playback.current * simulation.totalTimeS;
    let lens = fov;
    if (address && age < 0.25 && simulation.flightTimeS > 1.52) {
      const mix = THREE.MathUtils.smoothstep(age, 0, 0.25);
      eye.fromArray(address.position);
      aim.fromArray(address.target).sub(eye).normalize();
      axis.copy(target).sub(position).normalize();
      camera.position.copy(eye).lerp(position, mix);
      camera.lookAt(aim.lerp(axis, mix).add(camera.position));
      lens = THREE.MathUtils.lerp(address.fov, fov, mix);
    } else {
      camera.position.copy(position);
      camera.lookAt(target.x, target.y, target.z);
    }
    if (Math.abs(camera.fov - lens) > 0.001) {
      camera.fov = lens;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }, -1);
  return null;
}

// Keep a short, tapered flight trace legible against both sky and terrain.
// Reproject the last fraction of a second through the current lens so it
// stays attached on camera cuts, when seeking and at low refresh rates.
const TRAIL_SAMPLES = 14;
export function FlightRibbon({
  simulation,
  playback,
}: Pick<TrackingProps, "simulation" | "playback">) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.ShaderMaterial>(null);
  const ribbon = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(
      new Float32Array((TRAIL_SAMPLES + 1) * 6),
      3,
    ).setUsage(THREE.DynamicDrawUsage);
    const uv: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= TRAIL_SAMPLES; i++) {
      const k = i * 2;
      uv.push(-1, i / TRAIL_SAMPLES, 1, i / TRAIL_SAMPLES);
      if (i < TRAIL_SAMPLES) indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    geometry.setAttribute("position", position);
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    return {
      geometry,
      trail: Array.from({ length: TRAIL_SAMPLES + 1 }, () => new THREE.Vector3()),
      uniforms: { strength: { value: 0 } },
    };
  }, []);
  useFrame(({ camera, size }) => {
    if (!mesh.current || !material.current) return;
    const t = playback.current * simulation.totalTimeS;
    const remaining = simulation.flightTimeS - t;
    const strength =
      THREE.MathUtils.smoothstep(t, 0.02, 0.16) * THREE.MathUtils.smoothstep(remaining, 0.22, 0.58);
    mesh.current.visible = strength > 0;
    if (!strength) return;
    const { trail } = ribbon;
    const position = mesh.current.geometry.getAttribute("position");
    for (let i = 0; i <= TRAIL_SAMPLES; i++) {
      const seconds = t - (Math.min(t, 0.15) * i) / TRAIL_SAMPLES;
      const sample = sampleCourseTwinSimulation(simulation, seconds / simulation.totalTimeS)!;
      trail[i].copy(sample.position).project(camera);
      if (trail[i].z > 1 || trail[i].z < -1) {
        mesh.current.visible = false;
        return;
      }
    }
    for (let i = 0; i <= TRAIL_SAMPLES; i++) {
      const a = trail[Math.max(0, i - 1)],
        b = trail[Math.min(TRAIL_SAMPLES, i + 1)];
      const dx = (a.x - b.x) * size.width,
        dy = (a.y - b.y) * size.height;
      const w = (6.8 - (5.4 * i) / TRAIL_SAMPLES) / Math.max(0.01, Math.hypot(dx, dy));
      const x = (dy * w) / size.width,
        y = (-dx * w) / size.height;
      position.setXYZ(i * 2, trail[i].x + x, trail[i].y + y, 0);
      position.setXYZ(i * 2 + 1, trail[i].x - x, trail[i].y - y, 0);
    }
    position.needsUpdate = true;
    material.current.uniforms.strength.value = strength;
  });
  return (
    <mesh
      name="Flight ribbon"
      ref={mesh}
      geometry={ribbon.geometry}
      frustumCulled={false}
      renderOrder={24}
    >
      <shaderMaterial
        ref={material}
        uniforms={ribbon.uniforms}
        transparent
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
        side={THREE.DoubleSide}
        vertexShader={`varying vec2 coord;
        void main(){ coord=uv; gl_Position=vec4(position,1.0); }`}
        fragmentShader={`uniform float strength; varying vec2 coord;
        void main(){
          float edge=abs(coord.x);
          vec3 colour=mix(vec3(1.,.96,.79),vec3(.76,.19,.046),smoothstep(.06,.6,edge));
          float alpha=(1.-smoothstep(.32,.98,edge))*pow(max(0.,1.-coord.y),1.3);
          gl_FragColor=vec4(colour,alpha*.87*strength);
          #include <colorspace_fragment>
        }`}
      />
    </mesh>
  );
}

const UP = new THREE.Vector3(0, 1, 0);

/** A pair of soft penumbras on the local tangent. The course-wide shadow
 * texels are larger than a golf ball, particularly on a mobile GPU. */
function ContactShadow({ size, opacity = 0.64 }: { size: number; opacity?: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[size, size, 1]} renderOrder={10}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
        uniforms={{ strength: { value: opacity } }}
        vertexShader={`
          varying vec2 vPos;
          void main(){ vPos=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
        `}
        fragmentShader={`
          varying vec2 vPos;
          uniform float strength;
          void main(){
            float r=dot(vPos,vPos);
            gl_FragColor=vec4(0.015,0.034,0.012,(1.0-smoothstep(0.12,1.0,r))*strength);
            #include <colorspace_fragment>
          }
        `}
      />
    </mesh>
  );
}

const dimpleMaterial: THREE.MeshStandardMaterial["onBeforeCompile"] = (shader) => {
  shader.vertexShader =
    "varying vec3 ballLocal;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nballLocal = position;",
    );
  shader.fragmentShader =
    "varying vec3 ballLocal;\n" +
    shader.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      `
    #include <normal_fragment_maps>
    vec3 unitBall = normalize(ballLocal);
    float band = asin(clamp(unitBall.y,-1.,1.))*5.41;
    float row = floor(band + 0.5);
    float cols = max(3.0, floor(31.0*cos(row/5.41)+0.5));
    float u = atan(unitBall.x,unitBall.z)*0.159154943*cols+0.5*mod(row,2.);
    vec2 coord = vec2(fract(u+0.5)-0.5,band-row);
    float depression = (1.0-smoothstep(0.02,0.21,dot(coord,coord)));
    float sharp = 1.0-smoothstep(.035,.16,length(fwidth(unitBall)));
    vec3 dx = dFdx(vViewPosition), dy=dFdy(vViewPosition);
    vec3 a = cross(dy,normal), b = cross(normal,dx);
    float det = dot(dx,a);
    vec3 gradient = dFdx(depression)*a+dFdy(depression)*b;
    normal=normalize(normal - 0.00032*sharp*gradient*sign(det)/max(0.00000001,abs(det)));
    // An ink alignment stripe stays readable after the dimples become
    // sub-pixel. Use the sphere coordinates so it revolves with the ball.
    float mark = abs(unitBall.x);
    float width = max(0.002,fwidth(unitBall.x));
    float ink = (1.0-smoothstep(.04,.04+.68*width,mark)) * smoothstep(-.04,.4,unitBall.z);
    ink += (1.0-smoothstep(0.055,0.055+width,length(unitBall.xy-vec2(0.0,0.26))))*step(unitBall.z,0.0);
    ink=clamp(ink*(1.-smoothstep(.11,.38,length(fwidth(unitBall)))),0.,1.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.012,0.038,0.054),ink);
    totalEmissiveRadiance*=1.-ink*.94;
    `,
    );
};

/** A regulation-size sphere at close range. Only its minimum screen size
 * grows at distance to keep a white ball legible against bright clouds. */
export function CourseTwinBall({
  ground,
  shot,
  resting,
}: {
  ground: CourseTwinTerrainSampler;
  shot?: Omit<TrackingProps, "ground">;
  resting?: { x: number; y: number; z: number };
}) {
  const sun = useCourseSun();
  const sphere = useRef<THREE.Mesh>(null);
  const contact = useRef<THREE.Group>(null);
  const cast = useRef<THREE.Group>(null);
  const ellipse = useRef<THREE.Group>(null);
  const slopeRotation = useMemo(() => new THREE.Quaternion(), []);
  const localLight = useMemo(() => new THREE.Vector3(), []);
  const axis = useMemo(() => new THREE.Vector3(), []);
  const normal = useMemo(() => new THREE.Vector3(), []);
  const cameraSpace = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const ball = sphere.current,
      base = contact.current,
      shadow = cast.current;
    if (!ball || !base || !shadow) return;
    const f = shot && sampleCourseTwinSimulation(shot.simulation, shot.playback.current);
    const p = f?.position ?? resting;
    if (!p) return;
    const entry = shot?.simulation.cupEntryTimeS;
    const falling = f && entry !== undefined ? Math.max(0, f.timeS - entry) : 0;
    const drop = 0.5 * GRAVITY * falling * falling;
    const submerged = shot?.simulation.penalty === "water" && shot.playback.current >= 1;
    ball.visible = !submerged && drop < 2 * BALL_RADIUS_M;
    if (!ball.visible) {
      base.visible = false;
      shadow.visible = false;
      return;
    }
    const floor = ground(p.x, p.z);
    const gap = Math.max(0, p.y - floor - BALL_RADIUS_M);
    const distance = -cameraSpace.copy(p).applyMatrix4(camera.matrixWorldInverse).z;
    const pixels = shot ? 4.65 : 3.75;
    const radius = Math.max(
      BALL_RADIUS_M,
      (2 * pixels * distance) / (size.height * camera.projectionMatrix.elements[5]),
    );
    ball.scale.setScalar(radius);
    ball.position.set(p.x, floor + gap + radius * (1 - drop / BALL_RADIUS_M), p.z);
    if (f && shot) {
      const { input, carryPosition: carry, flightTimeS } = shot.simulation;
      const { x, z } = input.direction;
      const angle = ((Math.min(f.timeS, flightTimeS) * Math.PI) / 30) * input.backSpinRpm;
      const roll =
        f.timeS > flightTimeS ? ((p.x - carry.x) * x + (p.z - carry.z) * z) / BALL_RADIUS_M : 0;
      ball.quaternion.setFromAxisAngle(axis.set(-z, 0, x), angle - roll);
    }
    base.visible = !falling && gap < 0.22 && distance < 95;
    shadow.visible = !falling && gap < 0.95 && distance < 95;
    if (!shadow.visible) return;
    const r = 0.06;
    normal
      .set(
        ground(p.x - r, p.z) - ground(p.x + r, p.z),
        2 * r,
        ground(p.x, p.z - r) - ground(p.x, p.z + r),
      )
      .normalize();
    base.quaternion.setFromUnitVectors(UP, normal);
    base.position.set(p.x, floor + 0.002, p.z);
    base.scale.setScalar(radius * (1 - Math.min(1, gap / 0.22)));
    // Intersect the ray through the ball with the local slope. The
    // projection of a sphere is an ellipse stretched along that tangent.
    const incidence = normal.dot(sun);
    if (!ellipse.current || incidence <= 0) {
      shadow.visible = false;
      return;
    }
    const stretch = 1 / Math.max(0.18, incidence);
    const shift = (gap + BALL_RADIUS_M) * normal.y * stretch;
    localLight.copy(sun).applyQuaternion(slopeRotation.copy(base.quaternion).invert());
    ellipse.current.rotation.y = -Math.atan2(localLight.z, localLight.x);
    ellipse.current.scale.x = stretch;
    const sx = p.x - sun.x * shift,
      sz = p.z - sun.z * shift;
    shadow.position.set(sx, ground(sx, sz) + 0.002, sz);
    shadow.quaternion.copy(base.quaternion);
    shadow.scale.setScalar(
      radius * (1 - Math.min(1, gap / 0.95)) * THREE.MathUtils.smoothstep(incidence, 0, 0.15),
    );
  });
  return (
    <group name="Golf ball">
      <group ref={contact}>
        <ContactShadow size={1.75} opacity={0.86} />
      </group>
      <group ref={cast}>
        <group ref={ellipse}>
          <ContactShadow size={1.36} opacity={0.54} />
        </group>
      </group>
      <mesh ref={sphere} renderOrder={28}>
        <sphereGeometry args={[1, 40, 28]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#e2ecff"
          emissiveIntensity={0.31}
          roughness={0.38}
          onBeforeCompile={dimpleMaterial}
        />
      </mesh>
    </group>
  );
}
