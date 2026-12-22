import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "./route";

const mock = vi.hoisted(() => ({ user: vi.fn(), manifest: vi.fn(), upstream: vi.fn() }));
vi.mock("@/lib/current-user", () => ({ getCurrentUser: mock.user }));
vi.mock("@/lib/course-twin-data", () => ({ getCourseTwinManifest: mock.manifest }));

const detail = (controller = new AbortController()) =>
  GET(
    new Request("https://example.test/api/course-twins/course/imagery?quality=balanced", {
      signal: controller.signal,
    }),
    { params: Promise.resolve({ courseId: "course" }) },
  );
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", mock.upstream);
  mock.user.mockResolvedValue({ id: "golfer" });
  mock.manifest.mockResolvedValue({
    terrain: {
      imagery: {
        attribution: "Esri",
        url: "/course-twins/course/imagery.jpg",
        geographicBounds: {
          minLatitude: 30.18,
          maxLatitude: 30.2,
          minLongitude: -81.41,
          maxLongitude: -81.38,
        },
      },
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

it("obtains imagery only after checking access to the course", async () => {
  mock.user.mockResolvedValueOnce(null);
  expect((await detail()).status).toBe(401);
  expect(mock.manifest).not.toHaveBeenCalled();
  mock.manifest.mockResolvedValueOnce(null);
  expect((await detail()).status).toBe(404);
  expect(mock.manifest).toHaveBeenCalledWith({ userId: "golfer", courseId: "course" });
  expect(mock.upstream).not.toHaveBeenCalled();
});

it("keeps the packaged aerial when optional detail is offline, empty or invalid", async () => {
  mock.upstream
    .mockRejectedValueOnce(new TypeError("fetch failed"))
    .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
    .mockResolvedValueOnce(new Response("offline", { status: 503 }))
    .mockResolvedValueOnce(new Response("not an image"))
    .mockResolvedValueOnce(new Response(null, { headers: { "content-type": "image/jpeg" } }));
  for (let i = 0; i < 5; i++) {
    const result = await detail();
    expect(result.status).toBe(204);
    expect(result.headers.get("cache-control")).toContain("no-store");
  }
});

it("passes cancellation along and caches a complete image privately", async () => {
  const controller = new AbortController();
  const bytes = Uint8Array.of(255, 216, 255, 217);
  mock.upstream.mockResolvedValueOnce(
    new Response(bytes, { headers: { "content-type": "image/jpeg" } }),
  );
  const result = await detail(controller);
  expect(result.status).toBe(200);
  expect(result.headers.get("cache-control")).toContain("private, max-age=604800");
  expect(new Uint8Array(await result.arrayBuffer())).toEqual(bytes);
  const [url, { signal }] = mock.upstream.mock.calls[0];
  expect(url.searchParams.get("size")).toMatch(/^3072,\d+$/);
  controller.abort();
  expect(signal.aborted).toBe(true);
});
