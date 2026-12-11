import writeExcelFile from "write-excel-file/node";
import { apiHandler } from "@/server/api";
import { requireAdmin } from "@/server/auth/session";
import { SAMPLE_ROWS } from "@/features/leads/schemas";

export const GET = apiHandler(async (req: Request) => {
  await requireAdmin();
  const format = new URL(req.url).searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  if (format === "xlsx") {
    const buffer = await writeExcelFile(SAMPLE_ROWS.map((r, i) => r.map((v) => (i === 0 ? { value: v, fontWeight: "bold" as const } : v)))).toBuffer();
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="leads-sample.xlsx"',
      },
    });
  }
  const csv = SAMPLE_ROWS.map((r) => r.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",")).join("\r\n");
  return new Response("﻿" + csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="leads-sample.csv"' },
  });
});
