"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

type TiltCardProps = {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
};

/**
 * Interactive 3D tilt wrapper for course cards.
 * - Zero React re-renders: updates transform & spotlight CSS vars directly via rAF.
 * - Automatically disabled on touch devices and prefers-reduced-motion.
 */
export default function TiltCard({ children, className = "", maxTilt = 4.5 }: TiltCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const enabledRef = useRef<boolean | null>(null);

  function canTilt(): boolean {
    if (enabledRef.current !== null) return enabledRef.current;
    if (typeof window === "undefined") return false;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    enabledRef.current = finePointer && !reduced;
    return enabledRef.current;
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!canTilt() || !ref.current) return;
    const el = ref.current;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;

    const rotateY = (x - 0.5) * maxTilt * 2;
    const rotateX = (0.5 - y) * maxTilt * 2;

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      el.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px)`;
      el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      el.dataset.tilting = "true";
    });
  }

  function handlePointerLeave() {
    if (!ref.current) return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const el = ref.current;
    el.style.transform = "";
    el.dataset.tilting = "false";
  }

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`uf-tilt-card relative h-full ${className}`}
    >
      {children}
      <span aria-hidden="true" className="uf-tilt-glow" />
    </div>
  );
}
