/** RFC 4180 CSV with CRLF line endings. Cells that could be read as formulas are prefixed with '. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((r) =>
      r
        .map((v) => {
          if (v === null || v === undefined) return "";
          if (typeof v === "number") return String(v);
          const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
          return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\r\n");
}
