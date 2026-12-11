"use client";

import { createContext, useContext, useState } from "react";
import { Toaster } from "@/components/ui/sonner";

const FrameContext = createContext<HTMLElement | null>(null);

/** Element inside the phone frame that sheets and dialogs portal into, so they never escape it. */
export const useFrameContainer = () => useContext(FrameContext);

/**
 * App-style container for the mobile admin. On a phone it fills the screen; on a wide
 * screen it is shown centred at ~390px. `transform` makes the frame the containing block
 * for every `position: fixed` descendant (toasts, sheets), so nothing leaks outside it.
 */
export function MobileFrame({ children }: { children: React.ReactNode }) {
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  return (
    <div className="min-h-dvh bg-[radial-gradient(ellipse_at_top,var(--accent),transparent_60%)] bg-muted/60 [@media(min-width:480px)]:flex [@media(min-width:480px)]:items-center [@media(min-width:480px)]:justify-center [@media(min-width:480px)]:py-6">
      <div
        className="relative isolate flex h-dvh w-full flex-col overflow-hidden bg-background [@media(min-width:480px)]:h-[min(100dvh-3rem,880px)] [@media(min-width:480px)]:w-[390px] [@media(min-width:480px)]:rounded-[2.6rem] [@media(min-width:480px)]:shadow-2xl [@media(min-width:480px)]:ring-8 [@media(min-width:480px)]:ring-foreground/90"
        style={{ transform: "translateZ(0)" }}
        data-mobile-frame
      >
        <FrameContext.Provider value={portal}>
          {children}
          <div ref={setPortal} className="contents" />
          <Toaster position="top-center" richColors closeButton={false} offset={64} mobileOffset={64} />
        </FrameContext.Provider>
      </div>
    </div>
  );
}
