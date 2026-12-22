import previewIndex from "./scene-previews.json";

type Preview = { file: string; hole: number };
const previews: Record<string, Preview> = previewIndex;

/** An illustration of a specific mapped hole. Unknown courses never use a stock golf hole. */
export function courseScenePreview(courseId: string | null | undefined, activeHole?: number) {
  if (!courseId || !Object.hasOwn(previews, courseId)) return null;
  const scene = previews[courseId];
  if (activeHole !== undefined && scene.hole !== activeHole) return null;
  return { hole: scene.hole, src: `/course-twins/common/previews/${scene.file}.webp` };
}
