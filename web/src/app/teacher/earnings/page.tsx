import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getTeacherOverview } from "@/lib/dashboard-queries";
import { formatDateTime, formatPrice } from "@/lib/format";
import { paymentMethodLabels } from "@/lib/format";

export default async function TeacherEarningsPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login");
  const { earnings, payouts } = await getTeacherOverview(session.userId);

  const cards = [
    { label: "إجمالي الأرباح", value: Number(earnings.total_earned), cls: "text-emerald-600" },
    { label: "إجمالي اللي اتحوّل", value: Number(earnings.total_paid_out), cls: "text-slate-700" },
    { label: "الرصيد المتاح", value: Number(earnings.balance), cls: "text-brand" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-slate-900">الأرباح والتحويلات</h2>
        <p className="mt-1 text-sm text-slate-500">
          نصيبك من كل عملية بيع بيتضاف لرصيدك تلقائيًا أول ما الإدارة تأكد الدفع.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="text-xs font-bold text-slate-500">{c.label}</div>
            <div className={`mt-2 text-2xl font-black ${c.cls}`}>{formatPrice(c.value)}</div>
          </div>
        ))}
      </div>

      <p className="rounded-2xl border border-indigo-100 bg-indigo-50/60 px-5 py-4 text-xs font-semibold leading-6 text-indigo-900">
        💡 {Number(earnings.paid_orders)} طلب مدفوع. التحويلات بتتم دوريًا بعد ما تبلغ الحد الأدنى المتفق عليه، وبنسجل كل تحويل هنا بالرقم المرجعي.
        متأكد إن بيانات استلام الأرباح صح؟{" "}
        <a href="/teacher/profile" className="font-extrabold underline">
          راجع بياناتك
        </a>
      </p>

      <div>
        <h3 className="mb-3 text-base font-black text-slate-900">سجل التحويلات</h3>
        {payouts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            لسه مفيش تحويلات — أول ما رصيدك يتحوّل هتلاقي التفاصيل هنا.
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-extrabold text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-right">المبلغ</th>
                  <th className="px-4 py-3 text-right">الطريقة</th>
                  <th className="px-4 py-3 text-right">المرجع</th>
                  <th className="px-4 py-3 text-right">التاريخ</th>
                  <th className="px-4 py-3 text-right">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-extrabold text-slate-900">{formatPrice(Number(p.amount))}</td>
                    <td className="px-4 py-3 text-slate-600">{p.method ? paymentMethodLabels[p.method] ?? p.method : "—"}</td>
                    <td className="px-4 py-3 text-slate-500" dir="ltr">{p.reference ?? "—"}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(p.paid_at ?? p.created_at)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${p.status === "paid" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                        {p.status === "paid" ? "تم التحويل" : "قيد التنفيذ"}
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
