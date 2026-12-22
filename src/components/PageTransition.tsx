"use client";

import { usePathname } from "next/navigation";

/**
 * A short fade as a new screen arrives, so a tap visibly lands. It is CSS only, it
 * never delays a keystroke, and prefers-reduced-motion turns it off.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="animate-fade-up">
      {children}
    </div>
  );
}
