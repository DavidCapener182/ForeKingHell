import * as T from "three";
import type { BagClub } from "./bag-clubs";
import { createBagModel } from "./bag-model";

export function mountBag(
  canvas: HTMLCanvasElement,
  marker: HTMLElement,
  clubs: BagClub[],
  initial: number,
  select: (index: number) => void,
  onLost: () => void,
) {
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new T.Scene();
  const { body, rack, materials } = createBagModel(clubs);
  const camera = new T.OrthographicCamera(-3, 3, 3, -3, 0.01, 60);
  const light = new T.DirectionalLight(0xfff2d4, 2.45);
  light.position.set(-4, 8, 5);
  const rim = new T.DirectionalLight(0xcefbef, 2.8);
  rim.position.set(4, 4, -3);
  scene.add(body, light, rim, new T.HemisphereLight(0xf0fffa, 0xb3c0c3, 1.68));
  camera.position.set(0, 9.4, 16);
  camera.lookAt(0, 3.25, 0);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let active = initial,
    target = -rack[initial].angle - 0.47,
    frame = 0,
    last = 0;
  let drag: { id: number; x: number; y: number; start: number; moved: boolean } | null = null;
  body.rotation.y = target;
  const lift = 0.64;
  rack[initial].group.position.y += lift;
  const pos = new T.Vector3();
  function draw() {
    renderer.render(scene, camera);
    rack[active].tip.getWorldPosition(pos).project(camera);
    marker.style.left = 50 + pos.x * 50 + "%";
    marker.style.top = ((1 - pos.y) * canvas.clientHeight) / 2 + "px";
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w < 1 || h < 1) return;
    const half = Math.max(3.78, (2.12 * h) / w);
    camera.top = half;
    camera.bottom = -half;
    camera.left = (-half * w) / h;
    camera.right = -camera.left;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    draw();
  }
  function paint(now: number) {
    frame = 0;
    const ease = reduced.matches ? 1 : 1 - Math.exp(-Math.min(50, now - last) / 62);
    last = now;
    let moving = false;
    function tween(value: number, end: number) {
      if (Math.abs(value - end) < 0.002 || ease === 1) return end;
      moving = true;
      return value + (end - value) * ease;
    }
    body.rotation.y = drag ? target : tween(body.rotation.y, target);
    rack.forEach(({ group, band }, i) => {
      group.position.y = tween(group.position.y, 3.93 + (i === active ? lift : 0));
      band.material = i === active ? materials.selected : materials.gold;
    });
    draw();
    if (moving) frame = requestAnimationFrame(paint);
  }
  function queue() {
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(paint);
    }
  }
  function focus(index: number) {
    const diff = -rack[index].angle - 0.47 - body.rotation.y;
    target = body.rotation.y + Math.atan2(Math.sin(diff), Math.cos(diff));
    active = index;
    queue();
  }
  function start(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    target = body.rotation.y;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: target, moved: false };
  }
  function move(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) < 5 && !drag.moved) return;
    drag.moved = true;
    target = drag.start + (dx * 2 * Math.PI) / canvas.clientWidth;
    queue();
  }
  function cancel() {
    drag = null;
  }
  function end(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return;
    const tap = !drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6;
    drag = null;
    if (!tap) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((2 * x) / rect.width - 1, 1 - (2 * y) / rect.height), camera);
    const hit = ray.intersectObject(body, true)[0];
    let idx = hit ? rack.findIndex(({ group }) => group.getObjectById(hit.object.id)) : -1;
    // A small miss on a touch screen can still select the nearest head.
    if (!hit) {
      let best = 22;
      rack.forEach(({ tip }, i) => {
        tip.getWorldPosition(pos).project(camera);
        const gap = Math.hypot(
          x - ((pos.x + 1) * rect.width) / 2,
          y - ((1 - pos.y) * rect.height) / 2,
        );
        if (gap < best) {
          best = gap;
          idx = i;
        }
      });
    }
    if (idx >= 0) {
      focus(idx);
      select(idx);
    }
  }
  const events = new AbortController();
  const opts = { signal: events.signal };
  canvas.addEventListener("pointerdown", start, opts);
  canvas.addEventListener("pointermove", move, opts);
  canvas.addEventListener("pointerup", end, opts);
  canvas.addEventListener("pointercancel", cancel, opts);
  canvas.addEventListener("lostpointercapture", cancel, opts);
  canvas.addEventListener("webglcontextlost", onLost, opts);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    focus,
    turn(direction: number) {
      target += (direction * Math.PI) / 4;
      queue();
    },
    dispose() {
      events.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      const used = new Set<T.Material>(Object.values(materials));
      body.traverse((part) => {
        if (part instanceof T.Mesh) {
          part.geometry.dispose();
          used.add(part.material);
        }
      });
      for (const mat of used) {
        if (mat instanceof T.MeshMatcapMaterial) mat.matcap?.dispose();
        if (mat instanceof T.MeshBasicMaterial) mat.map?.dispose();
        mat.dispose();
      }
      renderer.dispose();
    },
  };
}
