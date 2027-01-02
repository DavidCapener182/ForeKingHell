import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { localCourseTwinMetadataByCourseId } from "@/generated/course-twins/local-catalogue";
import previews from "./scene-previews.json";

const source = readFileSync(join(process.cwd(), "src/app/(app)/course-twins/page.tsx"), "utf8");
const catalogueSource = readFileSync(
  join(process.cwd(), "src/app/course-twins/course-twin-catalogue.tsx"),
  "utf8",
);

describe("Course Twin catalogue page", () => {
  it("pairs each bundled 3D preview with its own course and an available hole", async () => {
    const entries = Object.entries(previews);
    expect(entries.length).toBeGreaterThan(0);
    for (const [id, preview] of entries) {
      const course = localCourseTwinMetadataByCourseId[id];
      expect(course?.previewImageUrl).toBe(`/course-twins/${preview.file}-v1/imagery.jpg`);
      expect(preview.hole).toBeGreaterThan(0);
      expect(preview.hole).toBeLessThanOrEqual(course.mappedHoles);
      const asset = join(
        process.cwd(),
        "public/course-twins/common/previews",
        preview.file + ".webp",
      );
      expect(statSync(asset).size).toBeLessThan(100 * 1024);
      expect(await sharp(asset).metadata()).toMatchObject({
        format: "webp",
        width: 896,
        height: 420,
      });
    }
  });
  it("gives generated courses a first-class golfer-facing destination", () => {
    expect(source).toContain("listAvailableCourseTwins(userId)");
    expect(source).toContain('title="Course Twin"');
    expect(source).toContain("Grade B uses real terrain with approximate putting contours.");
    expect(source).toContain("<CourseTwinCatalogue twins={twins} />");
    expect(catalogueSource).toContain("data-course-twin={twin.courseId}");
    expect(catalogueSource).toContain("`/play/${twin.courseId}?hole=${hole}`");
    expect(catalogueSource).toContain("Open Course Twin");
    expect(catalogueSource).toContain("Grade {twin.grade}");
    expect(catalogueSource).toContain("DataToolbar");
    expect(catalogueSource).toContain("EntityCombobox");
    expect(catalogueSource).toContain("ToggleGroup");
  });

  it("shares a responsive catalogue with accuracy warnings and a disclosed 2D fallback", () => {
    const styles = readFileSync(
      join(process.cwd(), "src/app/course-twins/course-twin-catalogue.module.css"),
      "utf8",
    );
    expect(catalogueSource).toContain("styles.courses");
    expect(styles).toMatch(/repeat\(auto-(?:fit|fill), minmax\(min\(100%, 20rem\), 1fr\)\)/);
    expect(catalogueSource).toContain("`/play/${twin.courseId}?quality=2d`");
    expect(catalogueSource).toContain("CourseRoutingMap");
    expect(catalogueSource).toContain("object-contain");
    expect(catalogueSource).toContain("{twin.warning}");
    expect(catalogueSource).toContain("Course details and 2D fallback");
    expect(catalogueSource).toContain("<details");
    expect(catalogueSource).toContain("<summary");
    expect(catalogueSource).toContain("href={`/courses/${twin.courseId}/holes`}");
    expect(catalogueSource.match(/`\/play\/\$\{twin\.courseId\}`/g)).toHaveLength(1);
    expect(catalogueSource).toContain("prefetch={false}");
    expect(catalogueSource).not.toContain("@react-three");
    expect(catalogueSource).not.toContain("<Canvas");
    expect(source).not.toContain('className="hidden lg:contents"');
  });
});
