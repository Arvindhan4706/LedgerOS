/**
 * Timezone-safe date helpers.
 *
 * NEVER use `date.toISOString().slice(0, 10)` to get "today" or to display a
 * date — toISOString() converts to UTC, which shifts the calendar day for any
 * timezone that isn't UTC (e.g. IST evenings show the previous day).
 */

/** Format a Date as a local YYYY-MM-DD key. */
export function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Parse a YYYY-MM-DD string as a *local* date (no UTC shift). */
export function parseLocalDate(key: string): Date {
  const [y = 2000, m = 1, d = 1] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Convert any date-ish value (Date, ISO string, date key) to a YYYY-MM-DD key
 * for display.
 *
 * Date-only fields (invoice issue/due dates, expense dates, ...) are stored as
 * UTC midnight, so their UTC calendar day is the intended date — keep it.
 * Real timestamps (payments, "now", ...) use the viewer's local calendar day.
 */
export function toDateKey(value: string | Date | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  if (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0
  ) {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  return localDateKey(d);
}

/** Today's local date as YYYY-MM-DD (for date input defaults). */
export function todayKey(): string {
  return localDateKey(new Date());
}

/** Today + N days as a local YYYY-MM-DD key (for due-date defaults). */
export function dateKeyAfter(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localDateKey(d);
}
