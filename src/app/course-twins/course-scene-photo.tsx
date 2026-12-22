import Image from "next/image";
import type { ReactNode } from "react";
import { courseScenePreview } from "./scene-preview";
import styles from "./course-scene-photo.module.css";

export function CourseScenePhoto({
  courseId,
  children,
  activeHole,
}: {
  courseId: string | null | undefined;
  activeHole?: number;
  children: ReactNode;
}) {
  const scene = courseScenePreview(courseId, activeHole);
  if (!scene) return <>{children}</>;
  return (
    <div className={styles.scene} data-course-photo>
      <Image
        src={scene.src}
        unoptimized
        width={896}
        height={420}
        sizes="(max-width: 880px) 100vw, 896px"
        alt=""
        className={styles.photo}
      />
      <div className={styles.credit}>
        <span>Course Twin · Hole {scene.hole}</span>
        <span>© OpenStreetMap contributors</span>
      </div>
      <div className={styles.caption}>{children}</div>
    </div>
  );
}
