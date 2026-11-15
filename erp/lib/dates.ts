// Business dates are calendar dates in Dubai (UTC+4, no daylight saving).
export const TZ = "Asia/Dubai";

/** Today's date in Dubai as YYYY-MM-DD. */
export function todayDubai(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function yearDubai(now = new Date()): number {
  return Number(todayDubai(now).slice(0, 4));
}

export function fmtDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d.length === 10 ? `${d}T00:00:00Z` : d) : d;
  return new Intl.DateTimeFormat("en-GB", { timeZone: typeof d === "string" && d.length === 10 ? "UTC" : TZ, day: "2-digit", month: "short", year: "numeric" }).format(date);
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** postgres.js returns `date` columns as Date at UTC midnight; normalise to YYYY-MM-DD. */
export function isoDate(d: string | Date | null | undefined): string | null {
  if (!d) return null;
  if (typeof d === "string") return d.slice(0, 10);
  return d.toISOString().slice(0, 10);
}
