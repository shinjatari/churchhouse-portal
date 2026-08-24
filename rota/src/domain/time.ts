import type { DayCode } from './types.ts';

export const DAY_CODES: DayCode[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
export const DAY_LABELS: Record<DayCode, string> = {
  MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday',
  FRI: 'Friday', SAT: 'Saturday', SUN: 'Sunday',
};
export const WEEKEND: DayCode[] = ['SAT', 'SUN'];

/** Parses 'HH:MM' into minutes from midnight. '24:00' is 1440. */
export function toMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) throw new Error(`Invalid time: ${hhmm}`);
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours > 24 || mins > 59) throw new Error(`Invalid time: ${hhmm}`);
  return hours * 60 + mins;
}

/** Formats minutes from midnight back to 'HH:MM', wrapping past midnight. */
export function toHHMM(minutes: number): string {
  const wrapped = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * End minutes on the same timeline as the start.
 * A shift ending at or before its start time runs past midnight, so 00:00
 * after a 16:00 start becomes 1440 rather than 0.
 */
export function endMinutesFor(start: string, end: string): number {
  const s = toMinutes(start);
  const e = toMinutes(end);
  return e <= s ? e + 1440 : e;
}

/** Days between two ISO dates; `a` and `b` are yyyy-mm-dd. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function addDays(isoDate: string, days: number): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function dayCodeOf(isoDate: string): DayCode {
  const jsDay = new Date(`${isoDate}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return DAY_CODES[(jsDay + 6) % 7];
}

/** Snaps any date back to the Monday that starts its week. */
export function weekStartFor(isoDate: string): string {
  const jsDay = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  return addDays(isoDate, -((jsDay + 6) % 7));
}

export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/** Absolute minutes from the start of the rota week, so shifts are comparable. */
export function absoluteMinutes(weekStart: string, date: string, minutes: number): number {
  return daysBetween(weekStart, date) * 1440 + minutes;
}

export function formatShortDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}

export function isValidIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}
