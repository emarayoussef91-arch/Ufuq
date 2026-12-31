import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getAdminOverview } from "@/lib/services/dashboard-queries";
import AnimatedCounter from "@/components/shared/AnimatedCounter";

export default async function AdminOverviewPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/admin");
  if (session.profile.role !== "admin") redirect("/dashboard");
  const s = await getAdminOverview();

  const cards = [
    {
      label: "طلبات مستنية تأكيد الدفع",
      value: s.pendingOrders,
      icon: "🧾",
      href: "/admin/orders",
      cls: "border-uf-warning/25 bg-uf-warning-soft text-uf-warning",
    },
    {
      label: "كورسات مستنية مراجعة",
      value: s.pendingCourses,
      icon: "⏳",
      href: "/admin/courses",
      cls: "border-uf-brand/25 bg-uf-brand-soft text-uf-brand-ink",
    },
    {
      label: "مدرسون مستنيين اعتماد",
      value: s.pendingTeachers,
      icon: "👨‍🏫",
      href: "/admin/teachers",
      cls: "border-uf-info/25 bg-uf-info-soft text-uf-info",
    },
    {
      label: "كورسات منشورة",
      value: s.publishedCourses,
      icon: "✅",
      href: "/admin/courses",
      cls: "border-uf-teal/30 bg-uf-teal-soft text-uf-teal-ink",
    },
    {
      label: "الواجبات والتسليمات",
      value: "📋",
      icon: "📝",
      href: "/admin/assignments",
      cls: "border-uf-brand/25 bg-uf-brand-soft text-uf-brand-ink",
    },
    {
      label: "إعلانات الإدارة",
      value: "📢",
      icon: "📨",
      href: "/admin/announcements",
      cls: "border-uf-danger/25 bg-uf-danger-soft text-uf-danger",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="uf-stagger grid gap-3 sm:grid-cols-2">
        {cards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className={`uf-card-glow rounded-uf-xl border p-5 ${c.cls}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-2xl">{c.icon}</span>
              <span className="text-3xl font-black">
                {typeof c.value === "number" ? <AnimatedCounter value={c.value} /> : c.value}
              </span>
            </div>
            <div className="mt-2 text-sm font-extrabold">{c.label}</div>
            <div className="mt-1 text-[11px] font-bold opacity-70">اضغط للمراجعة ←</div>
          </Link>
        ))}
      </div>

      <div className="uf-enter uf-enter-delay-2 rounded-uf-xl border border-uf-border bg-uf-surface p-6 shadow-uf-xs">
        <h2 className="text-lg font-black text-uf-ink">ملخص سريع</h2>
        <div className="uf-stagger mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-xs font-bold text-uf-ink-3">زوار اليوم</div>
            <div className="mt-1 text-2xl font-black text-uf-brand-ink">
              <AnimatedCounter value={s.todayVisits} locale="ar-EG" />
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-uf-ink-3">إجمالي الزيارات</div>
            <div className="mt-1 text-2xl font-black text-uf-ink">
              <AnimatedCounter value={s.totalVisits} locale="ar-EG" />
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-uf-ink-3">المستفيدين (مشتركين)</div>
            <div className="mt-1 text-2xl font-black text-uf-teal-ink">
              <AnimatedCounter value={s.beneficiaries} locale="ar-EG" />
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-uf-ink-3">إجمالي الحسابات</div>
            <div className="mt-1 text-2xl font-black text-uf-ink">
              <AnimatedCounter value={s.totalAccounts} locale="ar-EG" />
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-uf-ink-3">إجمالي الطلبات</div>
            <div className="mt-1 text-2xl font-black text-uf-ink">
              <AnimatedCounter value={s.totalOrders} />
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-uf-ink-3">طلبات مدفوعة ومؤكدة</div>
            <div className="mt-1 text-2xl font-black text-uf-teal-ink">
              <AnimatedCounter value={s.paidOrders} />
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-uf-ink-3">نسبة العمولة الافتراضية</div>
            <div className="mt-1 text-2xl font-black text-uf-brand-ink">20%</div>
          </div>
        </div>
        <p className="mt-4 rounded-xl bg-uf-surface-muted px-4 py-3 text-xs font-semibold leading-6 text-uf-ink-3">
          نسبة العمولة بتتسجل على كل أوردر وقت الشراء، وتقدر تعدّلها لكل مدرس من صفحة «المدرسون».
          المستحقات بتظهر في صفحة «التحويلات».
        </p>
      </div>
    </div>
  );
}
