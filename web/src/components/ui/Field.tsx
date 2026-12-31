import type { ReactNode } from "react";

/** كلاسات الحقول الموحدة (Input / Textarea / Select). */
export const controlBase =
  "w-full rounded-xl border border-uf-border-strong bg-uf-surface px-3.5 text-sm font-medium text-uf-ink shadow-[inset_0_1px_2px_rgba(15,27,49,0.03)] transition-[border-color,box-shadow,background-color] duration-200 placeholder:text-uf-ink-3/80 hover:border-uf-ink-3 focus:border-uf-brand focus:outline-none focus:ring-4 focus:ring-uf-brand/15 focus:shadow-[0_0_0_1px_rgba(94,221,210,0.2)] disabled:cursor-not-allowed disabled:opacity-60";

export const invalidControl = "border-uf-danger focus:border-uf-danger focus:ring-uf-danger/15";

export type FieldProps = {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
};

/**
 * غلاف الحقل: Label + control + hint/error.
 * اربط رسالة الخطأ/التلميح بالحقل عبر aria-describedby={`${id}-error`} أو `${id}-hint`.
 */
export default function Field({
  id,
  label,
  hint,
  error,
  required = false,
  children,
  className = "",
}: FieldProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-[13px] font-bold text-uf-ink">
        {label}
        {required && (
          <span className="ms-0.5 text-uf-danger" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-xs font-semibold leading-relaxed text-uf-danger"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs font-medium leading-relaxed text-uf-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
