import type { HTMLAttributes } from "react";

export type CardTone = "surface" | "dark";
export type CardPadding = "none" | "sm" | "md" | "lg";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  tone?: CardTone;
  interactive?: boolean;
  padding?: CardPadding;
};

const PADDING: Record<CardPadding, string> = {
  none: "",
  sm: "p-4",
  md: "p-5",
  lg: "p-6",
};

const TONES: Record<CardTone, string> = {
  surface: "border-uf-border bg-uf-surface text-uf-ink shadow-uf-sm",
  dark: "border-white/10 bg-[linear-gradient(150deg,#0b172c,#12284d)] text-[#f3f6fc] shadow-uf-lg",
};

export default function Card({
  tone = "surface",
  interactive = false,
  padding = "md",
  className = "",
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-uf-xl border transition-[transform,box-shadow,border-color] duration-200 ease-uf ${TONES[tone]} ${
        interactive ? "hover:-translate-y-0.5 hover:border-uf-brand/35 hover:shadow-uf-md" : ""
      } ${PADDING[padding]} ${className}`}
      {...props}
    />
  );
}
