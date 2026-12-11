import { apiHandler } from "@/server/api";
import { requireAdmin } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { defaultReportRange, reportCsv } from "@/server/services/reports";
import { ExportQuerySchema, ReportQuerySchema } from "@/features/reports/schemas";
import { toCsv } from "@/features/reports/csv";

export const GET = apiHandler(async (req: Request) => {
  const actor = await requireAdmin();
  const sp = new URL(req.url).searchParams;
  const kind = ExportQuerySchema.safeParse({ type: sp.get("type") });
  if (!kind.success) throw new AppError("Unknown report type. Use calls, employees, funnel, banks or schemes.");
  const def = defaultReportRange();
  const q = ReportQuerySchema.safeParse({ from: sp.get("from") || def.from, to: sp.get("to") || def.to, staffId: sp.get("staffId") || undefined });
  if (!q.success) throw new AppError(q.error.issues[0]?.message ?? "Invalid date range.");
  const { filename, rows } = await reportCsv(actor, kind.data.type, q.data);
  return new Response("﻿" + toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
