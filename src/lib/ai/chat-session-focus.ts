import { formatCompanionClubType } from "@/lib/club-format";
import { normalizeClubType } from "@/lib/club-type";

export type ChatSession = {
  id: string;
  date: Date;
  fileName: string | null;
  type: string;
  clubId: string;
  clubType: string;
  count: number;
  median: number;
  low: number;
  high: number;
};
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const numberFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

function clubName(row: ChatSession) {
  const key = normalizeClubType(row.clubType);
  if (!/^(?:[1-9][iwh]|driver|hybrid|[pagsl]w|wedge)$/.test(key)) return null;
  return formatCompanionClubType(key)
    .toLowerCase()
    .replace(/^(\d) /, "$1-");
}

// Rows are newest first. Compare one physical club in the same session mode.
export function chatSessionFocus(rows: ChatSession[]) {
  const series = new Map<string, ChatSession[]>();
  for (const row of rows) {
    if (!clubName(row) || !Number.isFinite(row.median) || row.count < 1) continue;
    const key = row.clubId + "-" + row.type;
    const group = series.get(key) ?? [];
    if (group.length < 2 && !group.some((item) => item.id === row.id)) group.push(row);
    series.set(key, group);
  }
  const groups = [...series.values()];
  const pair = groups
    .filter((group) => group.length === 2 && group.every((row) => row.count >= 3))
    .sort(
      (a, b) =>
        b[0].date.getTime() - a[0].date.getTime() ||
        Math.min(b[0].count, b[1].count) - Math.min(a[0].count, a[1].count) ||
        clubName(a[0])!.localeCompare(clubName(b[0])!),
    )[0];
  const latest = groups
    .map((g) => g[0])
    .sort(
      (a, b) =>
        b.date.getTime() - a.date.getTime() ||
        b.count - a.count ||
        clubName(a)!.localeCompare(clubName(b)!),
    )[0];
  if (!latest) return [];
  const first = pair
    ? { question: `What changed in my last two ${clubName(pair[0])} sessions?`, sessions: pair }
    : {
        question: `What was my median ${clubName(latest)} carry in my last session?`,
        sessions: [latest],
      };
  const other = groups
    .map((g) => g[0])
    .filter((row) => row.id === latest.id && clubName(row) !== clubName(first.sessions[0]))
    .sort((a, b) => b.count - a.count || clubName(a)!.localeCompare(clubName(b)!))[0];
  const target = other ?? latest;
  const second = {
    question:
      target.count >= 3
        ? `How consistent was my ${clubName(target)} carry in my last session?`
        : `How much ${clubName(target)} data is in my last session?`,
    sessions: [target],
  };
  return [first, second];
}

export function sessionLabel(row: Pick<ChatSession, "date" | "fileName" | "type">) {
  const date = dateFormat.format(row.date);
  const name = row.fileName
    ?.split(/[\\/]/)
    .pop()
    ?.trim()
    .replace(/\.csv$/i, "")
    .slice(0, 80);
  return (
    (name ||
      (row.type === "range"
        ? "Range practice"
        : row.type === "simulator"
          ? "Simulator"
          : "Session")) +
    " · " +
    date
  );
}

export function sessionEvidence(question: string, focus: ReturnType<typeof chatSessionFocus>) {
  const match = focus.find(
    (option) => option.question.toLowerCase() === question.trim().toLowerCase(),
  );
  const rows = match?.sessions ?? [];
  const citations = rows.map((row) => {
    return {
      id: `session-${row.id}-${row.clubId}`,
      label: sessionLabel(row),
      detail: `${formatCompanionClubType(normalizeClubType(row.clubType))} · ${row.count} ${row.count === 1 ? "shot" : "shots"} · ${numberFormat.format(row.median)} yd median carry`,
      href: `/sessions/${row.id}`,
    };
  });
  const lines = rows.map((row) =>
    JSON.stringify({
      date: dateFormat.format(row.date),
      sessionType: row.type,
      club: clubName(row),
      shots: row.count,
      medianCarryYd: row.median,
      minimumCarryYd: row.low,
      maximumCarryYd: row.high,
    }),
  );
  return { citations, lines };
}
