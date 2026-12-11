"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Check, Monitor, Moon, Palette, Sun } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const ACCENTS = [
  { id: "indigo", label: "Indigo", swatch: "oklch(0.55 0.22 275)" },
  { id: "emerald", label: "Emerald", swatch: "oklch(0.6 0.14 163)" },
  { id: "violet", label: "Violet", swatch: "oklch(0.56 0.24 300)" },
  { id: "rose", label: "Rose", swatch: "oklch(0.6 0.21 12)" },
  { id: "amber", label: "Amber", swatch: "oklch(0.72 0.16 65)" },
] as const;

const accentListeners = new Set<() => void>();
const subscribeAccent = (cb: () => void) => { accentListeners.add(cb); return () => accentListeners.delete(cb); };
const readAccent = () => document.documentElement.getAttribute("data-accent") ?? "indigo";

export function useAccent() {
  const accent = useSyncExternalStore(subscribeAccent, readAccent, () => "indigo");
  const setAccent = (id: string) => {
    document.documentElement.setAttribute("data-accent", id);
    try { localStorage.setItem("lcrm-accent", id); } catch {}
    accentListeners.forEach((l) => l());
  };
  return { accent, setAccent };
}

export function ThemePanel({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const { accent, setAccent } = useAccent();
  const modes = [
    { id: "light", label: "Light", icon: Sun },
    { id: "dark", label: "Dark", icon: Moon },
    { id: "system", label: "Auto", icon: Monitor },
  ];
  return (
    <div className={cn("grid gap-4", className)}>
      <div>
        <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Appearance</p>
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-muted p-1">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTheme(m.id)}
              className={cn(
                "flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-medium text-muted-foreground transition-all",
                theme === m.id && "bg-background text-foreground shadow-sm",
              )}
            >
              <m.icon className="size-4" />
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Accent colour</p>
        <div className="flex flex-wrap gap-2.5">
          {ACCENTS.map((a) => (
            <button
              key={a.id}
              type="button"
              title={a.label}
              aria-label={`${a.label} theme`}
              onClick={() => setAccent(a.id)}
              className={cn(
                "grid size-9 place-items-center rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-popover transition-all hover:scale-105",
                accent === a.id && "ring-foreground/60",
              )}
              style={{ background: a.swatch }}
            >
              {accent === a.id && <Check className="size-4 text-white" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ThemeSwitcher({ className }: { className?: string }) {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="icon" className={className} aria-label="Theme" />}>
        <Palette className="size-[1.15rem]" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-4">
        <ThemePanel />
      </PopoverContent>
    </Popover>
  );
}
