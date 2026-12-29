type LoadingSkeletonProps = {
  /** عدد بطاقات الإحصائيات اللي بتظهر فوق */
  cards?: number;
  /** عدد صفوف/كروت المحتوى */
  rows?: number;
  /** يعرض هيدر الصفحة الوهمي (عنوان + وصف) */
  showHeader?: boolean;
  /** يلفّ السكيلتون بحاوية الصفحة (للصفحات اللي مش جوه ليّاوت فيه padding) */
  framed?: boolean;
  width?: "max-w-3xl" | "max-w-6xl";
};

const CARD_SLOTS = ["lg:grid-cols-3", "lg:grid-cols-4"];

/** هيكل تحميل عام (Skeleton) بيظهر فورًا أثناء تنقّل المستخدم بين الصفحات */
export default function LoadingSkeleton({
  cards = 4,
  rows = 3,
  showHeader = true,
  framed = false,
  width = "max-w-6xl",
}: LoadingSkeletonProps) {
  const body = (
    <div role="status" aria-live="polite" aria-busy="true" className="space-y-6">
      <span className="sr-only">جاري التحميل...</span>

      {showHeader && (
        <div className="space-y-2.5">
          <div className="h-4 w-24 animate-pulse rounded-full bg-uf-brand-soft" />
          <div className="h-7 w-56 max-w-full animate-pulse rounded-xl bg-uf-surface-muted" />
          <div className="h-3.5 w-80 max-w-full animate-pulse rounded-full bg-uf-surface-muted/70" />
        </div>
      )}

      {cards > 0 && (
        <div className={`grid grid-cols-2 gap-3 ${cards >= 4 ? CARD_SLOTS[1] : CARD_SLOTS[0]}`}>
          {Array.from({ length: cards }).map((_, i) => (
            <div key={i} className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs">
              <div className="h-3 w-20 animate-pulse rounded-full bg-uf-surface-muted/70" />
              <div className="mt-3 h-7 w-24 animate-pulse rounded-xl bg-uf-surface-muted" />
              <div className="mt-2 h-2.5 w-28 animate-pulse rounded-full bg-uf-surface-muted/70" />
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-1 items-start gap-3">
                <div className="h-11 w-11 shrink-0 animate-pulse rounded-uf-lg bg-uf-brand-soft" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-4 w-2/5 animate-pulse rounded-full bg-uf-surface-muted" />
                  <div className="h-3 w-4/5 animate-pulse rounded-full bg-uf-surface-muted/70" />
                  <div className="h-3 w-1/2 animate-pulse rounded-full bg-uf-surface-muted/70" />
                </div>
              </div>
              <div className="h-8 w-20 shrink-0 animate-pulse rounded-xl bg-uf-brand-soft" />
            </div>
            <div className="mt-4 h-2.5 w-full animate-pulse rounded-full bg-uf-surface-muted/70" />
          </div>
        ))}
      </div>
    </div>
  );

  if (!framed) return body;
  return <div className={`mx-auto ${width} px-4 py-8`}>{body}</div>;
}
