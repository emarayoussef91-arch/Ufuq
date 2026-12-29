"use client";

import { useState } from "react";

type Props = {
  src?: string | null;
  name: string;
  sizeClass?: string;
  textClass?: string;
  roundedClass?: string;
  className?: string;
};

/**
 * Displays a teacher's photo when available and falls back to a styled initial avatar.
 */
export default function TeacherAvatar({
  src,
  name,
  sizeClass = "h-12 w-12",
  textClass = "text-lg",
  roundedClass = "rounded-uf-xl",
  className = "",
}: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanSrc = typeof src === "string" ? src.trim() : "";
  const showImage = Boolean(cleanSrc) && failedSrc !== cleanSrc;
  const initial = (name.trim() || "م").slice(0, 1);

  if (showImage) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={cleanSrc}
        alt={name}
        onError={() => setFailedSrc(cleanSrc)}
        className={`${sizeClass} ${roundedClass} shrink-0 object-cover bg-uf-surface-muted ring-1 ring-black/5 ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`grid ${sizeClass} ${roundedClass} shrink-0 place-items-center bg-[linear-gradient(135deg,#246bfd,#17a99a)] ${textClass} font-black text-white ${className}`}
    >
      {initial}
    </span>
  );
}
