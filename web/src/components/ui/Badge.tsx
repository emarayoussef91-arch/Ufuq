import type { HTMLAttributes } from "react";

export type BadgeVariant =
  | "neutral"
  | "brand"
  | "teal"
  | "gold"
  | "success"
  | "warning"
  | "danger"
  | "outline";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: BadgeVariant;
  dot?: boolean;
  size?: "sm" | "md";
};

const VARIANTS: Record<BadgeVariant, string> = {
  neutral: "bg-uf-surface-muted text-uf-ink-2",
  brand: "bg-uf-brand-soft text-uf-brand-ink",
  teal: "bg-uf-teal-soft text-uf-teal-ink",
  gold: "bg-uf-gold-soft text-uf-gold-ink",
  success: "bg-uf-success-soft text-uf-success",
  warning: "bg-uf-warning-soft text-uf-warning",
  danger: "bg-uf-danger-soft text-uf-danger",
  outline: "border-uf-border-strong bg-transparent text-uf-ink-2",
};

const SIZES = {
  sm: "px-2 py-0.5 text-[11px]",
  md: "px-2.5 py-1 text-xs",
};

export default function Badge({
  variant = "neutral",
  dot = false,
  size = "md",
  className = "",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent font-bold leading-relaxed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {dot && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
