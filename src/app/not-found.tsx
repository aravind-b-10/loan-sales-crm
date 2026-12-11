import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary"><Compass className="size-7" /></div>
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="text-sm text-muted-foreground">The page you are looking for doesn&apos;t exist or you don&apos;t have access to it.</p>
      <Link href="/" className="text-sm font-medium text-primary hover:underline">Go to my home</Link>
    </div>
  );
}
