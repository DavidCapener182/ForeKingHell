import { expect, it } from "vitest";
import { courseBuildingBlocks, type CourseContext } from "./course-twin-buildings";

function house(x: number): CourseContext["buildings"][number] {
  return {
    id: "house-" + x,
    height: 6,
    base: 3,
    ring: [
      [x, 0],
      [x, 10],
      [x + 9, 10],
      [x + 9, 0],
    ],
  };
}

it("keeps nearby buildings together and culls distant facades without dropping roofs", () => {
  const blocks = courseBuildingBlocks([house(1), house(28), house(-540)]);
  expect(blocks).toHaveLength(2);
  const forward = blocks.find((b) => b.geometry.boundingBox!.min.x > 0)!;
  expect(forward.geometry.boundingBox!.max.x).toBeGreaterThanOrEqual(37);
  for (const { shellCount, geometry } of blocks) {
    const { position, uv, color, normal } = geometry.attributes;
    expect(geometry.index).toBeNull();
    expect(shellCount % 3).toBe(0);
    expect(position.count).toBeGreaterThan(shellCount);
    expect([uv.count, color.count, normal.count]).toEqual([
      position.count,
      position.count,
      position.count,
    ]);
    const tags = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
    expect(tags.slice(0, shellCount)).toContain(2);
    expect(tags.slice(0, shellCount)).not.toContain(4);
    expect(tags.slice(shellCount)).toContain(4);
    geometry.dispose();
  }
  expect(courseBuildingBlocks([])).toEqual([]);
});
