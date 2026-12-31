"use client";

import { useState } from "react";
import { gradientFor } from "@/lib/utils/format";
import CategoryIcon from "@/components/shared/CategoryIcon";

type CourseThumbnailProps = {
  src?: string | null;
  alt: string;
  seed: string;
  categoryIcon?: string | null;
  categorySlug?: string | null;
  className?: string;
  priority?: boolean;
};

/**
 * Responsive aspect-video course cover with branded gradient fallback.
 * Graceful onError fallback prevents broken image icons without layout shift.
 */
export default function CourseThumbnail({
  src,
  alt,
  seed,
  categoryIcon,
  categorySlug,
  className = "",
  priority = false,
}: CourseThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const gradient = gradientFor(seed);
  const showImage = Boolean(src?.trim()) && !failed;

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden bg-gradient-to-br ${gradient} ${className}`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src!}
          alt={alt}
          width={640}
          height={360}
          loading={priority ? "eager" : "lazy"}
          decoding={priority ? "sync" : "async"}
          fetchPriority={priority ? "high" : "auto"}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-white/90"
          aria-hidden="true"
        >
          <span className="grid h-14 w-14 place-items-center rounded-uf-xl bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
            <CategoryIcon icon={categoryIcon} slug={categorySlug} className="h-7 w-7 text-white" />
          </span>
          <span className="max-w-[85%] truncate text-sm font-extrabold text-white/85">أُفُق</span>
        </div>
      )}
    </div>
  );
}
