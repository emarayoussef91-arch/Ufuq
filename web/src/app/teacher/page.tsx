import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getTeacherOverview } from "@/lib/dashboard-queries";
import { courseStatusLabels, formatDate, formatPrice } from "@/lib/format";
import AnimatedCounter from "@/components/AnimatedCounter";

type Search = Promise<{ msg?: string; err?: string }>;

export default async function TeacherOverviewPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login");
  const { msg, err } = await searchParams;
  const { courses, earnings } = await getTeacherOverview(session.userId);

  const published = courses.filter((c) => c.status === "published").length;
  const pending = courses.filter((c) => c.status === "pending_review").length;
  const drafts = courses.filter((c) => c.status === "draft" || c.status === "rejected").length;

  const cards = [
    { label: "كل الكورسات", value: courses.length, icon: "📚", cls: "text-uf-ink" },
    { label: "منشور", value: published, icon: "✅", cls: "text-uf-teal-ink" },
    { label: "قيد المراجعة", value: pending, icon: "⏳", cls: "text-uf-warning" },
    { label: "مسودات", value: drafts, icon: "✏️", cls: "text-uf-ink-2" },
  ];

  return (
    <div className="space-y-6">
      {msg && <p className="rounded-xl bg-uf-teal-soft px-4 py-3 text-sm font-semibold text-uf-teal-ink">{msg}</p>}
      {err && <p className="rounded-xl bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger">{err}</p>}

      <div className="uf-stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="uf-card-glow rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs">
            <div className="text-2xl">{c.icon}</div>
            <div className={`mt-2 text-2xl font-black ${c.cls}`}>
              <AnimatedCounter value={c.value} />
            </div>
            <div className="mt-0.5 text-xs font-bold text-uf-ink-3">{c.label}</div>
          </div>
        ))}
      </div>

      <div className="rounded-uf-xl border border-uf-brand/25 bg-gradient-to-l from-uf-brand-soft to-uf-brand-soft p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-uf-brand-ink">الرصيد المتاح للتحويل</div>
            <div className="mt-1 text-2xl font-black text-uf-brand-ink">{formatPrice(Number(earnings.balance))}</div>
            <div className="mt-0.5 text-[11px] font-semibold text-uf-ink-3">
              إجمالي مبيعاتك: {Number(earnings.paid_orders)} طلب مدفوع — نصيبك {formatPrice(Number(earnings.total_earned))}
            </div>
          </div>
          <Link href="/teacher/earnings" className="rounded-xl bg-uf-surface px-4 py-2.5 text-xs font-extrabold text-uf-brand-ink shadow-uf-xs hover:bg-uf-brand-soft">
            تفاصيل الأرباح ←
          </Link>
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-black text-uf-ink">كورساتي</h2>
          <Link href="/teacher/courses/new" className="rounded-xl bg-uf-brand px-4 py-2 text-xs font-extrabold text-white hover:bg-uf-brand-hover">
            + كورس جديد
          </Link>
        </div>

        {courses.length === 0 ? (
          <div className="rounded-uf-xl border border-dashed border-uf-border bg-uf-surface p-10 text-center">
            <div className="text-4xl">📚</div>
            <h3 className="mt-3 text-base font-extrabold text-uf-ink">لسه مضفتش كورسات</h3>
            <p className="mt-1 text-sm text-uf-ink-3">ابدأ بإنشاء أول كورس، ضيف أقسام ودروس، وابعته للمراجعة.</p>
            <Link href="/teacher/courses/new" className="mt-4 inline-block rounded-xl bg-uf-brand px-5 py-2.5 text-sm font-bold text-white hover:bg-uf-brand-hover">
              إنشاء كورس
            </Link>
          </div>
        ) : (
          <ul className="uf-stagger space-y-3">
            {courses.map((c) => {
              const st = courseStatusLabels[c.status] ?? courseStatusLabels.draft;
              return (
                <li key={c.id} className="uf-card-glow flex flex-wrap items-center justify-between gap-3 rounded-uf-xl border border-uf-border bg-uf-surface p-4 shadow-uf-xs">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-uf-ink">{c.title}</span>
                      <span className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${st.cls}`}>{st.label}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-uf-ink-3">
                      <span>{formatPrice(Number(c.price))}</span>
                      <span>•</span>
                      <span>{formatDate(c.created_at)}</span>
                      {c.status === "rejected" && c.rejection_reason && (
                        <span className="text-uf-danger">• سبب الرفض: {c.rejection_reason}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/teacher/courses/${c.id}/students`}
                      className="rounded-xl border border-uf-brand/25 bg-uf-brand-soft px-3.5 py-2 text-xs font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
                    >
                      👥 متابعة الطلبة
                    </Link>
                    <Link href={`/teacher/courses/${c.id}`} className="rounded-xl border border-uf-border px-4 py-2 text-xs font-bold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink">
                      إدارة الكورس ←
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
