"use client";
import { coursePerspective } from "./course-twin-atmosphere";

import { roundedContour } from "@/lib/course-twin-contours";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { clipCourseTwinCut } from "@/lib/course-twin-render-sampler";
import type { CourseTwinTerrainAsset } from "@/lib/course-twin-contract";
import type { CourseTwinPoint } from "@/lib/course-twin-contract";
import type { CourseTwinTerrainSampler } from "@/lib/course-twin-terrain";
import type { CourseContext } from "./course-twin-buildings";
import { BlenderVegetation } from "./course-twin-blender-vegetation";

export function CourseTwinRoads({
  terrain,
  context,
  sampleTerrain,
  high,
}: {
  terrain?: CourseTwinTerrainAsset | null;
  context: CourseContext | null;
  sampleTerrain: CourseTwinTerrainSampler;
  high: boolean;
}) {
  const cars = useMemo(
    () => (context?.cars ?? []).map((car) => ({ ...car, y: sampleTerrain(car.x, car.z) + 0.08 })),
    [context, sampleTerrain],
  );
  const geometry = useMemo(() => {
    if (!context || !terrain) return null;
    const positions: number[] = [],
      colours: number[] = [],
      attributes: number[] = [];
    const pavement = (
      coords: ArrayLike<number>,
      indices: ArrayLike<number> | undefined,
      hex: string,
      raise: number,
      verge = 0,
    ) => {
      const vertices = clipCourseTwinCut(terrain, high, coords, indices);
      const colour = new THREE.Color(hex);
      for (let i = 0; i < vertices.length; i += 3) {
        const x = vertices[i],
          z = vertices[i + 2];
        positions.push(x, sampleTerrain(x, z) + raise, z);
        colours.push(colour.r, colour.g, colour.b);
        attributes.push(vertices[i + 1], verge);
      }
    };
    // One strip carries a signed lateral coordinate through the terrain
    // cuts. Paint a verge in the same pass instead of layering two roads.
    const strip = (
      points: CourseTwinPoint[],
      width: number,
      hex: string,
      raise: number,
      shoulder = 0,
    ) => {
      if (points.length < 2) return;
      const half = (width + Math.abs(shoulder)) * 0.5;
      const crossSections: number[] = [];
      const indices: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const previous = points[Math.max(0, i - 1)],
          next = points[Math.min(points.length - 1, i + 1)];
        const dx = next[0] - previous[0],
          dz = next[2] - previous[2];
        const scale = half / (Math.hypot(dx, dz) || 1);
        const [x, , z] = points[i];
        crossSections.push(x - dz * scale, -1, z + dx * scale, x + dz * scale, 1, z - dx * scale);
        if (i > 0) {
          const v = 2 * i;
          indices.push(v - 2, v, v - 1, v - 1, v, v + 1);
        }
      }
      pavement(crossSections, indices, hex, raise, (Math.sign(shoulder) * width) / (2 * half));
    };
    for (const area of context.parking ?? []) {
      const shape = new THREE.Shape(area.ring.map(([x, , z]) => new THREE.Vector2(x, -z)));
      const polygon = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
      pavement(polygon.getAttribute("position").array, polygon.index?.array, "#60625d", 0.025);
      polygon.dispose();
    }
    for (const road of context.roads ?? []) {
      const path = ["footway", "path", "track", "cycleway", "pedestrian"].includes(road.kind);
      const centre = path ? roundedContour(road.points, 5, false) : road.points;
      strip(
        centre,
        road.width,
        path ? "#a29b81" : "#555b5c",
        path ? 0.028 : 0.042,
        path ? -0.25 : 0.7,
      );
    }
    for (const car of context.cars ?? []) {
      const c = Math.cos(car.rotation),
        s = Math.sin(car.rotation);
      for (const side of [-1, 1]) {
        const x = car.x + side * 1.4 * c,
          z = car.z - side * 1.4 * s;
        strip(
          [
            [x - 2.5 * s, 0, z - 2.5 * c],
            [x + 2.5 * s, 0, z + 2.5 * c],
          ],
          0.075,
          "#d4d1b9",
          0.07,
        );
      }
    }
    if (!positions.length) return null;
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    merged.setAttribute("roadSpan", new THREE.Float32BufferAttribute(attributes, 2));
    merged.computeVertexNormals();
    return merged;
  }, [context, sampleTerrain, terrain, high]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return (
    <group name="Mapped roads and inferred parked cars" userData={{ decorativeOnly: true }}>
      {geometry ? (
        <mesh geometry={geometry} receiveShadow>
          <meshStandardMaterial
            vertexColors
            roughness={0.96}
            side={THREE.DoubleSide}
            polygonOffset
            polygonOffsetFactor={-2}
            polygonOffsetUnits={-2}
            onBeforeCompile={(shader) => {
              coursePerspective(shader);
              shader.vertexShader =
                "attribute vec2 roadSpan; varying vec2 vSpan; varying vec3 vPavementPosition;\n" +
                shader.vertexShader.replace(
                  "#include <begin_vertex>",
                  "#include <begin_vertex>\nvSpan=roadSpan; vPavementPosition = position;",
                );
              shader.fragmentShader =
                "varying vec2 vSpan; varying vec3 vPavementPosition;\n" +
                shader.fragmentShader.replace(
                  "#include <color_fragment>",
                  `#include <color_fragment>
        if(abs(vSpan.y)>.001){
          float antialias = clamp(fwidth(vSpan.x)*.65,.003,.18);
          float border=smoothstep(abs(vSpan.y)-antialias,abs(vSpan.y)+antialias,abs(vSpan.x));
          vec3 edge=vSpan.y<0. ? vec3(.21,.19,.112) : vec3(.28,.28,.245);
          diffuseColor.rgb=mix(diffuseColor.rgb,edge,border);
        }
        float pavementGrain=fract(sin(dot(floor(vPavementPosition.xz*12.0),vec2(12.9898,78.233)))*43758.5453);
        float pavementDistance=1.0-smoothstep(25.0,100.0,length(vViewPosition));
        float pavementWear = sin(vPavementPosition.x*0.18 + sin(vPavementPosition.z*0.11))*sin(vPavementPosition.z*0.23);
        diffuseColor.rgb *= 1.0+(pavementGrain-0.5)*0.10*pavementDistance + pavementWear*0.025;
      `,
                );
            }}
            customProgramCacheKey={() => "course-pavement-grain-v3"}
          />
        </mesh>
      ) : null}
      {context?.cars?.length ? (
        <BlenderVegetation
          key={`cars-${context.courseId}-${high}`}
          asset="parked_car"
          instances={cars}
          high={high}
          fallback={() => null}
        />
      ) : null}
    </group>
  );
}
