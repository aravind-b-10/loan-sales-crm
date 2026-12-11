"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, Download, FileSpreadsheet, Loader2, RotateCcw, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pill } from "@/components/shared/status-badge";
import { cn } from "@/lib/utils";
import { useAction } from "@/hooks/use-action";
import { importLeadsAction } from "../actions";
import { IMPORT_COLUMNS, MAX_IMPORT_ROWS } from "../schemas";
import { downloadCsv, errorReport, parseImportFile, type ImportResult, type PreviewRow } from "../import-utils";

const STATUS_PILL: Record<PreviewRow["status"], { tone: "success" | "danger" | "warning"; label: string }> = {
  valid: { tone: "success", label: "Ready" },
  invalid: { tone: "danger", label: "Invalid" },
  duplicate_file: { tone: "warning", label: "Duplicate in file" },
  duplicate_db: { tone: "warning", label: "Already exists" },
};

export function ImportWizard() {
  const [fileName, setFileName] = useState<string>();
  const [rows, setRows] = useState<PreviewRow[] | null>(null);
  const [headerInfo, setHeaderInfo] = useState<{ unknown: string[]; missing: string[] } | null>(null);
  const [parsing, setParsing] = useState(false);
  const [filter, setFilter] = useState<"all" | "valid" | "problems">("all");
  const [autoAssign, setAutoAssign] = useState(false);
  const [source, setSource] = useState("IMPORT");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { run, pending } = useAction();

  const counts = useMemo(() => {
    const c = { valid: 0, invalid: 0, duplicate_file: 0, duplicate_db: 0 };
    rows?.forEach((r) => c[r.status]++);
    return c;
  }, [rows]);

  async function handleFile(file: File) {
    setResult(null);
    setRows(null);
    setHeaderInfo(null);
    setParsing(true);
    setFileName(file.name);
    try {
      const parsed = await parseImportFile(file);
      setHeaderInfo({ unknown: parsed.unknown, missing: parsed.kind === "missing" ? parsed.missing : [] });
      if (parsed.kind === "ok") setRows(parsed.rows);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not read the file.");
      setFileName(undefined);
    } finally {
      setParsing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const visible = (rows ?? []).filter((r) => (filter === "all" ? true : filter === "valid" ? r.status === "valid" : r.status !== "valid"));
  const problems = (rows ?? []).filter((r) => r.status !== "valid");

  if (result) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border bg-card p-8 text-center shadow-xs">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-success/15 text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="size-7" /></div>
        <h2 className="mt-4 text-xl font-semibold">Import complete</h2>
        <p className="mt-1 text-sm text-muted-foreground">{fileName}</p>
        <div className="mt-6 grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-success/10 p-4"><p className="text-2xl font-semibold tabular-nums">{result.imported}</p><p className="text-xs text-muted-foreground">Imported</p></div>
          <div className="rounded-xl bg-destructive/10 p-4"><p className="text-2xl font-semibold tabular-nums">{result.invalid}</p><p className="text-xs text-muted-foreground">Invalid</p></div>
          <div className="rounded-xl bg-warning/15 p-4"><p className="text-2xl font-semibold tabular-nums">{result.duplicates}</p><p className="text-xs text-muted-foreground">Duplicates skipped</p></div>
        </div>
        {result.distributed > 0 && <p className="mt-4 text-sm">{result.distributed} new leads were distributed equally among active staff.</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {result.problems.length > 0 && (
            <Button variant="outline" onClick={() => downloadCsv("lead-import-errors.csv", errorReport(result.problems))}><Download />Download error report</Button>
          )}
          <Link href="/admin/leads?status=NEW" className={buttonVariants({ variant: "outline" })}>View new leads</Link>
          <Link href="/admin/distribution" className={buttonVariants()}>Go to distribution</Link>
          <Button variant="ghost" onClick={() => { setResult(null); setRows(null); setFileName(undefined); }}><RotateCcw />Import another</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
        className={cn("flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed bg-card p-8 text-center transition-colors", dragOver && "border-primary bg-primary/5")}
      >
        <div className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          {parsing ? <Loader2 className="size-7 animate-spin" /> : <FileSpreadsheet className="size-7" />}
        </div>
        <div>
          <p className="font-medium">{fileName ?? "Drop a CSV or Excel file here"}</p>
          <p className="mt-1 text-sm text-muted-foreground">Required columns: Name, Phone. Optional: {IMPORT_COLUMNS.filter((c) => !c.required).map((c) => c.label).join(", ")}. Up to {MAX_IMPORT_ROWS.toLocaleString()} rows.</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => inputRef.current?.click()} disabled={parsing}><Upload />Choose file</Button>
          <a href="/api/leads/sample?format=csv" className={buttonVariants({ variant: "outline" })}><Download />Sample CSV</a>
          <a href="/api/leads/sample?format=xlsx" className={buttonVariants({ variant: "outline" })}><Download />Sample Excel</a>
        </div>
        <input ref={inputRef} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
      </div>

      {headerInfo && headerInfo.missing.length > 0 && (
        <div className="flex gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <XCircle className="size-5 shrink-0 text-destructive" />
          <div>
            <p className="font-medium">Missing required column{headerInfo.missing.length > 1 ? "s" : ""}: {headerInfo.missing.join(", ")}</p>
            <p className="text-muted-foreground">Rename the header in your file (see the sample) and upload again.</p>
          </div>
        </div>
      )}
      {headerInfo && headerInfo.unknown.length > 0 && headerInfo.missing.length === 0 && (
        <div className="flex gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-amber-600" />
          <p>These columns are not recognised and will be ignored: <span className="font-medium">{headerInfo.unknown.join(", ")}</span></p>
        </div>
      )}

      {rows && (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="success">{counts.valid} ready</Pill>
            <Pill tone="danger">{counts.invalid} invalid</Pill>
            <Pill tone="warning">{counts.duplicate_file} duplicate in file</Pill>
            <Pill tone="warning">{counts.duplicate_db} already in CRM</Pill>
            <div className="flex-1" />
            {problems.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => downloadCsv("lead-import-errors.csv", errorReport(problems))}><Download />Error report</Button>
            )}
          </div>

          <div className="inline-flex w-fit gap-1 rounded-xl bg-muted p-1">
            {(["all", "valid", "problems"] as const).map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={cn("h-8 rounded-lg px-3 text-sm font-medium text-muted-foreground", filter === f && "bg-background text-foreground shadow-sm")}>
                {f === "all" ? `All (${rows.length})` : f === "valid" ? `Ready (${counts.valid})` : `Problems (${problems.length})`}
              </button>
            ))}
          </div>

          <div className="max-h-[28rem] overflow-auto rounded-2xl border bg-card shadow-xs">
            <Table>
              <TableHeader className="sticky top-0 z-10">
                <TableRow className="hover:bg-transparent">
                  <TableHead>Row</TableHead><TableHead>Status</TableHead><TableHead>Name</TableHead><TableHead>Phone</TableHead>
                  <TableHead>City</TableHead><TableHead>Loan</TableHead><TableHead>Problem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.slice(0, 300).map((r) => (
                  <TableRow key={r.row}>
                    <TableCell className="text-muted-foreground tabular-nums">{r.row}</TableCell>
                    <TableCell><Pill tone={STATUS_PILL[r.status].tone}>{STATUS_PILL[r.status].label}</Pill></TableCell>
                    <TableCell className="font-medium">{(r.input.name as string) || "—"}</TableCell>
                    <TableCell className="tabular-nums">{(r.input.phone as string) || "—"}</TableCell>
                    <TableCell>{(r.input.city as string) || "—"}</TableCell>
                    <TableCell>{[r.input.loanType, r.input.loanAmount].filter(Boolean).join(" · ") || "—"}</TableCell>
                    <TableCell className="max-w-80 text-xs whitespace-normal text-destructive">{r.errors.join("; ")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {visible.length > 300 && <p className="p-3 text-center text-xs text-muted-foreground">Showing the first 300 of {visible.length} rows. All rows are imported.</p>}
          </div>

          <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:flex-row sm:items-end">
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Source label (when the file has none)</span>
              <Input value={source} onChange={(e) => setSource(e.target.value.toUpperCase().slice(0, 40))} className="w-56" />
            </label>
            <label className="flex h-9 items-center gap-2 text-sm">
              <Checkbox checked={autoAssign} onCheckedChange={(c) => setAutoAssign(!!c)} />
              Distribute equally among active staff after import
            </label>
            <div className="flex-1" />
            <Button
              size="lg"
              disabled={pending || counts.valid === 0}
              onClick={() => run(() => importLeadsAction(rows.map((r) => r.input), { autoAssign, source }), {
                onSuccess: (d) => setResult(d),
                success: (d) => `Imported ${d.imported} leads`,
              })}
            >
              {pending ? <Loader2 className="animate-spin" /> : <Copy />}
              Import {counts.valid} lead{counts.valid === 1 ? "" : "s"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
