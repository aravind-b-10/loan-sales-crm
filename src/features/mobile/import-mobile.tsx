"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Pill } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { importLeadsAction } from "@/features/leads/actions";
import { downloadCsv, errorReport, parseImportFile, STATUS_LABEL, type ImportResult, type PreviewRow } from "@/features/leads/import-utils";

export function MobileImport({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>();
  const [rows, setRows] = useState<PreviewRow[] | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [parsing, setParsing] = useState(false);
  const [autoAssign, setAutoAssign] = useState(true);
  const [result, setResult] = useState<ImportResult | null>(null);
  const { run, pending } = useAction();

  const valid = rows?.filter((r) => r.status === "valid").length ?? 0;
  const problems = rows?.filter((r) => r.status !== "valid") ?? [];

  if (result) {
    return (
      <div className="grid gap-4 text-center">
        <CheckCircle2 className="mx-auto size-12 text-emerald-500" />
        <p className="text-lg font-semibold">{result.imported} leads imported</p>
        <p className="text-sm text-muted-foreground">{result.invalid} invalid · {result.duplicates} duplicates skipped{result.distributed ? ` · ${result.distributed} distributed` : ""}</p>
        {result.problems.length > 0 && <Button variant="outline" size="lg" onClick={() => downloadCsv("lead-import-errors.csv", errorReport(result.problems))}><Download />Error report</Button>}
        <Button size="lg" onClick={() => { setResult(null); setRows(null); setFileName(undefined); onDone(); }}>Done</Button>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <button type="button" onClick={() => ref.current?.click()} disabled={parsing} className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center active:bg-muted/50">
        {parsing ? <Loader2 className="size-8 animate-spin text-primary" /> : <FileSpreadsheet className="size-8 text-primary" />}
        <span className="font-medium">{fileName ?? "Choose a CSV or Excel file"}</span>
        <span className="text-xs text-muted-foreground">Max 5,000 rows</span>
      </button>
      <input ref={ref} type="file" accept=".csv,.xlsx" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        setParsing(true); setRows(null); setMissing([]); setFileName(f.name);
        try {
          const parsed = await parseImportFile(f);
          if (parsed.kind === "missing") setMissing(parsed.missing); else setRows(parsed.rows);
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Could not read file");
          setFileName(undefined);
        } finally {
          setParsing(false);
          e.target.value = "";
        }
      }} />
      <div className="flex gap-2 text-sm">
        <a href="/api/leads/sample?format=csv" className="flex-1 rounded-xl border py-2.5 text-center font-medium">Sample CSV</a>
        <a href="/api/leads/sample?format=xlsx" className="flex-1 rounded-xl border py-2.5 text-center font-medium">Sample Excel</a>
      </div>
      {missing.length > 0 && <p className="flex gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive"><AlertTriangle className="size-4 shrink-0" />Missing column: {missing.join(", ")}</p>}
      {rows && (
        <>
          <div className="flex flex-wrap gap-1.5">
            <Pill tone="success">{valid} ready</Pill>
            <Pill tone="danger">{rows.filter((r) => r.status === "invalid").length} invalid</Pill>
            <Pill tone="warning">{rows.filter((r) => r.status.startsWith("duplicate")).length} duplicates</Pill>
          </div>
          {problems.length > 0 && (
            <div className="max-h-52 overflow-y-auto rounded-xl border">
              {problems.slice(0, 50).map((p) => (
                <div key={p.row} className="border-b p-2.5 text-xs last:border-0">
                  <p className="font-medium">Row {p.row} · {STATUS_LABEL[p.status]}</p>
                  <p className="text-muted-foreground">{p.errors.join("; ")}</p>
                </div>
              ))}
            </div>
          )}
          {problems.length > 0 && <Button variant="outline" onClick={() => downloadCsv("lead-import-errors.csv", errorReport(problems))}><Download />Download error report</Button>}
          <label className="flex items-center gap-3 rounded-xl border p-3 text-sm">
            <Checkbox checked={autoAssign} onCheckedChange={(c) => setAutoAssign(!!c)} />
            Distribute equally to active staff
          </label>
          <Button size="lg" disabled={pending || valid === 0} onClick={() => run(() => importLeadsAction(rows.map((r) => r.input), { autoAssign, source: "IMPORT" }), { onSuccess: setResult })}>
            {pending ? <Loader2 className="animate-spin" /> : <Upload />}Import {valid} leads
          </Button>
        </>
      )}
    </div>
  );
}
