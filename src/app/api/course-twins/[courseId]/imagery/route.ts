import { getCurrentUser } from "@/lib/current-user";
import { getCourseTwinManifest } from "@/lib/course-twin-data";
import { courseTwinCanUseEsriDetail, courseTwinEsriImageryUrl } from "@/lib/course-twin-imagery";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Authentication required" }, { status: 401 });

  const { courseId } = await params;
  const manifest = await getCourseTwinManifest({ userId: user.id, courseId });
  const imagery = manifest?.terrain.imagery;
  if (!manifest || !imagery) {
    return Response.json({ error: "Course Twin imagery not found" }, { status: 404 });
  }
  if (!courseTwinCanUseEsriDetail(imagery)) {
    return Response.json({ error: "No compatible high-detail source" }, { status: 422 });
  }

  const imageryUrl = courseTwinEsriImageryUrl(
    imagery.geographicBounds,
    new URL(request.url).searchParams.get("quality") === "balanced" ? 3072 : 4096,
  );
  if (!imageryUrl) {
    return Response.json({ error: "Course Twin imagery bounds are invalid" }, { status: 422 });
  }

  // Detail is an optional refinement. The renderer already has the packaged
  // aerial. Release the upstream connection on navigation or a slow response
  // and never cache an unavailable layer in place of a complete image.
  const unavailable = () =>
    new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
  try {
    const response = await fetch(imageryUrl, {
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(8_000)]),
      headers: { "user-agent": "ForeKingHell Course Twin imagery/0.2" },
    });
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.startsWith("image/")) {
      await response.body?.cancel();
      return unavailable();
    }
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength === 0) return unavailable();
    return new Response(bytes, {
      headers: {
        "Cache-Control": "private, max-age=604800, stale-while-revalidate=2592000",
        "Content-Type": contentType,
      },
    });
  } catch (error) {
    if (
      error instanceof TypeError ||
      (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError"))
    )
      return unavailable();
    throw error;
  }
}
