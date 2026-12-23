import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getStudentDashboard } from "@/lib/dashboard-queries";
import { formatPendingOrdersCount, formatPrice, gradientFor } from "@/lib/format";

export default async function DashboardPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/dashboard");

  const { enrollments, orders, progress } = await getStudentDashboard(session.userId);
  const pendingOrders = orders.filter((o) => o.status === "pending");

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-900">كورساتي</h1>
          <p className="mt-2 text-sm text-slate-500">أهلاً بيك {session.profile.full_name} 👋 — كمّل من حيث وقفت</p>
        </div>
        <Link href="/courses" className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
          + اشترِ كورس جديد
        </Link>
      </div>

      {pendingOrders.length > 0 && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
          <div className="text-sm font-bold text-amber-900">
            ⏳ عندك {formatPendingOrdersCount(pendingOrders.length)} — هنفعّل الكورس بعد مراجعة الإيصال وتأكيد الدفع.
          </div>
          <Link href="/orders" className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-amber-600">
            متابعة طلباتي
          </Link>
        </div>
      )}

      {session.profile.role === "student" && (
        <div className="mb-6 flex flex-wrap gap-2">
          <Link href="/orders" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:border-brand hover:text-brand">
            🧾 طلباتي ({orders.length})
          </Link>
          <Link href="/profile" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:border-brand hover:text-brand">
            👤 بيانات حسابي
          </Link>
        </div>
      )}

      {enrollments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="text-4xl">📚</div>
          <h2 className="mt-3 text-lg font-extrabold text-slate-900">لسه مشترك في أي كورس</h2>
          <p className="mt-1 text-sm text-slate-500">تصفّح الكورسات وابدأ أول رحلة تعلم ليك</p>
          <Link href="/courses" className="mt-5 inline-block rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
            تصفّح الكورسات
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {enrollments.map((enr) => {
            const c = enr.course;
            if (!c) return null;
            const gradient = gradientFor(c.id + c.title);
            const pr = progress[c.id] ?? { total: 0, completed: 0, percent: 0 };
            return (
              <div key={enr.id} className="card-hover flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <Link href={`/learn/${c.id}`} className="block">
                  <div className={`flex h-32 items-center justify-center bg-gradient-to-br ${gradient}`}>
                    {c.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.thumbnail_url} alt={c.title} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-4xl font-black text-white/25">{c.title.slice(0, 1)}</span>
                    )}
                  </div>
                  <div className="px-5 pt-5">
                    <h3 className="line-clamp-2 font-extrabold leading-7 text-slate-900">{c.title}</h3>
                    <div className="mt-1 text-[11px] font-semibold text-slate-400">
                      {c.price ? formatPrice(Number(c.price)) : "مجاني"}
                    </div>
                  </div>
                </Link>

                <div className="mt-3 flex-1 px-5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span>تقدمك في الكورس</span>
                    <span className="text-brand">
                      {pr.total > 0 ? `${pr.completed} من ${pr.total} درس • ${pr.percent}%` : "لسه مفيش دروس"}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-brand to-violet-500 transition-all"
                      style={{ width: `${pr.percent}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 px-5 py-3">
                  <Link href={`/learn/${c.id}`} className="text-xs font-extrabold text-brand hover:underline">
                    {pr.completed > 0 || pr.percent > 0 ? "كمّل التعلم ←" : "ابدأ التعلم ←"}
                  </Link>
                  <Link
                    href={`/learn/${c.id}/progress`}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-extrabold text-slate-600 transition hover:border-brand hover:text-brand"
                  >
                    📊 تقدمي ودرجاتي
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
