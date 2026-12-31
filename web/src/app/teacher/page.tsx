import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getTeacherOverview } from "@/lib/services/dashboard-queries";
import { courseStatusLabels, formatDate, formatPrice } from "@/lib/utils/format";
import AnimatedCounter from "@/components/shared/AnimatedCounter";
import CourseThumbnail from "@/components/courses/CourseThumbnail";
import Icon from "@/components/ui/Icon";
import { buttonClasses } from "@/components/ui/Button";

type Search = Promise<{ msg?: string; err?: string }>;

const STAT_TONES = {
  brand: "bg-uf-brand-soft text-uf-brand-ink",
  teal: "bg-uf-teal-soft text-uf-teal-ink",
  gold: "bg-uf-gold-soft text-uf-gold-ink",
  ink: "bg-uf-surface-muted text-uf-ink-2",
} as const;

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
    {
      label: "كل الكورسات",
      value: courses.length,
      icon: "bookOpen" as const,
      tone: "brand" as const,
      hint: "إجمالي الكورسات في حسابك",
    },
    {
      label: "منشور",
      value: published,
      icon: "graduation" as const,
      tone: "teal" as const,
      hint: "ظاهر للطلبة في الكتالوج",
    },
    {
      label: "قيد المراجعة",
      value: pending,
      icon: "clock" as const,
      tone: "gold" as const,
      hint: "بانتظار اعتماد الإدارة",
    },
    {
      label: "مسودات",
      value: drafts,
      icon: "edit" as const,
      tone: "ink" as const,
      hint: "محتاجة استكمال قبل النشر",
    },
  ];

  return (
    <div className="space-y-7">
      {msg && (
        <p
          role="status"
          className="rounded-uf-xl border border-uf-teal/25 bg-uf-teal-soft px-4 py-3 text-sm font-bold text-uf-teal-ink"
        >
          {msg}
        </p>
      )}
      {err && (
        <p
          role="alert"
          className="rounded-uf-xl border border-uf-danger/25 bg-uf-danger-soft px-4 py-3 text-sm font-bold text-uf-danger"
        >
          {err}
        </p>
      )}

      {/* Statistics */}
      <div className="uf-stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className="uf-card-glow rounded-uf-xl border border-uf-border bg-uf-surface p-4 shadow-uf-xs sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-uf-ink-3">{c.label}</span>
              <span
                aria-hidden="true"
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-[11px] ${STAT_TONES[c.tone]}`}
              >
                <Icon name={c.icon} className="h-[18px] w-[18px]" />
              </span>
            </div>
            <div className="mt-2 text-[28px] font-extrabold leading-none text-uf-ink">
              <AnimatedCounter value={c.value} />
            </div>
            <div className="mt-1.5 text-[11px] font-semibold text-uf-ink-3">{c.hint}</div>
          </div>
        ))}
      </div>

      {/* Earnings highlight */}
      <section className="uf-band uf-grid-overlay relative overflow-hidden rounded-uf-2xl p-5 shadow-uf-md sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 end-8 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(94,221,210,0.26),transparent_70%)] blur-2xl"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-bold text-[#8df2e3]">
              <Icon name="wallet" className="h-3.5 w-3.5" />
              محفظة المدرس
            </div>
            <div className="mt-3 text-xs font-bold text-[#a9b8d0]">الرصيد المتاح للتحويل</div>
            <div className="mt-1 text-[clamp(1.7rem,4vw,2.2rem)] font-extrabold leading-tight text-white">
              {formatPrice(Number(earnings.balance))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] font-semibold text-[#b6c5db]">
              <span>إجمالي المبيعات: {formatPrice(Number(earnings.total_earned))}</span>
              <span
                aria-hidden="true"
                className="hidden h-1 w-1 rounded-full bg-white/35 sm:inline-block"
              />
              <span>{Number(earnings.paid_orders)} طلب مدفوع</span>
              <span
                aria-hidden="true"
                className="hidden h-1 w-1 rounded-full bg-white/35 sm:inline-block"
              />
              <span>تم تحويله: {formatPrice(Number(earnings.total_paid_out))}</span>
            </div>
          </div>
          <Link
            href="/teacher/earnings"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start rounded-[13px] bg-white px-5 text-sm font-extrabold text-[#0f1b31] shadow-[0_14px_30px_-14px_rgba(0,0,0,.6)] transition-[transform,background-color] duration-200 hover:-translate-y-px hover:bg-[#edf2ff] lg:self-auto"
          >
            تفاصيل الأرباح
            <Icon name="arrowLeft" className="h-4 w-4 rtl:-scale-x-100" />
          </Link>
        </div>
      </section>

      {/* Courses */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-uf-ink sm:text-xl">كورساتي</h2>
            <p className="mt-1 text-xs font-semibold text-uf-ink-3">
              {courses.length > 0
                ? `${courses.length} كورس — تابع حالتهم وابدأ إدارة أي كورس.`
                : "ابدأ أول كورس وحدّد محتواه وسعره."}
            </p>
          </div>
          <Link
            href="/teacher/courses/new"
            className={buttonClasses({ size: "sm", className: "min-h-[42px]" })}
          >
            <Icon name="plus" className="h-4 w-4" />
            كورس جديد
          </Link>
        </div>

        {courses.length === 0 ? (
          <div className="rounded-uf-2xl border border-dashed border-uf-border-strong bg-uf-surface p-8 text-center shadow-uf-xs sm:p-12">
            <div
              aria-hidden="true"
              className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-brand-soft text-uf-brand-ink"
            >
              <Icon name="bookOpen" className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-base font-extrabold text-uf-ink">لسه مضفتش كورسات</h3>
            <p className="mx-auto mt-1 max-w-md text-sm font-medium leading-[1.85] text-uf-ink-2">
              ابدأ بإنشاء أول كورس، ضيف أقسام ودروس، وابعته للمراجعة عشان يظهر للطلبة.
            </p>
            <Link href="/teacher/courses/new" className={buttonClasses({ className: "mt-5" })}>
              <Icon name="plus" className="h-4 w-4" />
              إنشاء كورس
            </Link>
          </div>
        ) : (
          <ul className="uf-stagger grid gap-4">
            {courses.map((c) => {
              const st = courseStatusLabels[c.status] ?? courseStatusLabels.draft;
              return (
                <li
                  key={c.id}
                  className="uf-card-glow group rounded-uf-xl border border-uf-border bg-uf-surface p-4 shadow-uf-xs sm:p-5"
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-center">
                    <div className="w-full shrink-0 overflow-hidden rounded-uf-lg md:w-44">
                      <CourseThumbnail
                        src={c.thumbnail_url}
                        alt={c.title}
                        seed={c.id + c.title}
                        categoryIcon={null}
                        categorySlug={null}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/teacher/courses/${c.id}`}
                          className="break-words text-base font-extrabold leading-snug text-uf-ink transition-colors hover:text-uf-brand-ink sm:text-[17px]"
                        >
                          <bdi>{c.title}</bdi>
                        </Link>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold text-uf-ink-3">
                        <span className="inline-flex items-center gap-1.5 font-bold text-uf-ink-2">
                          <Icon name="wallet" className="h-3.5 w-3.5" />
                          {formatPrice(Number(c.price))}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Icon name="clock" className="h-3.5 w-3.5" />
                          {formatDate(c.created_at)}
                        </span>
                      </div>

                      {c.status === "rejected" && c.rejection_reason && (
                        <p className="mt-2 rounded-uf-lg border border-uf-danger/20 bg-uf-danger-soft px-3 py-2 text-xs font-semibold leading-relaxed text-uf-danger">
                          سبب الرفض: {c.rejection_reason}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <Link
                          href={`/teacher/courses/${c.id}/students`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-uf-brand/25 bg-uf-brand-soft px-3.5 text-xs font-extrabold text-uf-brand-ink transition-colors hover:border-uf-brand/45"
                        >
                          <Icon name="users" className="h-3.5 w-3.5" />
                          متابعة الطلبة
                        </Link>
                        <Link
                          href={`/teacher/courses/${c.id}`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-uf-border-strong bg-uf-surface px-3.5 text-xs font-bold text-uf-ink-2 shadow-uf-xs transition-[border-color,background-color,color] duration-200 hover:border-uf-brand hover:bg-uf-brand-soft hover:text-uf-brand-ink"
                        >
                          <Icon name="edit" className="h-3.5 w-3.5" />
                          إدارة الكورس
                        </Link>
                        {c.status === "published" && (
                          <Link
                            href={`/courses/${c.slug}`}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[11px] px-3 text-xs font-bold text-uf-ink-3 transition-colors hover:bg-uf-surface-muted hover:text-uf-ink"
                          >
                            عرض الصفحة العامة
                            <Icon name="arrowLeft" className="h-3.5 w-3.5 rtl:-scale-x-100" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
