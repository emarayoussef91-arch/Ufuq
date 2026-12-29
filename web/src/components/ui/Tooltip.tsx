import type { ReactNode } from "react";

type TooltipProps = {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom";
  className?: string;
};

/** تلميح خفيف يظهر بالـ Hover أو عند التركيز بلوحة المفاتيح (CSS فقط). */
export default function Tooltip({ content, children, side = "top", className = "" }: TooltipProps) {
  return (
    <span className={`group/tooltip relative inline-flex ${className}`}>
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none absolute left-1/2 z-50 w-max max-w-[240px] -translate-x-1/2 rounded-[10px] border border-white/10 bg-uf-navy-900 px-3 py-2 text-center text-xs font-semibold leading-relaxed text-uf-inverse opacity-0 shadow-uf-md transition-[opacity,transform] duration-150 group-focus-within/tooltip:translate-y-0 group-focus-within/tooltip:opacity-100 group-hover/tooltip:translate-y-0 group-hover/tooltip:opacity-100 ${
          side === "top"
            ? "bottom-[calc(100%+10px)] translate-y-1"
            : "top-[calc(100%+10px)] -translate-y-1"
        }`}
      >
        {content}
      </span>
    </span>
  );
}
