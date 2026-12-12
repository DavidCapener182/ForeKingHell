import type {
  CourseTwinGeographicBounds,
  CourseTwinImageryAsset,
} from "@/lib/course-twin-contract";

const HIGH_DETAIL_MAXIMUM_DIMENSION = 4096;

export function courseTwinHighDetailImageSize(
  bounds: CourseTwinGeographicBounds,
  dimension: 3072 | 4096 = HIGH_DETAIL_MAXIMUM_DIMENSION,
) {
  const longitudeSpan = bounds.maxLongitude - bounds.minLongitude;
  const latitudeSpan = bounds.maxLatitude - bounds.minLatitude;
  if (
    !Number.isFinite(longitudeSpan) ||
    !Number.isFinite(latitudeSpan) ||
    longitudeSpan <= 0 ||
    latitudeSpan <= 0 ||
    longitudeSpan > 0.25 ||
    latitudeSpan > 0.25
  ) {
    return null;
  }

  const aspectRatio = longitudeSpan / latitudeSpan;
  return aspectRatio >= 1
    ? {
        width: dimension,
        height: Math.max(1, Math.round(dimension / aspectRatio)),
      }
    : {
        width: Math.max(1, Math.round(dimension * aspectRatio)),
        height: dimension,
      };
}

export function courseTwinEsriImageryUrl(
  bounds: CourseTwinGeographicBounds,
  dimension: 3072 | 4096 = HIGH_DETAIL_MAXIMUM_DIMENSION,
) {
  const size = courseTwinHighDetailImageSize(bounds, dimension);
  if (!size) return null;

  const url = new URL(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export",
  );
  for (const [key, value] of Object.entries({
    bbox: `${bounds.minLongitude},${bounds.minLatitude},${bounds.maxLongitude},${bounds.maxLatitude}`,
    bboxSR: "4326",
    imageSR: "4326",
    size: `${size.width},${size.height}`,
    format: "jpg",
    transparent: "false",
    f: "image",
  })) {
    url.searchParams.set(key, value);
  }
  return url;
}

export function courseTwinHighDetailRuntimeUrl(courseId: string, imagery: CourseTwinImageryAsset) {
  const alreadyHighDetail =
    (imagery.pixelWidth ?? 0) >= HIGH_DETAIL_MAXIMUM_DIMENSION ||
    (imagery.pixelHeight ?? 0) >= HIGH_DETAIL_MAXIMUM_DIMENSION;
  if (alreadyHighDetail || !courseTwinCanUseEsriDetail(imagery)) return null;
  return `/api/course-twins/${encodeURIComponent(courseId)}/imagery`;
}

export function courseTwinCanUseEsriDetail(imagery: CourseTwinImageryAsset) {
  const source = `${imagery.url} ${imagery.attribution}`.toLowerCase();
  return source.includes("esri") || source.includes("arcgis");
}

export function balancedImageryUrl(courseId: string, imagery: CourseTwinImageryAsset) {
  const url = courseTwinHighDetailRuntimeUrl(courseId, imagery);
  return url && Math.max(imagery.pixelWidth ?? 0, imagery.pixelHeight ?? 0) < 3072
    ? url + "?quality=balanced"
    : null;
}
