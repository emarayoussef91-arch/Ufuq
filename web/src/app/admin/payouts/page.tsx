import { connection } from "next/server";
import { getAdminPayouts } from "@/lib/dashboard-queries";
import { formatCairoDateTime, formatPrice, paymentMethodLabels } from "@/lib/format";
import { approvePayoutAction, recordPayoutAction, rejectPayoutAction } from "@/app/admin/actions";
import ConfirmButton from "@/components/ConfirmButton";

type Search = Promise<{ msg?: string; err?: string }>;

export default async function AdminPayoutsPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const { msg, err } = await searchParams;
  const { balances, payouts } = await getAdminPayouts();

  const pendingPayouts = payouts.filter((p) => p.status === "pending");
  const donePayouts = payouts.filter((p) => p.status !== "pending");
  const totalPending = pendingPayouts.reduce((s, p) => s + (Number(p.amount) || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-slate-900">التحويلات واستحقاقات المدرسين</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          رصيد كل مدرس = مجموع نصيبه من الطلبات المدفوعة − التحويلات المنفذة − طلبات التحويل المعلقة. المدرس يقدر يبعت طلب
          تحويل من صفحته، وأنت هنا تأكّد الطلب بعد ما تحوّل المبلغ فعلًا أو ترفضه فيرجع للرصيد. أو تقدر تسجّل تحويل مباشر
          لأي مدرس.
        </p>
      </div>

      {msg && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{err}</p>}

      {/* طلبات التحويل المعلقة */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-slate-900">
            ⏳ طلبات التحويل المعلقة{" "}
            {pendingPayouts.length > 0 && (
              <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-700">
                {pendingPayouts.length} طلب • {formatPrice(totalPending)}
              </span>
            )}
          </h3>
        </div>
        {pendingPayouts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            مفيش طلبات تحويل معلقة حاليًا.
          </div>
        ) : (
          <ul className="space-y-3">
            {pendingPayouts.map((p) => (
              <li key={p.id} className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900">{p.teacher_name ?? "مدرس"}</span>
                      <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-700">
                        قيد المراجعة ⏳
                      </span>
                    </div>
                    <div className="mt-1.5 text-lg font-black text-slate-900">{formatPrice(Number(p.amount))}</div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-500">
                      <span>
                        الطريقة: <b className="text-slate-700">{p.method ? paymentMethodLabels[p.method] ?? p.method : "—"}</b>
                      </span>
                      <span>اتطلب: {formatCairoDateTime(p.created_at)}</span>
                    </div>
                    {p.note && (
                      <div className="mt-2 max-w-xl whitespace-pre-wrap break-words rounded-xl border border-amber-100 bg-white px-3 py-2 text-xs font-semibold leading-6 text-slate-700">
                        <span className="mb-0.5 block text-[10px] font-extrabold text-slate-400">بيانات الاستلام من المدرس</span>
                        {p.note}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <form action={approvePayoutAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="payoutId" value={p.id} />
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-500">الرقم المرجعي للتحويل</label>
                        <input
                          name="reference"
                          placeholder="رقم عملية التحويل"
                          dir="ltr"
                          className="w-36 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-brand"
                        />
                      </div>
                      <ConfirmButton
                        message={`تأكيد إنك حوّلت ${Number(p.amount).toLocaleString("ar-EG")} ج.م للمدرس؟ هيتسجل كمدفوع ومش هيتشال.`}
                        pendingText="جاري التأكيد..."
                        className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        تأكيد التحويل ✅
                      </ConfirmButton>
                    </form>
                    <form action={rejectPayoutAction}>
                      <input type="hidden" name="payoutId" value={p.id} />
                      <ConfirmButton
                        message="رفض الطلب هيشيله ويرجّع المبلغ للرصيد المتاح للمدرس. متأكد؟"
                        pendingText="جاري الرفض..."
                        className="rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-extrabold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                      >
                        رفض الطلب
                      </ConfirmButton>
                    </form>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="mb-3 text-base font-black text-slate-900">أرصدة المدرسين</h3>
        {balances.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            لسه مفيش مدرسين معتمدين.
          </div>
        ) : (
          <ul className="space-y-3">
            {balances.map((b) => (
              <li key={b.teacher_id} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="font-extrabold text-slate-900">{b.full_name}</div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-500">
                      <span>
                        إجمالي الأرباح: <b className="text-slate-700">{formatPrice(b.total_earned)}</b>
                      </span>
                      <span>
                        اتحوّل: <b className="text-slate-700">{formatPrice(b.total_paid_out)}</b>
                      </span>
                      {b.pending_out > 0 && (
                        <span>
                          معلّق: <b className="text-amber-600">{formatPrice(b.pending_out)}</b>
                        </span>
                      )}
                      <span>
                        المتاح: <b className={b.balance > 0 ? "text-brand" : "text-slate-600"}>{formatPrice(b.balance)}</b>
                      </span>
                    </div>
                  </div>
                  <form action={recordPayoutAction} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="teacherId" value={b.teacher_id} />
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-500">المبلغ (ج.م)</label>
                      <input
                        name="amount"
                        type="number"
                        min={1}
                        step="0.01"
                        defaultValue={b.balance > 0 ? b.balance : ""}
                        required
                        dir="ltr"
                        className="w-28 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-500">الطريقة</label>
                      <select
                        name="method"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand focus:bg-white"
                      >
                        <option value="vodafone_cash">فودافون كاش</option>
                        <option value="instapay">إنستاباي</option>
                        <option value="bank_transfer">تحويل بنكي</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-500">الرقم المرجعي</label>
                      <input
                        name="reference"
                        placeholder="رقم العملية"
                        dir="ltr"
                        className="w-32 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand focus:bg-white"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-xl bg-brand px-4 py-2 text-xs font-extrabold text-white hover:bg-brand-dark"
                    >
                      تسجيل تحويل مباشر
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="mb-3 text-base font-black text-slate-900">سجل التحويلات المنفذة</h3>
        {donePayouts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            لسه مفيش تحويلات مسجلة.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-extrabold text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-right">المدرس</th>
                  <th className="px-4 py-3 text-right">المبلغ</th>
                  <th className="px-4 py-3 text-right">الطريقة</th>
                  <th className="px-4 py-3 text-right">المرجع / ملاحظات</th>
                  <th className="px-4 py-3 text-right">تاريخ التحويل</th>
                  <th className="px-4 py-3 text-right">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {donePayouts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-bold text-slate-800">{p.teacher_name ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-extrabold text-slate-900">
                      {formatPrice(Number(p.amount))}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {p.method ? paymentMethodLabels[p.method] ?? p.method : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      <div dir="ltr" className="text-right">
                        {p.reference ?? "—"}
                      </div>
                      {p.note && (
                        <div className="mt-0.5 max-w-[240px] truncate" title={p.note}>
                          {p.note}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {formatCairoDateTime(p.paid_at ?? p.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
                        {p.status === "paid" ? "تم التحويل ✅" : p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
