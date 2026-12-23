import { connection } from "next/server";
import Link from "next/link";
import { getAdminOrders } from "@/lib/dashboard-queries";
import { formatDateTime, formatPrice, orderStatusLabels, paymentMethodLabels } from "@/lib/format";
import { reviewOrderAction } from "@/app/admin/actions";

type Search = Promise<{ msg?: string; err?: string }>;

export default async function AdminOrdersPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const { msg, err } = await searchParams;
  const orders = await getAdminOrders();
  const sorted = [...orders].sort((a, b) => {
    if (a.status === "pending" && b.status !== "pending") return -1;
    if (b.status === "pending" && a.status !== "pending") return 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
  const pendingCount = orders.filter((o) => o.status === "pending").length;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-black text-slate-900">طلبات الشراء</h2>
        <p className="mt-1 text-sm text-slate-500">
          راجع الإيصال ورقم العملية قبل ما تأكد الدفع — أول ما تأكد، الكورس بيفتح للطالب تلقائيًا.
          {pendingCount > 0 && <span className="mr-2 rounded-lg bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-700">{pendingCount} مستني مراجعة</span>}
        </p>
      </div>

      {msg && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{err}</p>}

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          لسه مفيش طلبات شراء.
        </div>
      ) : (
        <ul className="space-y-3">
          {sorted.map((o) => {
            const st = orderStatusLabels[o.status] ?? orderStatusLabels.pending;
            const receiptHref = o.receipt_signed_url ?? o.receipt_url ?? null;
            return (
              <li key={o.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/courses/${o.course?.slug ?? ""}`} className="font-extrabold text-slate-900 hover:text-brand">
                        {o.course?.title ?? "كورس"}
                      </Link>
                      <span className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${st.cls}`}>{st.label}</span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-500">
                      الطالب: <span className="font-bold text-slate-700">{o.student?.full_name ?? "—"}</span>
                      {o.student?.email ? ` (${o.student.email})` : ""}
                      {o.student?.phone ? ` • ${o.student.phone}` : ""}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-500">
                      <span>المبلغ: <b className="text-slate-900">{formatPrice(Number(o.amount))}</b></span>
                      <span>الطريقة: <b className="text-slate-700">{paymentMethodLabels[o.payment_method] ?? o.payment_method}</b></span>
                      {o.payment_reference && <span>المرجع: <b className="text-slate-700" dir="ltr">{o.payment_reference}</b></span>}
                      {o.coupon_code && <span>كوبون: <b className="text-slate-700">{o.coupon_code}</b></span>}
                      <span>{formatDateTime(o.created_at)}</span>
                    </div>
                    <div className="mt-1 text-[11px] font-semibold text-slate-400">
                      عمولة المنصة ({Number(o.commission_rate)}%): {formatPrice(Number(o.platform_fee))} • نصيب المدرس: {formatPrice(Number(o.teacher_share))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {receiptHref ? (
                      <a href={receiptHref} target="_blank" rel="noreferrer" className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-brand hover:text-brand">
                        🧾 عرض الإيصال
                      </a>
                    ) : (
                      <span className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-400">مفيش إيصال مرفوع</span>
                    )}
                    {o.status === "pending" && (
                      <div className="flex w-full flex-wrap items-center gap-2 pt-2">
                        <form action={reviewOrderAction}>
                          <input type="hidden" name="orderId" value={o.id} />
                          <input type="hidden" name="decision" value="paid" />
                          <button type="submit" className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-800">
                            تأكيد الدفع
                          </button>
                        </form>
                        <form action={reviewOrderAction} className="flex flex-1 flex-wrap items-center gap-2">
                          <input type="hidden" name="orderId" value={o.id} />
                          <input type="hidden" name="decision" value="rejected" />
                          <input
                            name="reason"
                            aria-label="سبب رفض الطلب (اختياري)"
                            placeholder="سبب الرفض (اختياري، سيظهر للطالب)"
                            className="min-w-[180px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand focus:bg-white"
                          />
                          <button type="submit" className="rounded-xl border border-rose-200 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">
                            رفض
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
