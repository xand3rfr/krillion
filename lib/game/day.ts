// Dives roll over at midnight New York time. Dive #1 was this date.
export const TIME_ZONE = "America/New_York";
export const EPOCH_DATE = "2026-07-16";

const ymd = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const hour = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  hourCycle: "h23",
});

export function etDateString(now = new Date()): string {
  return ymd.format(now);
}

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split("-").map(Number);
  return [y, m, d];
}

export function isValidDateString(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = parts(v);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function dayNumberFor(date: string): number {
  const [ey, em, ed] = parts(EPOCH_DATE);
  const [y, m, d] = parts(date);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ey, em - 1, ed)) / 86_400_000) + 1;
}

export function dateForDayNumber(n: number): string {
  return addDays(EPOCH_DATE, n - 1);
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = parts(date);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** ISO instant of the next midnight in New York. */
export function nextResetISO(now = new Date()): string {
  const tomorrow = addDays(etDateString(now), 1);
  for (const off of ["-04:00", "-05:00"]) {
    const t = new Date(`${tomorrow}T00:00:00${off}`);
    if (ymd.format(t) === tomorrow && hour.format(t) === "00") return t.toISOString();
  }
  return new Date(`${tomorrow}T00:00:00-05:00`).toISOString();
}
