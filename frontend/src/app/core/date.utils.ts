/**
 * Date helpers shared by every component that deals with `yyyy-MM-dd` values.
 *
 * They deliberately avoid `Date.toISOString()`: that converts to UTC, so a Date built
 * at local midnight is rendered as the previous day in any timezone east of Greenwich,
 * and `new Date('2026-05-04')` is parsed as UTC midnight but read back with local
 * getters. Both bugs shift dates by a whole day.
 */

/** Formats a Date as `yyyy-MM-dd` using the local calendar day. */
export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parses a `yyyy-MM-dd` input value into a Date at local midnight. */
export function parseDateInput(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

/** Today's date as `yyyy-MM-dd`, in the user's timezone. */
export function todayKey(): string {
  return toDateKey(new Date());
}

export function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

/** Number of Mon–Fri days between two `yyyy-MM-dd` values, inclusive. */
export function countWorkingDays(startDate: string, endDate: string): number {
  const start = parseDateInput(startDate);
  const end = parseDateInput(endDate);
  if (end < start) {
    return 0;
  }
  let days = 0;
  const cursor = new Date(start);
  while (cursor <= end) {
    if (!isWeekend(cursor)) {
      days++;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}
