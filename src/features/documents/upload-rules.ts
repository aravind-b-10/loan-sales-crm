/** Client-side mirror of the server upload rules (the server re-validates everything, incl. magic bytes). */
export const UPLOAD_ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
export const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
const TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const EXT_TYPE: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

/** Returns an error message, or null when the file looks acceptable. */
export function precheckUpload(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = file.type || EXT_TYPE[ext] || "";
  if (!TYPES.has(type)) return "Only PDF, JPG or PNG files are allowed.";
  if (file.size === 0) return "The file is empty.";
  if (file.size > UPLOAD_MAX_BYTES) return `File is ${(file.size / 1024 / 1024).toFixed(1)} MB — the limit is 4 MB.`;
  return null;
}

export function formatBytes(n: number | null | undefined) {
  if (n == null) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const REJECTION_REASONS = [
  "Blurry or unreadable",
  "Document is cut off",
  "Wrong document type",
  "Expired document",
  "Name does not match",
  "Pages missing",
  "Password-protected PDF",
];
