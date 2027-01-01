import { beforeEach, expect, it, vi } from "vitest";

const manifest = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/course-twin-data", () => ({ getCourseTwinManifest: manifest }));
import { getOptionalPlayManifest } from "./mobile-course-preview";

beforeEach(() => manifest.mockReset());

it("retains owner checks and keeps both map and imagery available to the Play server", async () => {
  const imagery = { url: "/course-aerial", attribution: "Course source" };
  manifest.mockResolvedValue({ terrain: { imagery }, holes: [{ holeNumber: 1 }] });
  expect(await getOptionalPlayManifest("owner", "course")).toEqual({
    terrain: { imagery },
    holes: [{ holeNumber: 1 }],
  });
  expect(manifest).toHaveBeenCalledWith({ userId: "owner", courseId: "course" });
});

it("omits the optional manifest when the signed-asset lookup fails", async () => {
  manifest.mockRejectedValue(new Error("Published asset could not be signed"));
  await expect(getOptionalPlayManifest("owner", "course")).resolves.toBeNull();
  manifest.mockResolvedValue(null);
  await expect(getOptionalPlayManifest("owner", "course")).resolves.toBeNull();
  manifest.mockResolvedValue(null);
  await expect(getOptionalPlayManifest("owner", "course")).resolves.toBeNull();
});
