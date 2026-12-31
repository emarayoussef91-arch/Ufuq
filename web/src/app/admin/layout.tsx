import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getAdminOverview } from "@/lib/services/dashboard-queries";
import SidebarNav, { type SidebarNavItem } from "@/components/layout/SidebarNav";

type AdminBadgeKey = "pendingOrders" | "pendingCourses" | "pendingTeachers";

const nav: Array<Omit<SidebarNavItem, "badge"> & { badgeKey?: AdminBadgeKey }> = [
  { href: "/admin", label: "نظرة عامة", icon: "layout", exact: true },
  { href: "/admin/orders", label: "طلبات الشراء", icon: "walletCard", badgeKey: "pendingOrders" },
  {
    href: "/admin/courses",
    label: "مراجعة الكورسات",
    icon: "bookOpen",
    badgeKey: "pendingCourses",
  },
  { href: "/admin/teachers", label: "المدرسون", icon: "users", badgeKey: "pendingTeachers" },
  { href: "/admin/assignments", label: "الواجبات والتسليمات", icon: "clipboard" },
  { href: "/admin/reports", label: "تقارير الدرجات", icon: "chart" },
  { href: "/admin/payouts", label: "التحويلات", icon: "wallet" },
  { href: "/admin/coupons", label: "الكوبونات", icon: "ticket" },
  { href: "/admin/announcements", label: "إعلانات الإدارة", icon: "megaphone" },
  { href: "/admin/settings", label: "بيانات الدفع", icon: "settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/admin");
  if (session.profile.role !== "admin") redirect("/dashboard");
  const overview = await getAdminOverview();
  const navItems: SidebarNavItem[] = nav.map(({ badgeKey, ...item }) => ({
    ...item,
    badge: badgeKey ? overview[badgeKey] : undefined,
  }));

  return (
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <nav
            aria-label="مسار التصفح"
            className="flex items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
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
              <p className="mt-2 text-sm font-medium text-[#b6c5db]">
                راجع الإيصالات، اعتمد المدرسين والكورسات، وتابع التحويلات.
              </p>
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
            <SidebarNav items={navItems} ariaLabel="تنقل لوحة الإدارة" />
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
