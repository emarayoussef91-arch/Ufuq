import { connection } from "next/server";
import { getAdminCoupons, getAdminCourses } from "@/lib/services/dashboard-queries";
import { formatDate, formatPrice } from "@/lib/utils/format";
import { createCouponAction, deleteCouponAction, toggleCouponAction } from "@/app/admin/actions";

type Search = Promise<{ msg?: string; err?: string }>;

export default async function AdminCouponsPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const { msg, err } = await searchParams;
  const [coupons, courses] = await Promise.all([getAdminCoupons(), getAdminCourses()]);
  const courseTitle = new Map(courses.map((c) => [c.id, c.title]));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-uf-ink">الكوبونات</h2>
        <p className="mt-1 text-sm text-uf-ink-3">
          اعمل أكواد خصم للطلبة — ممكن الكوبون يشتغل على كل الكورسات أو كورس محدد.
        </p>
      </div>

      {msg && (
        <p className="rounded-xl bg-uf-teal-soft px-4 py-3 text-sm font-semibold text-uf-teal-ink">
          {msg}
        </p>
      )}
      {err && (
        <p className="rounded-xl bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger">
          {err}
        </p>
      )}

      <form
        action={createCouponAction}
        className="rounded-uf-xl border border-uf-border bg-uf-surface p-5"
      >
        <h3 className="text-base font-black text-uf-ink">إنشاء كوبون جديد</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-uf-ink-2">الكود *</label>
            <input
              name="code"
              required
              placeholder="UFUQ10"
              dir="ltr"
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm uppercase outline-none focus:border-uf-brand focus:bg-uf-surface"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-uf-ink-2">نسبة الخصم % *</label>
            <input
              name="discountPercent"
              required
              type="number"
              min={1}
              max={100}
              step="0.5"
              placeholder="10"
              dir="ltr"
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-uf-ink-2">الكورس (اختياري)</label>
            <select
              name="courseId"
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
            >
              <option value="">كل الكورسات</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-uf-ink-2">
              حد الاستخدام (اختياري)
            </label>
            <input
              name="maxUses"
              type="number"
              min={1}
              placeholder="مثال: 100"
              dir="ltr"
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-uf-ink-2">
              تاريخ الانتهاء (اختياري)
            </label>
            <input
              name="expiresAt"
              type="datetime-local"
              dir="ltr"
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="rounded-xl bg-uf-brand px-6 py-2.5 text-sm font-extrabold text-white hover:bg-uf-brand-hover"
            >
              إنشاء الكوبون
            </button>
          </div>
        </div>
      </form>

      <div>
        <h3 className="mb-3 text-base font-black text-uf-ink">الكوبونات الحالية</h3>
        {coupons.length === 0 ? (
          <div className="rounded-uf-xl border border-dashed border-uf-border bg-uf-surface p-8 text-center text-sm text-uf-ink-3">
            لسه مفيش كوبونات — اعمل أول كوبون من الفورم فوق.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-uf-xl border border-uf-border bg-uf-surface">
            <table className="w-full text-sm">
              <thead className="bg-uf-surface-muted text-xs font-extrabold text-uf-ink-3">
                <tr>
                  <th className="px-4 py-3 text-right">الكود</th>
                  <th className="px-4 py-3 text-right">الخصم</th>
                  <th className="px-4 py-3 text-right">الكورس</th>
                  <th className="px-4 py-3 text-right">الاستخدام</th>
                  <th className="px-4 py-3 text-right">الانتهاء</th>
                  <th className="px-4 py-3 text-right">الحالة</th>
                  <th className="px-4 py-3 text-right">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-uf-border">
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-black text-uf-ink" dir="ltr">
                      {c.code}
                    </td>
                    <td className="px-4 py-3 font-bold text-uf-ink-2">
                      {Number(c.discount_percent)}%
                    </td>
                    <td className="px-4 py-3 text-xs text-uf-ink-3">
                      {c.course_id ? (courseTitle.get(c.course_id) ?? "كورس") : "كل الكورسات"}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-uf-ink-3">
                      {c.used_count}
                      {c.max_uses ? ` / ${c.max_uses}` : ""}
                    </td>
                    <td className="px-4 py-3 text-xs text-uf-ink-3">
                      {c.expires_at ? formatDate(c.expires_at) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${c.is_active ? "bg-uf-teal-soft text-uf-teal-ink" : "bg-uf-surface-muted text-uf-ink-3"}`}
                      >
                        {c.is_active ? "نشط" : "معطّل"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <form action={toggleCouponAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="active" value={c.is_active ? "0" : "1"} />
                          <button
                            type="submit"
                            className="text-xs font-bold text-uf-brand-ink hover:underline"
                          >
                            {c.is_active ? "تعطيل" : "تفعيل"}
                          </button>
                        </form>
                        <form action={deleteCouponAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <button
                            type="submit"
                            className="text-xs font-bold text-uf-danger hover:underline"
                          >
                            حذف
                          </button>
                        </form>
                      </div>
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
