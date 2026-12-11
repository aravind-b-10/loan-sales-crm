export type SP = Record<string, string | string[] | undefined>;

export const str = (sp: SP, key: string): string | undefined => {
  const v = sp[key];
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
};
export const num = (sp: SP, key: string, fallback = 1): number => {
  const n = Number(str(sp, key));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};
export const dateKey = (sp: SP, key: string): string | undefined => {
  const v = str(sp, key);
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
};
