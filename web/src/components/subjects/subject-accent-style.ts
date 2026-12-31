import type { CSSProperties } from "react";
import type { SubjectAccent } from "@/lib/utils/subjects";

/** Exposes a subject's accent palette to the `.uf-subject-*` CSS classes. */
export function subjectAccentStyle(accent: SubjectAccent): CSSProperties {
  return {
    "--s-color": accent.color,
    "--s-soft": accent.soft,
    "--s-ink": accent.ink,
    "--s-border": accent.border,
    "--s-soft-dark": accent.softDark,
    "--s-ink-dark": accent.inkDark,
    "--s-border-dark": accent.borderDark,
  } as CSSProperties;
}
