import { addDaysKey, istDateKey, parseIstDateTimeLocal, toIstDateTimeLocal } from "@/server/time";

/** Quick follow-up presets, computed in Asia/Kolkata at click time. Returns datetime-local values (IST). */
export const FOLLOW_UP_PRESETS = [
  { id: "1h", label: "In 1 hour" },
  { id: "evening", label: "This evening 5 pm" },
  { id: "tomorrow", label: "Tomorrow 11 am" },
  { id: "2days", label: "In 2 days" },
] as const;
export type FollowUpPresetId = (typeof FOLLOW_UP_PRESETS)[number]["id"];

const FIVE_MIN = 5 * 60_000;

export function followUpPreset(id: FollowUpPresetId, now = new Date()): string | null {
  const today = istDateKey(now);
  switch (id) {
    case "1h":
      return toIstDateTimeLocal(new Date(Math.ceil((now.getTime() + 3_600_000) / FIVE_MIN) * FIVE_MIN));
    case "evening": {
      const v = `${today}T17:00`;
      const d = parseIstDateTimeLocal(v);
      return d && d.getTime() > now.getTime() + FIVE_MIN ? v : null;
    }
    case "tomorrow":
      return `${addDaysKey(today, 1)}T11:00`;
    case "2days":
      return `${addDaysKey(today, 2)}T11:00`;
  }
}

/** Bounds for a datetime-local input (IST): now … now + 60 days. */
export function followUpBounds(now = new Date()) {
  return { min: toIstDateTimeLocal(now), max: toIstDateTimeLocal(new Date(now.getTime() + 60 * 86_400_000)) };
}

/** Human label of an IST datetime-local value, e.g. "Thu, 11 Dec, 11:00 am". */
export function describeIstLocal(value: string): string | null {
  const d = parseIstDateTimeLocal(value);
  if (!d) return null;
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(d);
}
