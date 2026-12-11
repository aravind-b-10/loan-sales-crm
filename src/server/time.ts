/**
 * Asia/Kolkata day maths. IST is a fixed UTC+05:30 offset (no DST), so we can
 * compute day boundaries arithmetically without a tz database.
 */
export const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DD" of the IST calendar day containing `d`. */
export function istDateKey(d: Date = new Date()): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** UTC instant at which the IST day containing `d` starts. */
export function istStartOfDay(d: Date = new Date()): Date {
  const shifted = d.getTime() + IST_OFFSET_MS;
  return new Date(shifted - (shifted % DAY_MS) - IST_OFFSET_MS);
}

/** [start, end) UTC range of the IST day containing `d`. */
export function istDayRange(d: Date = new Date()): { start: Date; end: Date } {
  const start = istStartOfDay(d);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** Parses "YYYY-MM-DD" as an IST calendar day → its [start, end) UTC range. */
export function istRangeFromKey(key: string): { start: Date; end: Date } {
  const start = new Date(Date.parse(`${key}T00:00:00.000Z`) - IST_OFFSET_MS);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** Inclusive IST date-key range → UTC [start, end). */
export function istRangeFromKeys(fromKey: string, toKey: string): { start: Date; end: Date } {
  return { start: istRangeFromKey(fromKey).start, end: istRangeFromKey(toKey).end };
}

/** Value for a Postgres DATE column representing an IST calendar day. */
export function istDateValue(key: string = istDateKey()): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function addDaysKey(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** All IST date keys from `fromKey` to `toKey` inclusive. */
export function eachDayKey(fromKey: string, toKey: string): string[] {
  const out: string[] = [];
  for (let k = fromKey; k <= toKey; k = addDaysKey(k, 1)) out.push(k);
  return out;
}

/** Parses an <input type="datetime-local"> value entered in IST into a UTC Date. */
export function parseIstDateTimeLocal(value: string): Date | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  const ms = Date.parse(`${m[1]}T${m[2]}:${m[3]}:00.000Z`) - IST_OFFSET_MS;
  return Number.isNaN(ms) ? null : new Date(ms);
}

/** Formats a UTC Date as an IST "YYYY-MM-DDTHH:mm" for datetime-local inputs. */
export function toIstDateTimeLocal(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);
}
