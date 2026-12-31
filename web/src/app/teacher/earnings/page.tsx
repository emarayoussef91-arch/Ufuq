import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/services/auth";
import { getTeacherEarningsData } from "@/lib/services/dashboard-queries";
import { formatCairoDateTime, formatPrice, paymentMethodLabels } from "@/lib/utils/format";
import { requestPayoutAction } from "@/app/teacher/actions";

type Search = Promise<{ msg?: string; err?: string; from?: string; to?: string; course?: string }>;

const methodOptions = [
  { value: "vodafone_cash", label: "فودافون كاش" },
  { value: "instapay", label: "إنستاباي" },
  { value: "bank_transfer", label: "تحويل بنكي" },
];

function payoutStatusLabel(status: string): string {
  if (status === "paid") return "تم التحويل ✅";
  if (status === "pending") return "قيد المراجعة ⏳";
  return status;
}

export default async function TeacherEarningsPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login");

  const data = await getTeacherEarningsData(session.userId, {
    from: sp.from ?? "",
    to: sp.to ?? "",
    course: sp.course ?? "",
  });
  const { summary, sales, by_course, monthly, payouts, filters, course_options, range_error } =
    data;

  const hasFilter = Boolean(filters.from || filters.to || filters.course);
  const maxBar = Math.max(1, ...monthly.map((m) => Math.max(m.sales, m.net)));
  const canRequest = summary.available_balance >= 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-uf-ink">💹 الأرباح والتحويلات</h2>
          <p className="mt-1 text-sm leading-6 text-uf-ink-3">
            أرباحك من الطلبات المدفوعة فقط (بعد تأكيد الإدارة) — العمولة بتتخصم تلقائيًا حسب نسبة كل
            كورس، والرصيد المتاح = صافي الأرباح − التحويلات المنفذة − طلبات التحويل المعلقة.
          </p>
        </div>
        <Link
          href="/teacher"
          className="rounded-xl border border-uf-border bg-uf-surface px-4 py-2 text-xs font-extrabold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
        >
          ← لوحة المدرس
        </Link>
      </div>

      {sp.msg && (
        <p className="rounded-xl bg-uf-teal-soft px-4 py-3 text-sm font-semibold text-uf-teal-ink">
          {sp.msg}
        </p>
      )}
      {sp.err && (
        <p className="rounded-xl bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger">
          {sp.err}
        </p>
      )}
      {range_error && (
        <p className="rounded-xl border border-uf-warning/25 bg-uf-warning-soft px-4 py-3 text-xs font-bold text-uf-warning">
          ⚠️ {range_error} — بنعرضلك كل الفترات لحد ما تصلّح التاريخ.
        </p>
      )}

      {/* بطاقات الملخص (كل الفترات) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
          <div className="text-xs font-bold text-uf-ink-3">إجمالي المبيعات المدفوعة</div>
          <div className="mt-2 text-2xl font-black text-uf-ink">
            {formatPrice(summary.total_sales)}
          </div>
          <div className="mt-1 text-[11px] font-semibold text-uf-ink-3">
            {summary.paid_orders_count} طلب مدفوع
          </div>
        </div>
        <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
          <div className="text-xs font-bold text-uf-ink-3">عمولة المنصة</div>
          <div className="mt-2 text-2xl font-black text-uf-danger">
            {formatPrice(summary.total_commission)}
          </div>
          <div className="mt-1 text-[11px] font-semibold text-uf-ink-3">
            بتتخصم تلقائيًا من كل عملية بيع
          </div>
        </div>
        <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
          <div className="text-xs font-bold text-uf-ink-3">صافي أرباحك</div>
          <div className="mt-2 text-2xl font-black text-uf-teal-ink">
            {formatPrice(summary.net_earnings)}
          </div>
          <div className="mt-1 text-[11px] font-semibold text-uf-ink-3">
            نصيبك من كل الطلبات المدفوعة
          </div>
        </div>
        <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
          <div className="text-xs font-bold text-uf-ink-3">التحويلات المنفذة</div>
          <div className="mt-2 text-2xl font-black text-uf-ink-2">
            {formatPrice(summary.paid_payouts)}
          </div>
          <div className="mt-1 text-[11px] font-semibold text-uf-ink-3">مبالغ اتحوّلت ليك فعلًا</div>
        </div>
        <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
          <div className="text-xs font-bold text-uf-ink-3">طلبات تحويل معلقة</div>
          <div className="mt-2 text-2xl font-black text-uf-warning">
            {formatPrice(summary.pending_payouts)}
          </div>
          <div className="mt-1 text-[11px] font-semibold text-uf-ink-3">مستنية تأكيد الإدارة</div>
        </div>
        <div className="rounded-uf-xl border border-uf-brand/30 bg-gradient-to-br from-uf-brand-soft to-uf-surface p-5">
          <div className="text-xs font-bold text-uf-brand-ink">الرصيد المتاح للتحويل</div>
          <div className="mt-2 text-2xl font-black text-uf-brand-ink">
            {formatPrice(summary.available_balance)}
          </div>
          <div className="mt-1 text-[11px] font-semibold text-uf-ink-3">
            تقدر تطلب تحويله من الفورم تحت
          </div>
        </div>
      </div>

      {/* فلتر التاريخ + الكورس (توقيت القاهرة) */}
      <form
        method="get"
        className="grid gap-3 rounded-uf-xl border border-uf-border bg-uf-surface p-5 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
      >
        <div>
          <label className="mb-1 block text-xs font-bold text-uf-ink-2">من تاريخ</label>
          <input
            type="date"
            name="from"
            defaultValue={filters.from}
            dir="ltr"
            className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-uf-ink-2">إلى تاريخ</label>
          <input
            type="date"
            name="to"
            defaultValue={filters.to}
            dir="ltr"
            className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
          />
        </div>
        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-bold text-uf-ink-2">الكورس</label>
          <select
            name="course"
            defaultValue={filters.course}
            className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
          >
            <option value="">كل الكورسات</option>
            {course_options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="rounded-xl bg-uf-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover"
          >
            تطبيق الفلتر
          </button>
          {hasFilter && (
            <Link
              href="/teacher/earnings"
              className="rounded-xl border border-uf-border px-4 py-2.5 text-xs font-extrabold text-uf-ink-3 hover:border-uf-brand hover:text-uf-brand-ink"
            >
              مسح
            </Link>
          )}
        </div>
        <p className="text-[11px] font-semibold leading-5 text-uf-ink-3 sm:col-span-2 lg:col-span-5">
          🕒 التواريخ بتوقيت القاهرة (Africa/Cairo)، والتاريخين شاملين. الفلتر بيأثر على سجل
          المبيعات والأرباح لكل كورس والرسم الشهري، لكن بطاقات الملخص فوق دايمًا بتعرض إجمالي كل
          الفترات.
        </p>
      </form>

      {/* الرسم الشهري */}
      <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-uf-ink">📊 الأرباح الشهرية</h3>
          <div className="flex items-center gap-4 text-[11px] font-bold text-uf-ink-3">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded bg-uf-brand/35" /> المبيعات
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded bg-uf-teal" /> صافي أرباحك
            </span>
          </div>
        </div>
        {monthly.length === 0 ? (
          <p className="mt-4 rounded-xl bg-uf-surface-muted px-4 py-6 text-center text-sm text-uf-ink-3">
            مفيش بيانات شهرية في الفترة دي.
          </p>
        ) : (
          <>
            <div
              className="mt-5 flex items-end gap-2 overflow-x-auto pb-2"
              style={{ minHeight: 190 }}
            >
              {monthly.map((m, idx) => {
                const salesH = Math.round((m.sales / maxBar) * 120);
                const netH = Math.round((m.net / maxBar) * 120);
                return (
                  <div
                    key={m.month}
                    className="group flex min-w-[52px] flex-1 flex-col items-center gap-1.5"
                  >
                    <div
                      className="text-[10px] font-extrabold text-uf-ink-3 transition-colors group-hover:text-uf-teal-ink"
                      dir="ltr"
                    >
                      {m.net > 0 ? formatPrice(m.net) : ""}
                    </div>
                    <div
                      className="flex h-[124px] items-end gap-1"
                      title={`${m.label}: مبيعات ${m.sales} — عمولة ${m.commission} — صافي ${m.net} (${m.orders} طلب)`}
                    >
                      <div
                        className={`uf-bar-grow w-4 rounded-t-md transition-[filter,transform] duration-200 group-hover:brightness-110 sm:w-5 ${m.sales > 0 ? "bg-uf-brand/40" : "bg-uf-surface-muted"}`}
                        style={{ height: Math.max(2, salesH), animationDelay: `${idx * 45}ms` }}
                      />
                      <div
                        className={`uf-bar-grow w-4 rounded-t-md transition-[filter,transform] duration-200 group-hover:brightness-110 sm:w-5 ${m.net > 0 ? "bg-uf-teal shadow-[0_0_14px_-4px_rgba(94,221,210,0.55)]" : "bg-uf-surface-muted"}`}
                        style={{ height: Math.max(2, netH), animationDelay: `${idx * 45 + 60}ms` }}
                      />
                    </div>
                    <div className="text-[10px] font-bold text-uf-ink-3">{m.label}</div>
                    <div className="text-[10px] font-semibold text-uf-ink-3">{m.orders} طلب</div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* طلب تحويل */}
        <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 lg:col-span-2">
          <h3 className="text-base font-black text-uf-ink">💸 طلب تحويل من الرصيد</h3>
          <p className="mt-1 text-xs font-semibold leading-6 text-uf-ink-3">
            اطلب تحويل المبلغ اللي تحبه من رصيدك المتاح، والإدارة هتراجع الطلب وتحوّل المبلغ وتأكده.
            المبلغ المطلوب بيتخصم من الرصيد المتاح فورًا لحد ما يتم التحويل أو يتم رفض الطلب.
          </p>

          {canRequest ? (
            <form action={requestPayoutAction} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                    المبلغ (ج.م) *
                  </label>
                  <input
                    name="amount"
                    type="number"
                    min={1}
                    step="0.01"
                    max={summary.available_balance}
                    defaultValue={summary.available_balance}
                    required
                    dir="ltr"
                    className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
                  />
                  <p className="mt-1 text-[11px] font-semibold text-uf-ink-3">
                    المتاح: {formatPrice(summary.available_balance)}
                  </p>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                    طريقة الاستلام *
                  </label>
                  <select
                    name="method"
                    required
                    defaultValue=""
                    className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
                  >
                    <option value="" disabled>
                      اختار الطريقة
                    </option>
                    {methodOptions.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                  بيانات الاستلام *
                </label>
                <textarea
                  name="details"
                  rows={2}
                  maxLength={500}
                  required
                  placeholder="مثال: 01012345678 — فودافون كاش باسم محمد / رقم الحساب البنكي أو IBAN"
                  className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm leading-6 outline-none focus:border-uf-brand focus:bg-uf-surface"
                />
                <p className="mt-1 text-[11px] font-semibold text-uf-ink-3">
                  اكتب الرقم واسم صاحب الحساب بدقة عشان التحويل يوصلك من غير تأخير.
                </p>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-uf-brand px-5 py-2.5 text-sm font-extrabold text-white shadow-uf-xs transition hover:bg-uf-brand-hover"
              >
                إرسال طلب التحويل
              </button>
            </form>
          ) : (
            <p className="mt-4 rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-4 text-xs font-semibold leading-6 text-uf-ink-3">
              💡 مفيش رصيد متاح للتحويل حاليًا (الحد الأدنى 1 جنيه). أول ما يزيد رصيدك من مبيعات
              جديدة هتقدر تطلب تحويل من هنا.
            </p>
          )}

          <p className="mt-4 rounded-xl border border-uf-brand/25 bg-uf-brand-soft/60 px-4 py-3 text-[11px] font-semibold leading-6 text-uf-brand-ink">
            بيانات استلام الأرباح في{" "}
            <Link href="/teacher/profile" className="font-extrabold underline">
              ملفك الشخصي
            </Link>{" "}
            — خلّيها محدثة.
          </p>
        </div>

        {/* الأرباح لكل كورس */}
        <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 lg:col-span-3">
          <h3 className="text-base font-black text-uf-ink">📚 الأرباح حسب الكورس</h3>
          <p className="mt-1 text-xs font-semibold text-uf-ink-3">
            خلال الفترة المختارة في الفلتر.
          </p>
          {by_course.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-uf-border bg-uf-surface-muted/60 p-6 text-center text-sm text-uf-ink-3">
              مفيش مبيعات مدفوعة في الفترة دي.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-uf-surface-muted text-xs font-extrabold text-uf-ink-3">
                  <tr>
                    <th className="px-3 py-2.5 text-right">الكورس</th>
                    <th className="px-3 py-2.5 text-right">عدد المبيعات</th>
                    <th className="px-3 py-2.5 text-right">إجمالي المبيعات</th>
                    <th className="px-3 py-2.5 text-right">العمولة</th>
                    <th className="px-3 py-2.5 text-right">صافي أرباحك</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-uf-border">
                  {by_course.map((c) => (
                    <tr key={c.course_id}>
                      <td className="px-3 py-3 font-extrabold text-uf-ink">{c.title}</td>
                      <td className="px-3 py-3 text-uf-ink-2">{c.sales_count}</td>
                      <td className="px-3 py-3 text-uf-ink-2">{formatPrice(c.total_sales)}</td>
                      <td className="px-3 py-3 text-uf-danger">{formatPrice(c.commission)}</td>
                      <td className="px-3 py-3 font-extrabold text-uf-teal-ink">
                        {formatPrice(c.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-uf-surface-muted/70 text-xs font-extrabold text-uf-ink-2">
                  <tr>
                    <td className="px-3 py-2.5">الإجمالي</td>
                    <td className="px-3 py-2.5">
                      {by_course.reduce((s, c) => s + c.sales_count, 0)}
                    </td>
                    <td className="px-3 py-2.5">
                      {formatPrice(by_course.reduce((s, c) => s + c.total_sales, 0))}
                    </td>
                    <td className="px-3 py-2.5 text-uf-danger">
                      {formatPrice(by_course.reduce((s, c) => s + c.commission, 0))}
                    </td>
                    <td className="px-3 py-2.5 text-uf-teal-ink">
                      {formatPrice(by_course.reduce((s, c) => s + c.net, 0))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* سجل المبيعات */}
      <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-uf-ink">🧾 سجل المبيعات المدفوعة</h3>
          <span className="text-[11px] font-semibold text-uf-ink-3">
            {hasFilter ? "حسب الفلتر المختار" : "آخر 200 عملية"} — بتوقيت القاهرة
          </span>
        </div>
        {sales.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-uf-border bg-uf-surface-muted/60 p-6 text-center text-sm text-uf-ink-3">
            {hasFilter
              ? "مفيش مبيعات مدفوعة مطابقة للفلتر — جرّب تغيّر التاريخ أو الكورس."
              : "لسه مفيش مبيعات مدفوعة — أول ما طالب يشتري كورس من كورساتك وتتأكد الدفعة هتلاقيها هنا."}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-uf-surface-muted text-xs font-extrabold text-uf-ink-3">
                <tr>
                  <th className="px-3 py-2.5 text-right">التاريخ</th>
                  <th className="px-3 py-2.5 text-right">الكورس</th>
                  <th className="px-3 py-2.5 text-right">السعر</th>
                  <th className="px-3 py-2.5 text-right">عمولة المنصة</th>
                  <th className="px-3 py-2.5 text-right">صافي أرباحك</th>
                  <th className="px-3 py-2.5 text-right">طريقة الدفع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-uf-border">
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-uf-ink-3">
                      {formatCairoDateTime(s.created_at)}
                    </td>
                    <td className="px-3 py-3 font-bold text-uf-ink">{s.course_title}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-uf-ink-2">
                      {formatPrice(s.amount)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-uf-danger">
                      − {formatPrice(s.platform_fee)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-extrabold text-uf-teal-ink">
                      {formatPrice(s.teacher_share)}
                    </td>
                    <td className="px-3 py-3 text-xs text-uf-ink-3">
                      {paymentMethodLabels[s.payment_method] ?? s.payment_method ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* سجل طلبات التحويل */}
      <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-uf-ink">🏦 سجل التحويلات وطلبات السحب</h3>
          <span className="text-[11px] font-semibold text-uf-ink-3">{payouts.length} عملية</span>
        </div>
        {payouts.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-uf-border bg-uf-surface-muted/60 p-6 text-center text-sm text-uf-ink-3">
            لسه مفيش تحويلات — أول ما تبعت طلب تحويل أو الإدارة تحوّل ليك هتلاقي التفاصيل هنا.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-uf-surface-muted text-xs font-extrabold text-uf-ink-3">
                <tr>
                  <th className="px-3 py-2.5 text-right">المبلغ</th>
                  <th className="px-3 py-2.5 text-right">الطريقة</th>
                  <th className="px-3 py-2.5 text-right">البيانات / المرجع</th>
                  <th className="px-3 py-2.5 text-right">تاريخ الطلب</th>
                  <th className="px-3 py-2.5 text-right">تاريخ التحويل</th>
                  <th className="px-3 py-2.5 text-right">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-uf-border">
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap px-3 py-3 font-extrabold text-uf-ink">
                      {formatPrice(Number(p.amount))}
                    </td>
                    <td className="px-3 py-3 text-uf-ink-2">
                      {p.method ? (paymentMethodLabels[p.method] ?? p.method) : "—"}
                    </td>
                    <td className="px-3 py-3 text-xs text-uf-ink-3">
                      <div dir="ltr" className="text-right">
                        {p.reference ?? "—"}
                      </div>
                      {p.note && (
                        <div className="mt-0.5 max-w-[220px] truncate" title={p.note}>
                          {p.note}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-uf-ink-3">
                      {formatCairoDateTime(p.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-uf-ink-3">
                      {p.paid_at ? formatCairoDateTime(p.paid_at) : "—"}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`whitespace-nowrap rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                          p.status === "paid"
                            ? "bg-uf-teal-soft text-uf-teal-ink"
                            : "bg-uf-gold-soft text-uf-warning"
                        }`}
                      >
                        {payoutStatusLabel(p.status)}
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
