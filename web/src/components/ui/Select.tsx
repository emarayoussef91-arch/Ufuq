import type { ComponentPropsWithRef } from "react";
import { controlBase, invalidControl } from "./Field";

type SelectProps = ComponentPropsWithRef<"select"> & {
  invalid?: boolean;
  wrapperClassName?: string;
};

export default function Select({
  className = "",
  invalid = false,
  wrapperClassName = "",
  children,
  ...props
}: SelectProps) {
  const isInvalid = invalid || props["aria-invalid"] === true || props["aria-invalid"] === "true";

  return (
    <div className={`relative ${wrapperClassName}`}>
      <select
        {...props}
        aria-invalid={isInvalid || undefined}
        className={`${controlBase} h-11 cursor-pointer appearance-none pe-10 ${isInvalid ? invalidControl : ""} ${className}`}
      >
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none absolute end-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-uf-ink-3"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
}
