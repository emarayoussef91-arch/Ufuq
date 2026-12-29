import type { ComponentPropsWithRef } from "react";
import { controlBase, invalidControl } from "./Field";

type InputProps = ComponentPropsWithRef<"input"> & {
  invalid?: boolean;
};

export default function Input({ className = "", invalid = false, ...props }: InputProps) {
  const isInvalid = invalid || props["aria-invalid"] === true || props["aria-invalid"] === "true";

  return (
    <input
      {...props}
      aria-invalid={isInvalid || undefined}
      className={`${controlBase} h-11 ${isInvalid ? invalidControl : ""} ${className}`}
    />
  );
}
