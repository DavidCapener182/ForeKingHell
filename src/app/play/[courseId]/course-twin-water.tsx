"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CourseTwinFeature } from "@/lib/course-twin-contract";
import type { CourseTwinTerrainSampler } from "@/lib/course-twin-terrain";
import { GRAVITY } from "@/lib/course-twin-contact";
import { courseTwinFeatureContains } from "@/lib/course-twin-surface";
import { useCourseSun } from "./course-twin-sunlight";
import { seededRandom } from "@/lib/course-twin-vegetation-placement";
import { coursePerspective, courseSkySample } from "./course-twin-atmosphere";
import { windTime } from "./course-twin-wind";
import { appendTimberFace, islandShore, type TimberEdge } from "./course-twin-bulkhead";

function lakeGeometry(features: CourseTwinFeature[], ground: CourseTwinTerrainSampler) {
  const pools: {
    feature: CourseTwinFeature;
    height: number;
    bounds: THREE.Box3;
    radius: number;
  }[] = [];
  const parts: THREE.BufferGeometry[] = [];
  const banks: THREE.BufferGeometry[] = [];
  const random = seededRandom(823);
  const lakes = features.filter((feature) => feature.type === "water");
  // Allocate blades in proportion to each shoreline. Distant ponds at the
  // start of a large package must not consume the whole course's budget.
  const segments = lakes.reduce(
    (sum, lake) => sum + lake.rings.reduce((n, ring) => n + ring.length, 0),
    0,
  );
  for (const feature of lakes) {
    const [outer, ...islands] = feature.rings;
    if (!outer?.length) continue;
    const bank: number[] = [],
      colours: number[] = [];
    const shape = new THREE.Shape(outer.map((p) => new THREE.Vector2(p[0], -p[2])));
    shape.holes = islands.map(
      (ring) => new THREE.Path(ring.map((p) => new THREE.Vector2(p[0], -p[2]))),
    );
    const patch = new THREE.ShapeGeometry(shape);
    const island = islandShore(feature, ground);
    const height =
      island?.level ?? outer.reduce((sum, [x, , z]) => sum + ground(x, z), 0) / outer.length + 0.18;
    patch.rotateX(-Math.PI / 2).translate(0, height, 0);
    patch.computeBoundingBox();
    patch.computeBoundingSphere();
    pools.push({
      feature,
      height,
      bounds: patch.boundingBox!,
      radius: patch.boundingSphere!.radius,
    });
    parts.push(patch);

    // Connect the level water to the draped bank, including the inside of
    // every dry island. Split long spans so they follow changes in elevation.
    for (const ring of feature.rings) {
      const side =
        (ring === outer ? 1 : -1) *
        Math.sign(
          ring.reduce((area, p, i) => {
            const q = ring[(i + 1) % ring.length];
            return area + p[0] * q[2] - q[0] * p[2];
          }, 0),
        );
      const points: THREE.Vector2[] = [];
      for (let i = 0; i < ring.length; i++) {
        const [x, , z] = ring[i],
          [ex, , ez] = ring[(i + 1) % ring.length];
        const steps = Math.min(100, Math.ceil(Math.hypot(ex - x, ez - z) / 1.6));
        for (let k = 0; k < steps; k++)
          points.push(new THREE.Vector2(x + ((ex - x) * k) / steps, z + ((ez - z) * k) / steps));
      }
      if (points.length < 3) continue;
      let reedBudget = Math.floor((18_000 * ring.length) / segments);
      const density = Math.min(1, reedBudget / (points.length * 6));
      const wall: (TimberEdge | null)[] | null = island && ring === outer ? [] : null;
      const rows = points.map((p, i) => {
        const tangent = points[(i + 1) % points.length]
          .clone()
          .sub(points[(i + points.length - 1) % points.length])
          .normalize();
        const nx = tangent.y * side,
          nz = -tangent.x * side;
        const x = p.x,
          z = p.y;
        const land = ground(x, z);
        const width = Math.min(2.1, 0.5 + Math.max(0, height - land) * 2.7);
        const timber = wall && island?.aroundGreen(x, z);
        const shelf = timber ? 0.06 : 0.12 + random() * 0.16;
        const sx = x + shelf * nx,
          sz = z + shelf * nz;
        const sy = timber
          ? Math.max(height + 0.51, land + 0.035)
          : Math.max(height + 0.018, ground(sx, sz)) + 0.023 + random() * 0.025;
        wall?.push(timber ? { x, y: sy + 0.013, z, nx, nz } : null);
        const backX = x + width * nx,
          backZ = z + width * nz;
        // Grow broken clusters at the waterline instead of placing them
        // uniformly on top of the bank. Leave the mapped playing area alone.
        const rise = sy - height;
        const stand = Math.sin(x * 0.73 + z * 0.04) * Math.cos(z * 0.33 + x * 0.29);
        if (!timber && reedBudget > 0 && random() < (0.39 + 0.33 * stand) * density && rise < 2.4) {
          const blades = Math.min(reedBudget, 9 + Math.floor(random() * 13));
          const length = (0.13 + random() * 0.19) * (1 + Math.min(0.95, rise) * 1.25);
          const inset = Math.min(1, 0.075 / rise);
          for (let j = 0; j < blades; j++) {
            const offset = (random() - 0.5) * 0.86;
            const tx = x + inset * shelf * nx + offset * tangent.x,
              tz = z + inset * shelf * nz + offset * tangent.y;
            const w = 0.011 + random() * 0.025;
            bank.push(
              tx - w * tangent.x,
              height - 0.02,
              tz - w * tangent.y,
              tx + w * tangent.x,
              height - 0.02,
              tz + w * tangent.y,
              tx + (random() - 0.36) * 0.27 - nx * 0.13,
              height + length * (0.5 + random() * 0.6),
              tz + (random() - 0.42) * 0.23 - nz * 0.13,
            );
            const sun = 0.55 + random() * 0.6;
            colours.push(
              0.018,
              0.035,
              0.009,
              0.033,
              0.049,
              0.009,
              0.148 * sun,
              0.222 * sun,
              0.045 * sun,
            );
          }
          reedBudget -= blades;
        }
        const light = 0.75 + random() * 0.34;
        return [
          [x, height - 0.08, z, 0.044, 0.036, 0.019],
          [sx, sy, sz, 0.049 * light, 0.097 * light, 0.02],
          [backX, ground(backX, backZ) - 0.02, backZ, 0.105, 0.19, 0.04],
        ];
      });
      if (wall) appendTimberFace(wall, height, bank, colours);
      for (let j = 0; j < rows.length; j++) {
        const a = rows[j],
          b = rows[(j + 1) % rows.length];
        for (let k = 0; k < 2; k++) {
          for (const v of [a[k], b[k], a[k + 1], a[k + 1], b[k], b[k + 1]]) {
            bank.push(v[0], v[1], v[2]);
            colours.push(v[3], v[4], v[5]);
          }
        }
      }
    }
    const shore = new THREE.BufferGeometry();
    shore.setAttribute("position", new THREE.Float32BufferAttribute(bank, 3));
    shore.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    shore.computeVertexNormals();
    banks.push(shore);
  }
  const water = parts.length ? mergeGeometries(parts) : null;
  for (const g of parts) g.dispose();

  return { pools, water, banks };
}

/** A small seamless height field. Independent octaves and three moving
 * samplings below keep successive wave crests from marching in rows. */
function rippleTexture() {
  const side = 256;
  const random = seededRandom(2207);
  const noise = Float32Array.from({ length: side * side }, () => random() * 2 - 1);
  const data = new Uint8Array(side * side * 4);
  const falloff = (x: number) => x * x * (3 - 2 * x);
  const sample = (x: number, y: number, s: number) => {
    const u = x / s,
      v = y / s,
      a = Math.floor(u),
      b = Math.floor(v);
    const t = falloff(u - a),
      f = falloff(v - b);
    const at = (i: number, j: number) => noise[((j * s) % side) * side + ((i * s) % side)];
    return (
      ((1 - t) * at(a, b) + t * at(a + 1, b)) * (1 - f) +
      ((1 - t) * at(a, b + 1) + t * at(a + 1, b + 1)) * f
    );
  };
  const pixel = (x: number, y: number) => ((y + side) % side) * side + ((x + side) % side);
  const h = Float32Array.from(noise, (_, i) => {
    const x = i % side,
      y = Math.floor(i / side);
    return (
      sample(x, y, 16) + sample(x, y, 8) * 0.63 + sample(x, y, 4) * 0.36 + sample(x, y, 2) * 0.15
    );
  });
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const i = pixel(x, y) * 4;
      const encode = (dv: number) => Math.round(128 + 127 * Math.tanh(2 * dv));
      data[i] = encode(h[pixel(x + 1, y)] - h[pixel(x - 1, y)]);
      data[i + 1] = encode(h[pixel(x, y + 1)] - h[pixel(x, y - 1)]);
      data[i + 2] = encode(h[pixel(x, y)] * 0.5);
      data[i + 3] = 255;
    }
  const texture = new THREE.DataTexture(data, side, side);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Use at most one small projective reflection for the dominant lake. Reuse
 * its matrix while the camera pans and fall back to the sky at the edges.
 * Distant ponds and vertical maps never require a second landscape pass. */
function createReflection(high: boolean, hdr: boolean) {
  const mirror = new THREE.PerspectiveCamera();
  const projection = new THREE.Matrix4(),
    eye = new THREE.Matrix4();
  const frustum = new THREE.Frustum(),
    plane = new THREE.Plane();
  const direction = new THREE.Vector3(),
    skyward = new THREE.Vector3(0, 1, 0);
  const clip = new THREE.Vector4(),
    farCorner = new THREE.Vector4();
  const target = new THREE.WebGLRenderTarget(high ? 544 : 336, high ? 400 : 272, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false,
  });
  const level = { value: -1e6 };
  const previous = new THREE.Matrix4();
  let refreshed = -Infinity;
  return {
    target,
    level,
    projection,
    update(
      camera: THREE.Camera,
      gl: THREE.WebGLRenderer,
      scene: THREE.Scene,
      water: THREE.Mesh,
      foreground: THREE.Group,
      ponds: ReturnType<typeof lakeGeometry>["pools"],
      time: number,
    ) {
      if (!(camera instanceof THREE.PerspectiveCamera)) return;
      // Ignore the throttle when a replay seeks back or a paused camera moves.
      const elapsed = time - refreshed;
      if (elapsed > 0 && elapsed < (high ? 1 / 24 : 1 / 15) - 0.001) return;
      camera.updateMatrixWorld();
      eye.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (previous.equals(eye) && elapsed >= 0 && elapsed < 1.1) return;
      refreshed = time;
      previous.copy(eye);
      frustum.setFromProjectionMatrix(eye);
      let levelY = -1e6,
        best = 0.085;
      for (const pond of ponds) {
        const delta = camera.position.y - pond.height;
        if (delta < 0.08 || delta > 138 || !frustum.intersectsBox(pond.bounds)) continue;
        const score =
          Math.min(pond.radius, 100) / (pond.bounds.distanceToPoint(camera.position) + 25);
        if (score > best) {
          levelY = pond.height;
          best = score;
        }
      }
      if (levelY === -1e6) {
        level.value = levelY;
        return;
      }
      camera.getWorldDirection(direction);
      direction.y = -direction.y;
      mirror.position.copy(camera.position);
      mirror.position.y = 2 * levelY - camera.position.y;
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      mirror.up.x *= -1;
      mirror.up.z *= -1;
      mirror.lookAt(direction.add(mirror.position));
      mirror.near = camera.near;
      mirror.far = camera.far;
      mirror.updateMatrixWorld();
      const p = mirror.projectionMatrix.copy(camera.projectionMatrix);
      p.elements[9] *= -1;
      mirror.projectionMatrixInverse.copy(p).invert();
      projection.multiplyMatrices(p, mirror.matrixWorldInverse);

      // Oblique near clip at the surface. Keep the bank and trees while
      // removing the ground below the mirror plane.
      plane.set(skyward, -levelY).applyMatrix4(mirror.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      farCorner
        .set(Math.sign(clip.x), Math.sign(clip.y), 1, 1)
        .applyMatrix4(mirror.projectionMatrixInverse);
      const denom = clip.dot(farCorner);
      if (denom < 1e-5) {
        level.value = -1e6;
        return;
      }
      clip.multiplyScalar(2 / denom);
      p.elements[2] = clip.x;
      p.elements[6] = clip.y;
      p.elements[10] = clip.z + 1;
      p.elements[14] = clip.w;
      mirror.projectionMatrixInverse.copy(p).invert();
      const current = gl.getRenderTarget(),
        shadows = gl.shadowMap.autoUpdate;
      const visible = foreground.visible;
      try {
        gl.shadowMap.autoUpdate = false;
        water.visible = false;
        foreground.visible = false;
        gl.setRenderTarget(target);
        gl.clear();
        gl.render(scene, mirror);
        level.value = levelY;
      } finally {
        foreground.visible = visible;
        water.visible = true;
        gl.shadowMap.autoUpdate = shadows;
        gl.setRenderTarget(current);
      }
    },
  };
}

const lakeNormals = `
  vec2 wind = vec2(.19,-.054)*waterTime;
  vec3 swell=texture2D(ripples,(vLake.xz+wind)*vec2(.021,.051)).rgb-.5;
  mat2 turn=mat2(.85,.527,-.527,.85);
  vec2 fine=texture2D(ripples,turn*(vLake.xz-wind*.53)*vec2(.067,.18)+swell.b*.02).rg-.5;
  vec2 broad=texture2D(ripples,turn*(vLake.xz+wind*1.9)*.008).rg-.5;
  // Break up the wind rows with long patches of smoother water.
  float chop=.86+.28*sin(dot(vLake.xz,vec2(.62,.17))+swell.b*1.6+waterTime*.25);
  vec2 slope=.047*swell.xy+.086*fine*chop+.03*broad;
  normal=normalize(mat3(viewMatrix)*vec3(slope.x,1.,slope.y));
`;
const lakeReflection = `
  vec3 viewDir=normalize(vViewPosition);
  vec3 reflectedRay=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
  float facing=clamp(dot(normal,viewDir),0.,1.);
  // Schlick approximation for air to water (n = 1.333).
  float fresnel=.0204+.9796*pow(1.-facing,5.);
  float skyU=abs(atan(reflectedRay.z,reflectedRay.x)/3.14159265);
  float skyV=clamp(asin(clamp(reflectedRay.y,-1.,1.))*1.03+.038,0.,1.);
  vec3 sky=waterSkyReady?texture2D(waterSky,vec2(skyU,skyV)).rgb:vec3(.26,.49,.58);
  vec3 image=sunset(reflectedRay,sky);
  if(abs(vLake.y-reflectionHeight)<.15){
    vec4 projected=reflectionMatrix*vec4(vLake,1.);
    vec2 disturb=slope*vec2(.18,.39)*mix(.55,1.,smoothstep(.035,.29,facing));
    vec2 st=.5+.5*projected.xy/max(.0001,projected.w)+disturb;
    float edge=max(abs(st.x-.5),abs(st.y-.5));
    vec3 bank=texture2D(reflectionMap,clamp(st,.003,.997)).rgb;
    image=mix(image,bank,(1.-smoothstep(.429,.50,edge))*step(.01,projected.w));
  }
  float glint=max(dot(reflectedRay,courseSun),0.);
  float glimmer=pow(glint,2600.)*3.5+pow(glint,155.)*.19;
  vec3 depths=totalDiffuse*.42+vec3(.011,.029,.023)*(1.+swell.b*.19);
  outgoingLight=mix(depths,image*vec3(.87,.955,.98),fresnel)+glimmer*vec3(1.,.84,.63);
  #include <opaque_fragment>
`;
/** Keep the splash on the water plane, even on courses with a sloped lake bed. */
function WaterImpact({
  x,
  z,
  height,
  playback,
}: {
  x: number;
  z: number;
  height: number;
  playback: RefObject<number>;
}) {
  const group = useRef<THREE.Group>(null);
  const spray = useRef<THREE.InstancedMesh>(null);
  const ripple = useRef<THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>>(null);
  const age = useRef(0);
  const { matrix, drops } = useMemo(() => {
    const random = seededRandom(719);
    const drops = Array.from({ length: 56 }, () => {
      const a = random() * Math.PI * 2;
      const spread = 0.3 + random() * 1.5;
      return {
        dx: Math.cos(a) * spread,
        dz: Math.sin(a) * spread,
        dy: 1 + (2.1 - spread) * random() * 1.6,
        size: 0.008 + random() * 0.014,
      };
    });
    return { matrix: new THREE.Matrix4(), drops };
  }, []);
  useFrame((_, dt) => {
    const plume = spray.current,
      wave = ripple.current;
    if (!group.current || !plume || !wave) return;
    if (playback.current < 1) age.current = 0;
    const t = age.current;
    group.current.visible = playback.current >= 1 && t < 1.6;
    if (!group.current.visible) return;
    age.current += Math.min(dt, 0.06);
    const radius = 0.06 + Math.sqrt(t) * 0.9;
    wave.scale.setScalar(radius);
    wave.material.opacity = 0.86 * (1 - t / 1.6) ** 2;
    plume.visible = t < 0.8;
    if (!plume.visible) return;
    let count = 0;
    for (const { dx, dy, dz, size } of drops) {
      const y = (dy - 0.5 * GRAVITY * t) * t;
      if (y < 0) continue;
      matrix.makeScale(size, size * 1.6, size).setPosition(dx * t, y, dz * t);
      plume.setMatrixAt(count++, matrix);
    }
    plume.count = count;
    plume.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={group} position={[x, height + 0.012, z]} visible={false}>
      <instancedMesh ref={spray} args={[undefined, undefined, drops.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 5, 4]} />
        <meshBasicMaterial color="#eefaff" transparent opacity={0.88} depthWrite={false} />
      </instancedMesh>
      <mesh ref={ripple} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.966, 1, 48]} />
        <meshBasicMaterial color="#efffff" transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

export function CourseTwinWater({
  impact,
  playback,
  features,
  ground,
  panorama,
  evening,
  high,
  foreground,
}: {
  impact: { x: number; z: number } | null;
  playback: RefObject<number>;
  features: CourseTwinFeature[];
  ground: CourseTwinTerrainSampler;
  panorama: THREE.Texture | null;
  evening: THREE.Texture | null;
  high: boolean;
  foreground: RefObject<THREE.Group | null>;
}) {
  const sun = useCourseSun();
  const mesh = useRef<THREE.Mesh>(null);
  const { water, banks, pools } = useMemo(() => lakeGeometry(features, ground), [features, ground]);
  const ripples = useMemo(() => (water ? rippleTexture() : null), [water]);
  const hdr = useThree(({ gl }) => high && gl.extensions.has("EXT_color_buffer_float"));
  const reflection = useMemo(() => createReflection(high, hdr), [high, hdr]);
  useEffect(
    () => () => {
      water?.dispose();
      banks.forEach((shore) => shore.dispose());
      ripples?.dispose();
    },
    [water, banks, ripples],
  );
  useEffect(() => () => reflection.target.dispose(), [reflection]);
  useFrame(({ camera, gl, scene, clock }) => {
    if (mesh.current && foreground.current)
      reflection.update(
        camera,
        gl,
        scene,
        mesh.current,
        foreground.current,
        pools,
        scene.userData.courseTimeS ?? clock.elapsedTime,
      );
  });
  if (!water || !ripples) return null;
  const lake =
    impact && pools.find(({ feature }) => courseTwinFeatureContains(feature, impact.x, impact.z));
  return (
    <group name="Lakes and banks">
      {lake && impact ? (
        <WaterImpact x={impact.x} z={impact.z} height={lake.height} playback={playback} />
      ) : null}
      {banks.map((shore) => (
        <mesh key={shore.uuid} geometry={shore} castShadow={high} receiveShadow>
          <meshStandardMaterial
            vertexColors
            roughness={0.89}
            side={THREE.DoubleSide}
            onBeforeCompile={(shader) => {
              coursePerspective(shader);
              // Cool, diffuse light from the water reaches even the shaded
              // side of the timber. Shadow and waterline shading are retained.
              // Sample the seamless wave height field in fixed world space
              // for soil and weathered wood. No additional image is needed.
              shader.uniforms.bankNoise = { value: ripples };
              shader.fragmentShader =
                "uniform sampler2D bankNoise;\n" +
                shader.fragmentShader
                  .replace(
                    "#include <roughnessmap_fragment>",
                    `#include <roughnessmap_fragment>
              vec3 bankPosition = vCourseLook + cameraPosition;
              vec2 grainUv = bankPosition.xz + bankPosition.y*vec2(.57,.81);
              float fleck = texture2D(bankNoise,grainUv*.17).b-.5;
              float patches = texture2D(bankNoise,grainUv*.039).b-.5;
              diffuseColor.rgb *= 1.+.61*fleck+.42*patches;
              roughnessFactor = clamp(roughnessFactor+.18*fleck,.7,1.);`,
                  )
                  .replace(
                    "#include <opaque_fragment>",
                    `float wall = 1.-abs(inverseTransformDirection(normal,viewMatrix).y);
              outgoingLight += diffuseColor.rgb*vec3(.42,.54,.61)*(.4+.6*wall);
              #include <opaque_fragment>`,
                  );
            }}
          />
        </mesh>
      ))}
      <mesh ref={mesh} geometry={water} receiveShadow>
        <meshStandardMaterial
          key={[panorama?.uuid, evening?.uuid, ripples.uuid, high].join("-")}
          color="#30594a"
          roughness={0.21}
          polygonOffset
          polygonOffsetFactor={-2}
          onBeforeCompile={(shader) => {
            Object.assign(shader.uniforms, {
              courseSun: { value: sun },
              ripples: { value: ripples },
              waterSky: { value: panorama },
              waterSkyReady: { value: Boolean(panorama) },
              evening: { value: evening },
              eveningReady: { value: Boolean(evening) },
              waterTime: windTime,
              reflectionMap: { value: reflection.target.texture },
              reflectionMatrix: { value: reflection.projection },
              reflectionHeight: reflection.level,
            });
            shader.vertexShader =
              "varying vec3 vLake;\n" +
              shader.vertexShader.replace(
                "#include <begin_vertex>",
                "#include <begin_vertex>\nvLake=position;",
              );
            shader.fragmentShader =
              courseSkySample +
              `
            varying vec3 vLake;
            uniform sampler2D ripples,waterSky,reflectionMap;
            uniform bool waterSkyReady;
            uniform float waterTime,reflectionHeight;
            uniform mat4 reflectionMatrix;
          ` +
              shader.fragmentShader
                .replace("#include <normal_fragment_maps>", lakeNormals)
                .replace("#include <opaque_fragment>", lakeReflection);
          }}
        />
      </mesh>
    </group>
  );
}
