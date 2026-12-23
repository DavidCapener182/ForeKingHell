"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useCourseSun } from "./course-twin-sunlight";
import type { CourseTwinTerrainSampler } from "@/lib/course-twin-terrain";
import { useProgressiveCourseImagery } from "./course-twin-progressive-texture";
import { pinMarkerOpacity } from "./course-twin-markers";

/** Real-world metre scale; the sewn hoist stays fixed while the free edge flutters. */
export function HoleFlag({
  position,
  ground,
  marker,
}: {
  position: [number, number, number];
  ground: CourseTwinTerrainSampler;
  marker: boolean;
}) {
  const sun = useCourseSun();
  const [px, py, pz] = position;
  const shadow = useMemo(() => {
    // The flagstick is narrower than a mobile shadow-map texel. Project a
    // thin penumbra onto the green along the same sun vector as the trees.
    const vertices: number[] = [],
      uv: number[] = [],
      triangles: number[] = [];
    const steps = 80;
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const h = t * 2.39;
      let r = h / sun.y;
      for (let i = 0; i < 3; i++) r = (h + py - ground(px - sun.x * r, pz - sun.z * r)) / sun.y;
      for (const side of [-1, 1]) {
        const spread = side * (0.037 + 0.051 * t);
        const x = px - sun.x * r + sun.z * spread,
          z = pz - sun.z * r - sun.x * spread;
        vertices.push(x - px, ground(x, z) - py + 0.004, z - pz);
        uv.push(side, t);
      }
      const i = step * 2;
      if (step > 0) triangles.push(i - 2, i - 1, i, i - 1, i, i + 1);
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    shape.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    shape.setIndex(triangles);
    return shape;
  }, [px, py, pz, ground, sun]);
  useEffect(() => () => shadow.dispose(), [shadow]);
  const gl = useThree((state) => state.gl);
  const logo = useProgressiveCourseImagery("/icons/lmwt-icon-192.png", gl);
  const pole = useRef<THREE.Group>(null);
  const flag = useRef<THREE.Group>(null);
  const cloth = useRef<THREE.PlaneGeometry>(null);
  const print = useMemo(() => {
    if (!logo || !(logo.image instanceof HTMLImageElement)) return null;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 320;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.scale(0.5, 0.5);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 1024, 640);
    context.strokeStyle = "#c89b42";
    context.lineWidth = 12;
    context.strokeRect(26, 26, 972, 588);
    context.drawImage(logo.image, 240, 48, 544, 544);
    // A stitched hoist and hem remain visible without baking any directional light.
    context.strokeStyle = "#d8d8d0";
    context.lineWidth = 2;
    context.setLineDash([5, 5]);
    context.strokeRect(12, 12, 1000, 616);
    context.beginPath();
    context.moveTo(58, 12);
    context.lineTo(58, 628);
    context.stroke();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return texture;
  }, [logo, gl]);
  useEffect(() => () => print?.dispose(), [print]);

  useFrame(({ clock, scene, camera, size }) => {
    // Subpixel geometry flickers in the approach view. Preserve the pin position
    // and height while keeping a narrow screen-space silhouette at distance.
    if (flag.current && pole.current && camera instanceof THREE.PerspectiveCamera) {
      const distance = camera.position.distanceTo(flag.current.position);
      const pixel =
        (2 * distance) / (Math.max(1, size.height) * camera.projectionMatrix.elements[5]);
      flag.current.visible = !marker || pinMarkerOpacity(pixel) < 0.9;
      if (!flag.current.visible) return;
      const width = THREE.MathUtils.clamp((pixel * 1.4) / 0.028, 1, 3.5);
      pole.current.scale.set(width, 1, width);
    }
    if (!cloth.current) return;
    const time = scene.userData.courseTimeS ?? clock.elapsedTime;
    const vertices = cloth.current.attributes.position;
    const uv = cloth.current.attributes.uv;
    for (let i = 0; i < vertices.count; i++) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      const wave = Math.sin(u * 8 - time * 2.1 + v * 1.2);
      vertices.setXYZ(
        i,
        u * 1.05,
        (v - 0.5) * 0.66 - 0.075 * u * u,
        u * (0.055 * wave + 0.025 * Math.sin(u * 15 - time * 3.2 + v * 2)),
      );
    }
    vertices.needsUpdate = true;
    cloth.current.computeVertexNormals();
  });

  return (
    <group ref={flag} position={position} name="LM World Tour flagstick">
      <mesh geometry={shadow} renderOrder={9}>
        <shaderMaterial
          transparent
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-3}
          side={THREE.DoubleSide}
          vertexShader={`varying vec2 shaft; void main(){shaft=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
          fragmentShader={`
          varying vec2 shaft;
          void main(){
            float blur=smoothstep(0.18,0.93,abs(shaft.x));
            float fade=1.-smoothstep(0.955,1.,shaft.y);
            gl_FragColor=vec4(.032,.099,.08,(1.-blur)*fade*mix(0.59,0.19,shaft.y));
            #include <colorspace_fragment>
          }`}
        />
      </mesh>
      <group scale={0.8}>
        <group ref={pole}>
          <mesh position={[0, 1.48, 0]}>
            <cylinderGeometry args={[0.014, 0.019, 2.96, 16]} />
            <meshStandardMaterial color="#eeeae0" roughness={0.32} metalness={0.25} />
          </mesh>
          <mesh position={[0, 0.46, 0]}>
            <cylinderGeometry args={[0.0195, 0.0195, 0.86, 16]} />
            <meshStandardMaterial color="#142b30" roughness={0.4} metalness={0.25} />
          </mesh>
          <mesh position={[0, 2.99, 0]} castShadow>
            <sphereGeometry args={[0.031, 16, 12]} />
            <meshStandardMaterial color="#d1ac5e" metalness={0.75} roughness={0.3} />
          </mesh>
        </group>
        <group rotation={[0, -0.34, 0]}>
          <mesh position={[0.018, 2.58, 0]} castShadow receiveShadow>
            <planeGeometry ref={cloth} args={[1.05, 0.66, 24, 12]} />
            <meshStandardMaterial
              key={print?.uuid ?? "plain"}
              map={print}
              emissiveMap={print}
              emissive="#ffeece"
              emissiveIntensity={0.18}
              color="#ffffff"
              side={THREE.DoubleSide}
              roughness={0.93}
              metalness={0}
            />
          </mesh>
          {[2.29, 2.87].map((height) => (
            <mesh key={height} position={[0, height, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.024, 0.006, 6, 12]} />
              <meshStandardMaterial color="#bcbdb7" metalness={0.7} roughness={0.35} />
            </mesh>
          ))}
        </group>
      </group>
      <mesh position={[0, 0.009, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.054, 32]} />
        <meshBasicMaterial color="#08110b" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.054, 0.061, 32]} />
        <meshStandardMaterial color="#d6d5c7" roughness={0.6} />
      </mesh>
    </group>
  );
}
