import { connection } from "next/server";
import { getAdminPayouts } from "@/lib/dashboard-queries";
import { formatDateTime, formatPrice, paymentMethodLabels } from "@/lib/format";
import { recordPayoutAction } from "@/app/admin/actions";

type Search = Promise<{ msg?: string; err?: string }>;

export default async function AdminPayoutsPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const { msg, err } = await searchParams;
  const { balances, payouts } = await getAdminPayouts();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-slate-900">التحويلات واستحقاقات المدرسين</h2>
        <p className="mt-1 text-sm text-slate-500">
          رصيد كل مدرس = مجموع نصيبه من الطلبات المدفوعة − التحويلات السابقة. حوّل المبلغ وسجّله هنا بالرقم المرجعي.
        </p>
      </div>

      {msg && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{err}</p>}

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
                      <span>إجمالي الأرباح: <b className="text-slate-700">{formatPrice(b.total_earned)}</b></span>
                      <span>اتحوّل: <b className="text-slate-700">{formatPrice(b.total_paid_out)}</b></span>
                      <span>المتاح: <b className="text-brand">{formatPrice(b.balance)}</b></span>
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
                      <select name="method" className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand focus:bg-white">
                        <option value="vodafone_cash">فودافون كاش</option>
                        <option value="instapay">إنستاباي</option>
                        <option value="bank_transfer">تحويل بنكي</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-500">الرقم المرجعي</label>
                      <input name="reference" placeholder="رقم العملية" dir="ltr" className="w-32 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand focus:bg-white" />
                    </div>
                    <button type="submit" className="rounded-xl bg-brand px-4 py-2 text-xs font-extrabold text-white hover:bg-brand-dark">
                      تسجيل تحويل
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="mb-3 text-base font-black text-slate-900">سجل التحويلات</h3>
        {payouts.length === 0 ? (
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
                  <th className="px-4 py-3 text-right">المرجع</th>
                  <th className="px-4 py-3 text-right">التاريخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-bold text-slate-800">{p.teacher_name ?? "—"}</td>
                    <td className="px-4 py-3 font-extrabold text-slate-900">{formatPrice(Number(p.amount))}</td>
                    <td className="px-4 py-3 text-slate-600">{p.method ? paymentMethodLabels[p.method] ?? p.method : "—"}</td>
                    <td className="px-4 py-3 text-slate-500" dir="ltr">{p.reference ?? "—"}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(p.paid_at ?? p.created_at)}</td>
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
