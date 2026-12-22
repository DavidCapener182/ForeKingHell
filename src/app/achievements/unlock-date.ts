// The calendar follows the same local day as Today. Join numeric parts
// explicitly because WebKit and Node use different date/time separators.
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export const shortMonthNames = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function parts(date: Date) {
  const { year, month, day, hour, minute } = Object.fromEntries(
    clock.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return { year, month, day, time: `${hour}:${minute}` };
}

export function unlockDayKey(date: Date) {
  const { year, month, day } = parts(date);
  return `${year}-${month}-${day}`;
}

export function formatUnlockDate(value: string | null, timeOnly = false) {
  if (!value) return "--";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "--";
  const { day, month, time } = parts(date);
  return timeOnly ? time : `${day} ${shortMonthNames[Number(month) - 1]}, ${time}`;
}
