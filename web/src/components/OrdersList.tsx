import Link from "next/link";
import type { OrderWithCourse } from "@/lib/types";
import { formatDateTime, formatPrice, orderStatusLabels, paymentMethodLabels } from "@/lib/format";

export default function OrdersList({ orders, showCourse = true }: { orders: OrderWithCourse[]; showCourse?: boolean }) {
  if (orders.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <div className="text-3xl">🧾</div>
        <p className="mt-2 text-sm font-bold text-slate-600">لسه معملتش أي طلب شراء</p>
        <Link href="/courses" className="mt-4 inline-block rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
          تصفّح الكورسات
        </Link>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="hidden grid-cols-12 gap-3 border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs font-extrabold text-slate-500 md:grid">
        <span className="col-span-4">الكورس</span>
        <span className="col-span-2">المبلغ</span>
        <span className="col-span-2">طريقة الدفع</span>
        <span className="col-span-2">التاريخ</span>
        <span className="col-span-2">الحالة</span>
      </div>
      <ul className="divide-y divide-slate-100">
        {orders.map((o) => {
          const st = orderStatusLabels[o.status] ?? orderStatusLabels.pending;
          return (
            <li key={o.id} className="grid grid-cols-2 items-center gap-3 px-5 py-4 text-sm md:grid-cols-12">
              <div className="col-span-2 md:col-span-4">
                {showCourse && o.course ? (
                  <Link href={`/courses/${o.course.slug}`} className="font-extrabold text-slate-900 hover:text-brand">
                    {o.course.title}
                  </Link>
                ) : (
                  <span className="font-extrabold text-slate-900">{o.course?.title ?? "كورس"}</span>
                )}
                {o.payment_reference && <div className="mt-0.5 text-xs font-semibold text-slate-600" dir="ltr">{o.payment_reference}</div>}
                {o.status === "rejected" && (
                  <div className="mt-1 space-y-1">
                    <div className="text-xs font-semibold text-rose-700">
                      {o.rejection_reason || o.notes || "تم رفض الإيصال — تأكد من وضوح الصورة ورقم العملية وأعد الإرسال."}
                    </div>
                    {o.course && (
                      <Link href={`/checkout/${o.course.slug}`} className="inline-block text-xs font-extrabold text-rose-800 underline">
                        إعادة رفع الإيصال ←
                      </Link>
                    )}
                  </div>
                )}
                <Link href={`/orders/${o.id}`} className="mt-1 inline-block text-xs font-extrabold text-brand hover:underline">
                  عرض التفاصيل ←
                </Link>
              </div>
              <div className="col-span-1 font-extrabold text-slate-900 md:col-span-2">{formatPrice(Number(o.amount))}</div>
              <div className="col-span-1 text-xs font-bold text-slate-600 md:col-span-2">{paymentMethodLabels[o.payment_method] ?? o.payment_method}</div>
              <div className="col-span-1 text-xs font-semibold text-slate-500 md:col-span-2">{formatDateTime(o.created_at)}</div>
              <div className="col-span-1 md:col-span-2">
                <span className={`inline-block rounded-lg px-2.5 py-1 text-xs font-extrabold ${st.cls}`}>{st.label}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
