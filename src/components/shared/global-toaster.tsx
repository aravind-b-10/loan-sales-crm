"use client";

import { usePathname } from "next/navigation";
import { Toaster } from "@/components/ui/sonner";

/** The mobile admin renders its own toaster inside the phone frame. */
export function GlobalToaster() {
  const pathname = usePathname();
  if (pathname.startsWith("/mobile")) return null;
  return <Toaster position="top-right" richColors closeButton />;
}
