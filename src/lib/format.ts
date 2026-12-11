const IST = "Asia/Kolkata";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const num = new Intl.NumberFormat("en-IN");

export const formatINR = (v: number | null | undefined) => (v == null ? "—" : inr.format(v));
export const formatNumber = (v: number | null | undefined) => (v == null ? "—" : num.format(v));

/** ₹12.5L / ₹1.2Cr style compact amounts (Indian units). */
export function formatINRCompact(v: number | null | undefined): string {
  if (v == null) return "—";
  const abs = Math.abs(v);
  if (abs >= 1e7) return `₹${trim(v / 1e7)}Cr`;
  if (abs >= 1e5) return `₹${trim(v / 1e5)}L`;
  if (abs >= 1e3) return `₹${trim(v / 1e3)}K`;
  return `₹${v}`;
}
function trim(n: number) {
  return n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2).replace(/\.0+$|(\.\d*[1-9])0+$/, "$1");
}

const dtf = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "2-digit", month: "short", year: "numeric" });
const dttf = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const tf = new Intl.DateTimeFormat("en-IN", { timeZone: IST, hour: "numeric", minute: "2-digit", hour12: true });

const toDate = (d: Date | string) => (typeof d === "string" ? new Date(d) : d);
export const formatDate = (d: Date | string | null | undefined) => (d ? dtf.format(toDate(d)) : "—");
export const formatDateTime = (d: Date | string | null | undefined) => (d ? dttf.format(toDate(d)) : "—");
export const formatTime = (d: Date | string | null | undefined) => (d ? tf.format(toDate(d)) : "—");

export function formatRelative(d: Date | string | null | undefined, now = new Date()): string {
  if (!d) return "—";
  const diff = toDate(d).getTime() - now.getTime();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < 60_000) return "just now";
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), "minute");
  if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), "hour");
  return rtf.format(Math.round(diff / 86_400_000), "day");
}

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
}

/** Masks the middle of a phone number for list views: 98765 43210 → 98•••••210 */
export function formatPhone(p: string) {
  const d = p.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : p;
}
