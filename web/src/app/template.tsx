import type { ReactNode } from "react";

/**
 * Lightweight App Router page transition wrapper.
 * Adds a subtle fade + slide-up entrance on route navigation without
 * interfering with SSR, hydration, or routing. Automatically neutralized
 * by prefers-reduced-motion in globals.css.
 */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="uf-page-enter">{children}</div>;
}
