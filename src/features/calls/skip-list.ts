/** Leads the staff member skipped in this browser session — excluded from "next lead" until the queue restarts. */
const KEY = "lcrm-skipped-leads";

export function getSkipped(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(-250) : [];
  } catch {
    return [];
  }
}

export function addSkipped(id: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...getSkipped().filter((x) => x !== id), id]));
  } catch {}
}

export function clearSkipped() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}
