"use client";

import Papa from "papaparse";
import { checkExistingPhonesAction } from "./actions";
import { IMPORT_COLUMNS, LeadInputSchema, MAX_IMPORT_ROWS, mapImportHeaders, rowToLeadInput, type LeadInput } from "./schemas";

export type PreviewRow = { row: number; input: LeadInput; status: "valid" | "invalid" | "duplicate_file" | "duplicate_db"; errors: string[] };
export type ImportResult = { imported: number; invalid: number; duplicates: number; distributed: number; problems: Array<{ row: number; status: string; errors: string[]; input: LeadInput }> };

export const STATUS_LABEL: Record<PreviewRow["status"], string> = {
  valid: "Ready", invalid: "Invalid", duplicate_file: "Duplicate in file", duplicate_db: "Already exists",
};

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const csv = rows.map((r) => r.map((v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function errorReport(rows: Array<{ row: number; status: string; errors: string[]; input: LeadInput }>) {
  return [
    ["Row", "Problem", ...IMPORT_COLUMNS.map((c) => c.label)],
    ...rows.map((r) => [r.row, `${STATUS_LABEL[r.status as PreviewRow["status"]] ?? r.status}: ${r.errors.join("; ")}`, ...IMPORT_COLUMNS.map((c) => (r.input[c.key] as string | undefined) ?? "")]),
  ];
}

async function readFile(file: File): Promise<unknown[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    return (await readSheet(file)) as unknown[][];
  }
  if (/\.csv$/i.test(file.name) || file.type === "text/csv") {
    return new Promise((resolve, reject) =>
      Papa.parse<string[]>(file, { skipEmptyLines: "greedy", complete: (r) => resolve(r.data), error: reject }),
    );
  }
  throw new Error("Upload a .csv or .xlsx file.");
}

export type ParsedImport =
  | { kind: "missing"; missing: string[]; unknown: string[] }
  | { kind: "ok"; rows: PreviewRow[]; unknown: string[] };

/** Reads the file, maps headers, validates every row with the shared schema and flags duplicates (in file + in CRM). */
export async function parseImportFile(file: File): Promise<ParsedImport> {
  if (file.size > 10 * 1024 * 1024) throw new Error("File is larger than 10 MB.");
  const data = await readFile(file);
  if (data.length < 2) throw new Error("The file has no data rows below the header.");
  const header = (data[0] ?? []).map((h) => String(h ?? ""));
  const { map, unknown, missing } = mapImportHeaders(header);
  if (missing.length) return { kind: "missing", missing, unknown };
  const body = data.slice(1).filter((r) => r.some((c) => c !== null && c !== undefined && String(c).trim() !== ""));
  if (body.length > MAX_IMPORT_ROWS) throw new Error(`At most ${MAX_IMPORT_ROWS} rows per file — this one has ${body.length}.`);

  const seen = new Map<string, number>();
  const rows: PreviewRow[] = body.map((cells, i) => {
    const input = rowToLeadInput(cells, map);
    const parsed = LeadInputSchema.safeParse(input);
    const row = i + 2;
    if (!parsed.success) return { row, input, status: "invalid", errors: parsed.error.issues.map((e) => `${String(e.path[0] ?? "row")}: ${e.message}`) };
    const dup = seen.get(parsed.data.phone);
    if (dup) return { row, input: { ...input, phone: parsed.data.phone }, status: "duplicate_file", errors: [`Same phone as row ${dup}`] };
    seen.set(parsed.data.phone, row);
    return { row, input: { ...input, phone: parsed.data.phone }, status: "valid", errors: [] };
  });

  const phones = rows.filter((p) => p.status === "valid").map((p) => p.input.phone as string);
  if (phones.length) {
    const res = await checkExistingPhonesAction(phones);
    if (!res.ok) throw new Error(res.error);
    const existing = new Map(res.data.map((e) => [e.phone, e.name]));
    for (const p of rows) {
      const name = existing.get(p.input.phone as string);
      if (p.status === "valid" && name) {
        p.status = "duplicate_db";
        p.errors = [`Phone already exists (lead: ${name})`];
      }
    }
  }
  return { kind: "ok", rows, unknown };
}
