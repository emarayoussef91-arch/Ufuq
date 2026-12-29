import type { ComponentPropsWithRef } from "react";
import { controlBase, invalidControl } from "./Field";

type TextareaProps = ComponentPropsWithRef<"textarea"> & {
  invalid?: boolean;
};

export default function Textarea({ className = "", invalid = false, ...props }: TextareaProps) {
  const isInvalid = invalid || props["aria-invalid"] === true || props["aria-invalid"] === "true";

  return (
    <textarea
      {...props}
      aria-invalid={isInvalid || undefined}
      className={`${controlBase} min-h-24 resize-y py-3 leading-7 ${isInvalid ? invalidControl : ""} ${className}`}
    />
  );
}
