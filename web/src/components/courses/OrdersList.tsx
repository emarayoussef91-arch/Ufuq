import Link from "next/link";
import type { OrderWithCourse } from "@/lib/types";
import {
  formatDateTime,
  formatPrice,
  orderStatusLabels,
  paymentMethodLabels,
} from "@/lib/utils/format";
import { buttonClasses } from "@/components/ui/Button";

export default function OrdersList({
  orders,
  showCourse = true,
}: {
  orders: OrderWithCourse[];
  showCourse?: boolean;
}) {
  if (orders.length === 0) {
    return (
      <div className="rounded-uf-2xl border border-dashed border-uf-border-strong bg-uf-surface p-10 text-center shadow-uf-xs">
        <div
          aria-hidden="true"
          className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-brand-soft text-uf-brand-ink"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-6 w-6"
          >
            <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
            <path d="M9 8h6M9 12h6M9 16h3" />
          </svg>
        </div>
        <p className="mt-4 text-base font-extrabold text-uf-ink">لسه معملتش أي طلب شراء</p>
        <p className="mt-1 text-sm font-medium text-uf-ink-2">
          اختار كورس يبدأ منه مشوارك وابدأ التعلم.
        </p>
        <Link href="/courses" className={buttonClasses({ className: "mt-5" })}>
          تصفّح الكورسات
        </Link>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-uf-2xl border border-uf-border bg-uf-surface shadow-uf-sm">
      <div className="hidden grid-cols-12 gap-3 border-b border-uf-border bg-uf-surface-muted px-5 py-3 text-xs font-extrabold text-uf-ink-3 md:grid">
        <span className="col-span-4">الكورس</span>
        <span className="col-span-2">المبلغ</span>
        <span className="col-span-2">طريقة الدفع</span>
        <span className="col-span-2">التاريخ</span>
        <span className="col-span-2">الحالة</span>
      </div>
      <ul className="divide-y divide-uf-border">
        {orders.map((o) => {
          const st = orderStatusLabels[o.status] ?? orderStatusLabels.pending;
          return (
            <li
              key={o.id}
              className="grid grid-cols-2 items-center gap-3 px-5 py-4 text-sm transition-colors hover:bg-uf-surface-muted/60 md:grid-cols-12"
            >
              <div className="col-span-2 md:col-span-4">
                {showCourse && o.course ? (
                  <Link
                    href={`/courses/${o.course.slug}`}
                    className="font-extrabold text-uf-ink transition-colors hover:text-uf-brand-ink"
                  >
                    {o.course.title}
                  </Link>
                ) : (
                  <span className="font-extrabold text-uf-ink">{o.course?.title ?? "كورس"}</span>
                )}
                {o.payment_reference && (
                  <div className="mt-0.5 text-xs font-semibold text-uf-ink-3" dir="ltr">
                    {o.payment_reference}
                  </div>
                )}
                {o.status === "rejected" && (
                  <div className="mt-1 space-y-1">
                    <div className="text-xs font-semibold text-uf-danger">
                      {o.rejection_reason ||
                        o.notes ||
                        "تم رفض الإيصال — تأكد من وضوح الصورة ورقم العملية وأعد الإرسال."}
                    </div>
                    {o.course && (
                      <Link
                        href={`/checkout/${o.course.slug}`}
                        className="inline-block text-xs font-extrabold text-uf-danger underline underline-offset-4"
                      >
                        إعادة رفع الإيصال ←
                      </Link>
                    )}
                  </div>
                )}
                <Link
                  href={`/orders/${o.id}`}
                  className="mt-1 inline-block text-xs font-extrabold text-uf-brand-ink hover:underline"
                >
                  عرض التفاصيل ←
                </Link>
              </div>
              <div className="col-span-1 font-extrabold text-uf-ink md:col-span-2">
                {formatPrice(Number(o.amount))}
              </div>
              <div className="col-span-1 text-xs font-bold text-uf-ink-2 md:col-span-2">
                {paymentMethodLabels[o.payment_method] ?? o.payment_method}
              </div>
              <div className="col-span-1 text-xs font-semibold text-uf-ink-3 md:col-span-2">
                {formatDateTime(o.created_at)}
              </div>
              <div className="col-span-1 md:col-span-2">
                <span
                  className={`inline-block rounded-full px-2.5 py-1 text-xs font-extrabold ${st.cls}`}
                >
                  {st.label}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
