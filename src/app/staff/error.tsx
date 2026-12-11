"use client";

import { PageError } from "@/components/shared/page-states";

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <PageError {...props} />;
}
