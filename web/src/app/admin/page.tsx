import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getAdminOverview } from "@/lib/dashboard-queries";

export default async function AdminOverviewPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/admin");
  if (session.profile.role !== "admin") redirect("/dashboard");
  const s = await getAdminOverview();

  const cards = [
    { label: "طلبات مستنية تأكيد الدفع", value: s.pendingOrders, icon: "🧾", href: "/admin/orders", cls: "border-amber-200 bg-amber-50 text-amber-800" },
    { label: "كورسات مستنية مراجعة", value: s.pendingCourses, icon: "⏳", href: "/admin/courses", cls: "border-violet-200 bg-violet-50 text-violet-800" },
    { label: "مدرسون مستنيين اعتماد", value: s.pendingTeachers, icon: "👨‍🏫", href: "/admin/teachers", cls: "border-sky-200 bg-sky-50 text-sky-800" },
    { label: "كورسات منشورة", value: s.publishedCourses, icon: "✅", href: "/admin/courses", cls: "border-emerald-200 bg-emerald-50 text-emerald-800" },
    { label: "الواجبات والتسليمات", value: "📋", icon: "📝", href: "/admin/assignments", cls: "border-indigo-200 bg-indigo-50 text-brand" },
    { label: "إعلانات الإدارة", value: "📢", icon: "📨", href: "/admin/announcements", cls: "border-rose-200 bg-rose-50 text-rose-700" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className={`card-hover rounded-2xl border p-5 ${c.cls}`}>
            <div className="flex items-center justify-between">
              <span className="text-2xl">{c.icon}</span>
              <span className="text-3xl font-black">{c.value}</span>
            </div>
            <div className="mt-2 text-sm font-extrabold">{c.label}</div>
            <div className="mt-1 text-[11px] font-bold opacity-70">اضغط للمراجعة ←</div>
          </Link>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-black text-slate-900">ملخص سريع</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-xs font-bold text-slate-500">زوار اليوم</div>
            <div className="mt-1 text-2xl font-black text-indigo-600">{s.todayVisits.toLocaleString("ar-EG")}</div>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500">إجمالي الزيارات</div>
            <div className="mt-1 text-2xl font-black text-slate-900">{s.totalVisits.toLocaleString("ar-EG")}</div>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500">المستفيدين (مشتركين)</div>
            <div className="mt-1 text-2xl font-black text-emerald-600">{s.beneficiaries.toLocaleString("ar-EG")}</div>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500">إجمالي الحسابات</div>
            <div className="mt-1 text-2xl font-black text-slate-900">{s.totalAccounts.toLocaleString("ar-EG")}</div>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500">إجمالي الطلبات</div>
            <div className="mt-1 text-2xl font-black text-slate-900">{s.totalOrders}</div>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500">طلبات مدفوعة ومؤكدة</div>
            <div className="mt-1 text-2xl font-black text-emerald-600">{s.paidOrders}</div>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500">نسبة العمولة الافتراضية</div>
            <div className="mt-1 text-2xl font-black text-brand">20%</div>
          </div>
        </div>
        <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-xs font-semibold leading-6 text-slate-500">
          نسبة العمولة بتتسجل على كل أوردر وقت الشراء، وتقدر تعدّلها لكل مدرس من صفحة «المدرسون». المستحقات بتظهر في صفحة «التحويلات».
        </p>
      </div>
    </div>
  );
}
