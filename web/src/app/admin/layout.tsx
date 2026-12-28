import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getAdminOverview } from "@/lib/dashboard-queries";

const nav = [
  { href: "/admin", label: "نظرة عامة", icon: "📊" },
  { href: "/admin/orders", label: "طلبات الشراء", icon: "🧾", badge: "pendingOrders" as const },
  { href: "/admin/courses", label: "مراجعة الكورسات", icon: "📚", badge: "pendingCourses" as const },
  { href: "/admin/teachers", label: "المدرسون", icon: "👨‍🏫", badge: "pendingTeachers" as const },
  { href: "/admin/assignments", label: "الواجبات والتسليمات", icon: "📋" },
  { href: "/admin/reports", label: "تقارير الدرجات", icon: "📈" },
  { href: "/admin/payouts", label: "التحويلات", icon: "💸" },
  { href: "/admin/coupons", label: "الكوبونات", icon: "🎟️" },
  { href: "/admin/announcements", label: "إعلانات الإدارة", icon: "📢" },
  { href: "/admin/settings", label: "بيانات الدفع", icon: "💳" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/admin");
  if (session.profile.role !== "admin") redirect("/dashboard");
  const overview = await getAdminOverview();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900">لوحة الإدارة</h1>
          <p className="mt-1 text-sm text-slate-500">راجع الإيصالات، اعتمد المدرسين والكورسات، وتابع التحويلات</p>
        </div>
        <Link href="/" className="text-xs font-bold text-slate-400 hover:text-brand">
          ← رجوع للموقع
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-2 shadow-sm lg:sticky lg:top-20">
          <nav
            aria-label="تنقل لوحة الإدارة"
            className="flex flex-row gap-1 overflow-x-auto overscroll-x-contain px-0.5 py-0.5 lg:flex-col lg:overflow-visible"
          >
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className="flex min-h-[44px] shrink-0 touch-manipulation items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-indigo-50 hover:text-brand"
              >
                <span>{n.icon}</span>
                <span className="flex-1">{n.label}</span>
                {n.badge && overview[n.badge] > 0 && (
                  <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-700">
                    {overview[n.badge]}
                  </span>
                )}
              </Link>
            ))}
          </nav>
          {session.isDemo && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[11px] font-semibold leading-5 text-amber-800">
              🧪 وضع تجريبي — البيانات للعرض فقط، والإجراءات بتتفعّل بعد ربط Supabase.
            </p>
          )}
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
