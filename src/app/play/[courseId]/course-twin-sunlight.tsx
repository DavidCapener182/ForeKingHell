"use client";
import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CameraHelper, DirectionalLight, Object3D, Vector3 } from "three";
import type { OrbitControls } from "three-stdlib";
import {
  fitCourseShadow,
  COURSE_SUN_DIRECTION,
  LATE_SUN_DIRECTION,
} from "@/lib/course-twin-shadow-fit";

// A separate value for each canvas. Never change a module-scope light while a second view renders.
export const CourseLight = createContext(true);
export function useCourseSun() {
  return useContext(CourseLight) ? LATE_SUN_DIRECTION : COURSE_SUN_DIRECTION;
}

export function CourseTwinSunlight({ high, golden }: { high: boolean; golden: boolean }) {
  const light = useRef<DirectionalLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const extent = useRef(160);
  const { scene } = useThree();
  const helper = useRef<CameraHelper | null>(null);
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "development" ||
      !light.current ||
      new URLSearchParams(location.search).get("shadowDebug") !== "1"
    )
      return;
    const cameraHelper = new CameraHelper(light.current.shadow.camera);
    helper.current = cameraHelper;
    scene.add(cameraHelper);
    return () => {
      scene.remove(cameraHelper);
      cameraHelper.dispose();
      helper.current = null;
    };
  }, [scene]);
  useFrame(({ camera, controls }) => {
    const sun = light.current;
    if (!sun) return;
    // During a shot the tracking camera takes over from OrbitControls.
    const focus =
      (controls as OrbitControls | null)?.target ??
      camera.getWorldDirection(new Vector3()).multiplyScalar(10).add(camera.position);
    const distance = camera.position.distanceTo(focus);
    const wanted = Math.min(240, Math.max(80, Math.ceil((distance * 0.7) / 40) * 40));
    // Nested fixed sizes and a generous exit band avoid zoom-boundary oscillation.
    if (wanted > extent.current || wanted < extent.current - 40) extent.current = wanted;
    const half = extent.current;
    const fit = fitCourseShadow(focus, half, high ? 2048 : 1024, golden);
    sun.position.copy(fit.position);
    target.position.copy(fit.centre);
    target.updateMatrixWorld();
    sun.updateMatrixWorld();
    const shadow = sun.shadow.camera;
    if (shadow.right !== half) {
      shadow.left = shadow.bottom = -half;
      shadow.right = shadow.top = half;
      shadow.near = 1;
      shadow.far = 1100;
      shadow.updateProjectionMatrix();
    }
    sun.shadow.updateMatrices(sun);
    helper.current?.update();
  });
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={light}
        name="Course daylight sun"
        target={target}
        castShadow
        color={golden ? "#ffe1b0" : "#fff7e9"}
        intensity={golden ? 5.55 : 2.36}
        shadow-mapSize-width={high ? 2048 : 1024}
        shadow-mapSize-height={high ? 2048 : 1024}
        shadow-bias={-0.00008}
        shadow-normalBias={0.054}
        shadow-radius={2}
      />
    </>
  );
}
