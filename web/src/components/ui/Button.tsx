import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "dark"
  | "teal"
  | "danger"
  | "light"
  | "outlineLight";

export type ButtonSize = "sm" | "md" | "lg";

export type ButtonStyleOptions = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  fullWidth?: boolean;
  className?: string;
};

const BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border font-bold leading-none transition-[transform,box-shadow,background-color,border-color,color] duration-200 ease-uf active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-uf-brand text-white shadow-[0_1px_2px_rgba(15,27,49,0.1),0_10px_22px_-12px_rgba(36,106,253,0.65)] hover:-translate-y-px hover:bg-uf-brand-hover hover:shadow-[0_12px_28px_-10px_rgba(36,106,253,0.72),0_0_0_1px_rgba(94,221,210,0.2)]",
  secondary:
    "border-uf-border-strong bg-uf-surface text-uf-ink shadow-uf-xs hover:-translate-y-px hover:border-uf-brand hover:bg-uf-brand-soft hover:text-uf-brand-ink",
  ghost: "border-transparent bg-transparent text-uf-ink-2 hover:bg-uf-surface-muted hover:text-uf-ink",
  dark: "border-[#1e3358] bg-[#0f1e36] text-white hover:-translate-y-px hover:bg-[#16294a]",
  teal: "border-transparent bg-uf-teal text-[#04211e] shadow-[0_8px_20px_-12px_rgba(94,221,210,0.6)] hover:-translate-y-px hover:brightness-105 hover:shadow-[0_12px_24px_-10px_rgba(94,221,210,0.75)]",
  danger: "border-transparent bg-uf-danger-solid text-white hover:-translate-y-px hover:bg-[#bf3345]",
  light:
    "border-transparent bg-white text-[#0f1b31] shadow-[0_10px_24px_-12px_rgba(0,0,0,0.5)] hover:-translate-y-px hover:bg-[#edf2ff] hover:shadow-[0_14px_30px_-12px_rgba(94,221,210,0.35)]",
  outlineLight: "border-white/25 bg-white/5 text-[#f3f6fc] hover:border-[#5eddd2]/50 hover:bg-white/10",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 rounded-[10px] px-3.5 text-xs",
  md: "h-11 px-[18px] text-sm",
  lg: "h-[50px] rounded-[14px] px-6 text-[15px]",
};

const ICON_ONLY_SIZES: Record<ButtonSize, string> = {
  sm: "w-9 px-0",
  md: "w-11 px-0",
  lg: "w-[50px] px-0",
};

/** يبني كلاسات الزر بدون عنصر <button> — مفيد مع Link أو أي عنصر تاني. */
export function buttonClasses({
  variant = "primary",
  size = "md",
  iconOnly = false,
  fullWidth = false,
  className = "",
}: ButtonStyleOptions = {}) {
  return [
    BASE,
    VARIANTS[variant],
    iconOnly ? ICON_ONLY_SIZES[size] : SIZES[size],
    fullWidth ? "w-full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  Omit<ButtonStyleOptions, "className"> & {
    loading?: boolean;
  };

export default function Button({
  variant = "primary",
  size = "md",
  iconOnly = false,
  fullWidth = false,
  loading = false,
  className = "",
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, iconOnly, fullWidth, className })}
      {...props}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent opacity-75"
        />
      )}
      {children}
    </button>
  );
}
