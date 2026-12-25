"use client";

export default function PrintButton({
  label = "🖨️ طباعة / تحميل PDF",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={
        className ??
        "rounded-xl bg-brand px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-brand-dark"
      }
    >
      {label}
    </button>
  );
}
