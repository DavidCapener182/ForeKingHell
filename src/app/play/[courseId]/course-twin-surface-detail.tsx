"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import { NoColorSpace, RepeatWrapping, type Texture } from "three";
import { useProgressiveCourseImagery } from "./course-twin-progressive-texture";

type Relief = { normalMap: Texture; roughnessMap: Texture };
const Surfaces = createContext<{ turf: Relief | null; sand: Relief | null }>({
  turf: null,
  sand: null,
});

export function useSurfaceRelief(sand = false) {
  const { turf, sand: bunker } = useContext(Surfaces);
  return sand ? bunker : turf;
}

/** Each pair is shared by the whole course. Commit both maps together so a
 * late download doesn't trigger two shader recompiles per material. */
function useRelief(asset: string | null) {
  const gl = useThree((state) => state.gl);
  const normal = useProgressiveCourseImagery(asset && `${asset}-NormalGL.jpg`, gl);
  const rough = useProgressiveCourseImagery(asset && `${asset}-Roughness.jpg`, gl);
  const maps = useMemo(() => {
    if (!normal || !rough) return null;
    const relief = { normalMap: normal.clone(), roughnessMap: rough.clone() };
    for (const map of Object.values(relief)) {
      map.colorSpace = NoColorSpace;
      map.wrapS = map.wrapT = RepeatWrapping;
      map.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
      map.needsUpdate = true;
    }
    return relief;
  }, [gl, normal, rough]);
  useEffect(
    () => () => {
      maps?.normalMap.dispose();
      maps?.roughnessMap.dispose();
    },
    [maps],
  );
  return maps;
}

export function CourseSurfaceDetail({
  children,
  bunkers,
}: {
  children: ReactNode;
  bunkers: boolean;
}) {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    ?.saveData;
  const turf = useRelief(saveData ? null : "/course-twins/common/materials/Grass005");
  const sand = useRelief(saveData || !bunkers ? null : "/course-twins/common/materials/Ground080");
  const maps = useMemo(() => ({ turf, sand }), [turf, sand]);
  return <Surfaces.Provider value={maps}>{children}</Surfaces.Provider>;
}
