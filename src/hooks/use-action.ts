"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action-types";

/** Runs a server action inside a transition, toasts the result and refreshes server data. */
export function useAction() {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function run<T>(
    fn: () => Promise<ActionResult<T>>,
    opts: { success?: string | ((data: T) => string); onSuccess?: (data: T) => void; onError?: (r: Extract<ActionResult<T>, { ok: false }>) => void; refresh?: boolean } = {},
  ) {
    return new Promise<ActionResult<T>>((resolve) => {
      startTransition(async () => {
        try {
          const res = await fn();
          if (res.ok) {
            const msg = typeof opts.success === "function" ? opts.success(res.data) : opts.success ?? res.message;
            if (msg) toast.success(msg);
            opts.onSuccess?.(res.data);
            if (opts.refresh !== false) router.refresh();
          } else {
            toast.error(res.error);
            opts.onError?.(res);
          }
          resolve(res);
        } catch (e) {
          // Redirects (e.g. expired session) are handled by Next; anything else is a network error.
          const msg = e instanceof Error && e.message.includes("NEXT_REDIRECT") ? null : "Network error — please retry.";
          if (msg) toast.error(msg);
          resolve({ ok: false, error: msg ?? "Redirecting" });
          if (msg === null) throw e;
        }
      });
    });
  }

  return { run, pending };
}
