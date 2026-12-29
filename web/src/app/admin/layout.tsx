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
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <nav aria-label="مسار التصفح" className="flex items-center gap-2 text-xs font-semibold text-[#a9b8d0]">
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">لوحة الإدارة</span>
          </nav>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-[clamp(1.7rem,3.6vw,2.4rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
                لوحة الإدارة
              </h1>
              <p className="mt-2 text-sm font-medium text-[#b6c5db]">راجع الإيصالات، اعتمد المدرسين والكورسات، وتابع التحويلات.</p>
            </div>
            <Link
              href="/"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-white/[0.07] px-4 text-xs font-extrabold text-[#dbe6fa] backdrop-blur transition-colors hover:border-white/40 hover:bg-white/[0.14] hover:text-white"
            >
              ← رجوع للموقع
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
          <aside className="h-fit rounded-uf-xl border border-uf-border bg-uf-surface p-2 shadow-uf-xs lg:sticky lg:top-20">
            <nav
              aria-label="تنقل لوحة الإدارة"
              className="flex flex-row gap-1 overflow-x-auto overscroll-x-contain px-0.5 py-0.5 lg:flex-col lg:overflow-visible"
            >
              {nav.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  className="flex min-h-[44px] shrink-0 touch-manipulation items-center gap-2.5 whitespace-nowrap rounded-[11px] px-3 py-2.5 text-sm font-bold text-uf-ink-2 transition-colors duration-200 hover:bg-uf-brand-soft hover:text-uf-brand-ink"
                >
                  <span>{n.icon}</span>
                  <span className="flex-1">{n.label}</span>
                  {n.badge && overview[n.badge] > 0 && (
                    <span className="rounded-full bg-uf-gold-soft px-2 py-0.5 text-[11px] font-extrabold text-uf-warning">
                      {overview[n.badge]}
                    </span>
                  )}
                </Link>
              ))}
            </nav>
            {session.isDemo && (
              <p className="mt-3 rounded-[11px] bg-uf-warning-soft px-3 py-2.5 text-[11px] font-semibold leading-5 text-uf-warning">
                🧪 وضع تجريبي — البيانات للعرض فقط، والإجراءات بتتفعّل بعد ربط Supabase.
              </p>
            )}
          </aside>
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </div>
  );
}
