"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  DepthTexture,
  HalfFloatType,
  Matrix4,
  NoBlending,
  PerspectiveCamera,
  ShaderMaterial,
  UnsignedIntType,
  Vector2,
  WebGLRenderTarget,
  type Scene,
  type WebGLRenderer,
} from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import {
  browserCourseTwinDeviceSignals,
  CourseTwinFrameBudget,
  courseTwinFilmPixelLimit,
} from "@/lib/course-twin-performance";
import {
  filmOutput,
  glowExtract,
  screenVertex,
  temporalResolve,
} from "./course-twin-finish-shaders";

type View = {
  high: boolean;
  golden: boolean;
  cut: string;
  allowBlur: boolean;
  reducedMotion: boolean;
};

// A centred eight-sample sequence. The camera's real projection is restored
// immediately after drawing, before UI picking or the next reflection pass.
const jitter = [
  [1, -3],
  [-1, 3],
  [5, 1],
  [-3, -5],
  [-5, 5],
  [-7, -1],
  [3, 7],
  [7, -7],
];

function pass(fragmentShader: string, uniforms: ShaderMaterial["uniforms"], toneMapped = false) {
  return new ShaderMaterial({
    uniforms,
    vertexShader: screenVertex,
    fragmentShader,
    blending: NoBlending,
    depthWrite: false,
    depthTest: false,
    toneMapped,
  });
}

function createFilm() {
  const colour = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    depthTexture: new DepthTexture(1, 1, UnsignedIntType),
  });
  const buffer = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  let last = buffer(),
    next = buffer();
  const glow = buffer();
  const targets = [colour, last, next, glow];
  const pixel = new Vector2(),
    blur = new Vector2(),
    clipPlanes = new Vector2();
  const toPrevious = new Matrix4(),
    previous = new Matrix4(),
    projection = new Matrix4();
  const offset = new Vector2(),
    oldOffset = new Vector2(),
    jitterDelta = new Vector2();
  const frame = { value: next.texture };
  const resolve = pass(temporalResolve, {
    currentFrame: { value: colour.texture },
    depthMap: { value: colour.depthTexture },
    history: { value: last.texture },
    toPrevious: { value: toPrevious },
    jitterDelta: { value: jitterDelta },
    clipPlanes: { value: clipPlanes },
    pixel: { value: pixel },
    historyWeight: { value: 0 },
    shutter: { value: 0 },
  });
  const extract = pass(glowExtract, { frame, pixel: { value: pixel } });
  const output = pass(
    filmOutput,
    { frame, bloom: { value: glow.texture }, blur: { value: blur }, golden: { value: 1 } },
    true,
  );
  const screen = new FullScreenQuad(resolve);
  let sample = 0,
    priorCut = "",
    previousSun = true;
  let ready = false;
  function resize(gl: WebGLRenderer, width: number, height: number) {
    pixel.set(1 / width, 1 / height);
    glow.setSize(Math.max(1, Math.ceil(width / 4)), Math.max(1, Math.ceil(height / 4)));
    blur.set(0.82 / glow.width, 0.82 / glow.height);
    for (const target of [colour, last, next]) target.setSize(width, height);
    const context = gl.getContext();
    const original = gl.getRenderTarget();
    try {
      for (const target of targets) {
        gl.setRenderTarget(target);
        if (context.checkFramebufferStatus(context.FRAMEBUFFER) !== context.FRAMEBUFFER_COMPLETE)
          return false;
        gl.clear();
      }
    } finally {
      gl.setRenderTarget(original);
    }
    sample = 0;
    return true;
  }
  function draw(
    gl: WebGLRenderer,
    scene: Scene,
    camera: PerspectiveCamera,
    width: number,
    height: number,
    dt: number,
    view: View,
  ) {
    if (!ready || colour.width !== width || colour.height !== height) {
      ready = resize(gl, width, height);
      if (!ready) return false;
    }
    if (dt > 0.12 || view.cut !== priorCut || view.golden !== previousSun) sample = 0;
    priorCut = view.cut;
    previousSun = view.golden;
    const [x, y] = jitter[sample % jitter.length];
    offset.set((x * pixel.x) / 16, (y * pixel.y) / 16);
    jitterDelta.subVectors(offset, oldOffset);
    oldOffset.copy(offset);
    projection.copy(camera.projectionMatrix);
    const target = gl.getRenderTarget();
    const autoReset = gl.info.autoReset;
    gl.info.autoReset = false;
    gl.info.reset();
    try {
      camera.updateMatrixWorld();
      camera.projectionMatrix.elements[8] += 2 * offset.x;
      camera.projectionMatrix.elements[9] += 2 * offset.y;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      toPrevious
        .copy(previous)
        .multiply(camera.matrixWorld)
        .multiply(camera.projectionMatrixInverse);
      previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      gl.setRenderTarget(colour);
      gl.render(scene, camera);

      clipPlanes.set(camera.near, camera.far);
      resolve.uniforms.history.value = last.texture;
      resolve.uniforms.historyWeight.value =
        sample === 0 ? 0 : Math.min(0.84, sample / (sample + 1));
      resolve.uniforms.shutter.value = view.allowBlur && dt > 0 ? Math.min(0.28, 0.0035 / dt) : 0;
      screen.material = resolve;
      gl.setRenderTarget(next);
      screen.render(gl);

      frame.value = next.texture;
      screen.material = extract;
      gl.setRenderTarget(glow);
      screen.render(gl);

      output.uniforms.golden.value = Number(view.golden);
      screen.material = output;
      gl.setRenderTarget(target);
      screen.render(gl);
      const done = next;
      next = last;
      last = done;
      sample++;
      return true;
    } finally {
      gl.info.autoReset = autoReset;
      gl.setRenderTarget(target);
      camera.projectionMatrix.copy(projection);
      camera.projectionMatrixInverse.copy(projection).invert();
    }
  }
  return {
    draw,
    dispose() {
      for (const target of targets) target.dispose();
      resolve.dispose();
      extract.dispose();
      output.dispose();
      screen.dispose();
    },
  };
}

/** Take over only the final scene draw. The existing R3F clock, HUD,
 * simulations, camera control and optional water reflection stay independent. */
export function CourseTwinFinish(view: View) {
  const gl = useThree((s) => s.gl);
  const width = useThree((s) => s.size.width);
  const deviceLimit = useMemo(() => {
    if (
      view.reducedMotion ||
      !(
        gl.extensions.has("EXT_color_buffer_float") ||
        gl.extensions.has("EXT_color_buffer_half_float")
      )
    )
      return 0;
    const device = browserCourseTwinDeviceSignals();
    return courseTwinFilmPixelLimit(
      { ...device, viewportWidth: Math.min(width, device.viewportWidth) },
      view.high,
    );
  }, [gl, width, view.high, view.reducedMotion]);
  const dimensions = useMemo(() => new Vector2(), []);
  const budget = useRef<CourseTwinFrameBudget | null>(null);
  const film = useRef<ReturnType<typeof createFilm> | null>(null);
  useLayoutEffect(() => {
    const release = () => {
      film.current?.dispose();
      film.current = null;
      budget.current = null;
    };
    const lost = () => {
      release();
      // Keep the rest of this session on the lower-memory path after a GPU reset.
      budget.current = new CourseTwinFrameBudget();
      budget.current.exceeded = true;
    };
    gl.domElement.addEventListener("webglcontextlost", lost);
    return () => {
      gl.domElement.removeEventListener("webglcontextlost", lost);
      release();
    };
  }, [gl, view.high]);

  useFrame(({ camera, scene }, dt) => {
    gl.getDrawingBufferSize(dimensions);
    const { x: w, y: h } = dimensions;
    const measurements = (budget.current ??= new CourseTwinFrameBudget());
    if (film.current) measurements.sample(dt);
    const reason = !deviceLimit
      ? "device"
      : measurements.exceeded
        ? "budget"
        : w * h > deviceLimit || !w || !h
          ? "size"
          : gl.xr.isPresenting
            ? "xr"
            : null;
    if (!reason && camera instanceof PerspectiveCamera) {
      const active = (film.current ??= createFilm());
      if (active.draw(gl, scene, camera, w, h, dt, view)) {
        if (process.env.NODE_ENV === "development") scene.userData.finish = "temporal";
        return;
      }
      measurements.exceeded = true;
    }
    if (film.current) {
      film.current.dispose();
      film.current = null;
    }
    if (process.env.NODE_ENV === "development")
      scene.userData.finish =
        "direct-" + (reason ?? (camera instanceof PerspectiveCamera ? "framebuffer" : "camera"));
    gl.render(scene, camera);
  }, 1);
  return null;
}
