// Imports, club filters and carry ladders must interpret the same display names.
// Keep this helper independent of the file parser so phone views can share it.
export function slugPart(value: string | null | undefined) {
  return (
    value
      ?.toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "")
      .trim() ?? ""
  );
}

export function normalizeClubType(value: string | null | undefined) {
  const compact = slugPart(value);

  if (!compact) {
    return "unknown";
  }

  if (compact === "ot" || compact === "other" || compact === "otherclub") {
    return "other";
  }

  if (compact === "d" || compact === "drv" || compact === "driver") {
    return "driver";
  }

  const fairwayMatch = compact.match(/^([1-9])(?:wood|w|fairwaywood|fairway)$/);
  if (fairwayMatch) {
    return `${fairwayMatch[1]}w`;
  }

  const hybridMatch = compact.match(/^([1-9])(?:hybrid|h|rescue)$/);
  if (hybridMatch) {
    return `${hybridMatch[1]}h`;
  }

  if (compact === "hybrid" || compact === "rescue") {
    return "hybrid";
  }

  const ironMatch = compact.match(/^([1-9])(?:iron|i)?$/);
  if (ironMatch) {
    return `${ironMatch[1]}i`;
  }

  if (compact === "pw" || compact === "pitchingwedge") {
    return "pw";
  }

  if (compact === "gw" || compact === "gapwedge") {
    return "gw";
  }

  if (compact === "aw" || compact === "approachwedge") {
    return "aw";
  }

  if (compact === "sw" || compact === "sandwedge") {
    return "sw";
  }

  if (compact === "lw" || compact === "lobwedge") {
    return "lw";
  }

  if (compact.includes("wedge")) {
    return "wedge";
  }

  if (compact === "putter" || compact === "pt") {
    return "putter";
  }

  return compact;
}
