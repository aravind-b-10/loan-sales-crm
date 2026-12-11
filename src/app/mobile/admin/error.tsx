"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive"><AlertTriangle className="size-7" /></span>
      <div>
        <p className="font-semibold">Something went wrong</p>
        <p className="mt-1 text-sm text-muted-foreground">Please try again.{error.digest && <span className="mt-1 block font-mono text-xs">Ref: {error.digest}</span>}</p>
      </div>
      <Button size="lg" onClick={reset}><RotateCcw />Retry</Button>
    </div>
  );
}
