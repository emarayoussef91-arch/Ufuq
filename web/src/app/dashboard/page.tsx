import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getStudentDashboard } from "@/lib/services/dashboard-queries";
import {
  formatCairoDateTime,
  formatPendingOrdersCount,
  formatPrice,
  gradientFor,
} from "@/lib/utils/format";
import { partitionExams } from "@/lib/utils/exams";
import {
  certificateStatus,
  eligibilityProgressText,
  eligibilityReasonLabel,
} from "@/lib/utils/certificate-utils";
import {
  formatNotificationTime,
  isSafeInternalLink,
  notificationIcon,
} from "@/lib/utils/notification-utils";
import type { StudentExamRow } from "@/lib/utils/exams";
import AnimatedCounter from "@/components/shared/AnimatedCounter";
import { buttonClasses } from "@/components/ui/Button";
import StudentExperiencePanel from "@/components/learning/StudentExperiencePanel";
import {
  getRecommendedCatalog,
  getStudentGamification,
  getStudentGoals,
  getStudentNotesCount,
} from "@/lib/services/student-experience";
import { computeStudentAnalytics, recommendCourses } from "@/lib/utils/student-analytics";
import { computeBadges } from "@/lib/utils/gamification";

function StatCard({
  icon,
  label,
  value,
  suffix = "",
  hint,
  tone = "brand",
}: {
  icon: string;
  label: string;
  value: number;
  suffix?: string;
  hint?: string;
  tone?: "brand" | "teal" | "gold" | "ink";
}) {
  const tones: Record<string, string> = {
    brand: "bg-uf-brand-soft text-uf-brand-ink",
    teal: "bg-uf-teal-soft text-uf-teal-ink",
    gold: "bg-uf-gold-soft text-uf-gold-ink",
    ink: "bg-uf-surface-muted text-uf-ink-2",
  };
  return (
    <div className="uf-card-glow rounded-uf-xl border border-uf-border bg-uf-surface p-4 shadow-uf-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-uf-ink-3">{label}</span>
        <span
          aria-hidden="true"
          className={`grid h-9 w-9 place-items-center rounded-[11px] text-lg ${tones[tone]}`}
        >
          {icon}
        </span>
      </div>
      <div className="mt-2 text-[26px] font-extrabold leading-none text-uf-ink">
        <AnimatedCounter value={value} suffix={suffix} />
      </div>
      {hint && <div className="mt-1.5 text-[11px] font-semibold text-uf-ink-3">{hint}</div>}
    </div>
  );
}

/** هل الموعد النهائي فات؟ (دالة خارج الكومبوننت عشان قواعد نقاء الرندر) */
function isPastDue(dueAt: string | null | undefined): boolean {
  if (!dueAt) return false;
  const t = new Date(dueAt).getTime();
  return Number.isFinite(t) && t < Date.now();
}

function examScoreText(row: StudentExamRow): string {
  if (row.status === "pending_review") return "مستني مراجعة المدرس ⏳";
  if (row.status === "not_attempted") return "لسه محلتوش";
  if (row.percent === null || row.percent === undefined) return "النتيجة ظاهرة";
  const pct = Math.round(Number(row.percent));
  const verdict = row.passed ? "ناجح ✅" : "لم ينجح";
  const score =
    row.score !== null && row.max_score !== null
      ? ` • ${Math.round(Number(row.score))}/${Math.round(Number(row.max_score))}`
      : "";
  return `${pct}%${score} • ${verdict}`;
}

export default async function DashboardPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/dashboard");

  const [
    {
      enrollments,
      orders,
      progress,
      certificates,
      notifications,
      examResults,
      continueLearning,
      recentCourses,
      assignments,
    },
    goalsRes,
    gamificationRes,
    notesCount,
    catalog,
  ] = await Promise.all([
    getStudentDashboard(session.userId),
    getStudentGoals(session.tenantId, session.userId),
    getStudentGamification(session.tenantId, session.userId),
    getStudentNotesCount(session.tenantId, session.userId),
    getRecommendedCatalog(session.tenantId, 20),
  ]);
  const pendingOrders = orders.filter((o) => o.status === "pending");

  const totalCourses = enrollments.length;
  const avgProgress =
    totalCourses > 0
      ? Math.round(
          enrollments.reduce((sum, e) => sum + (progress[e.course_id]?.percent ?? 0), 0) /
            totalCourses,
        )
      : 0;
  const {
    available: availableExams,
    completed: completedExams,
    pending: pendingExams,
  } = partitionExams(examResults);
  const issuedCertificates = certificates.filter((c) => Boolean(c.certificate));
  const validCertificates = issuedCertificates.filter(
    (c) => certificateStatus(c.certificate) === "valid",
  );
  const claimableCertificates = certificates.filter(
    (c) => !c.certificate && c.eligibility?.eligible,
  );
  const remainingAssignments = assignments.filter((a) => a.submission_status === "not_submitted");
  const unreadNotifications = notifications.unread;

  const analytics = computeStudentAnalytics({
    courses: enrollments
      .filter((e) => Boolean(e.course))
      .map((e) => {
        const pr = progress[e.course_id] ?? { total: 0, completed: 0, percent: 0 };
        return {
          courseId: e.course_id,
          title: e.course?.title ?? "كورس",
          categoryId:
            e.course?.category_id !== null && e.course?.category_id !== undefined
              ? String(e.course.category_id)
              : null,
          completedLessons: pr.completed,
          totalLessons: pr.total,
        };
      }),
    exams: examResults.map((x) => ({
      quizId: x.quiz_id,
      courseId: x.course_id,
      courseTitle: x.course_title,
      status: x.status,
      percent: x.percent,
      passed: x.passed,
    })),
    assignments: assignments.map((a) => ({
      assignmentId: a.id,
      courseId: a.course_id,
      courseTitle: a.course_title,
      status: a.submission_status,
      grade: a.grade,
      maxGrade: a.max_grade,
      dueAt: a.due_at,
    })),
  });

  const recommendations = recommendCourses({
    enrolledCourseIds: enrollments.map((e) => e.course_id),
    preferredCategoryIds: enrollments
      .map((e) =>
        e.course?.category_id !== null && e.course?.category_id !== undefined
          ? String(e.course.category_id)
          : "",
      )
      .filter(Boolean),
    catalog,
    limit: 4,
  });

  const badges = computeBadges({
    totalXp: gamificationRes.profile?.total_xp ?? 0,
    lessonsCompleted: analytics.totalLessonsCompleted,
    quizzesPassed: analytics.passedExamsCount,
    currentStreak: gamificationRes.profile?.current_streak ?? 0,
    longestStreak: gamificationRes.profile?.longest_streak ?? 0,
    notesCount,
    completedCourses: enrollments.filter((e) => (progress[e.course_id]?.percent ?? 0) >= 100)
      .length,
  });

  return (
    <div className="bg-uf-canvas">
      {/* ترويسة كحلية */}
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-6xl px-4 pb-9 pt-9 sm:px-6 sm:pb-11 sm:pt-11">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11.5px] font-bold text-[#8df2e3]">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-uf-teal" />
                مساحتك التعليمية
              </span>
              <h1 className="mt-4 text-[clamp(1.7rem,3.6vw,2.4rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
                أهلاً بيك، <bdi>{session.profile.full_name}</bdi> 👋
              </h1>
              <p className="mt-2 text-sm font-medium text-[#b6c5db]">
                كمّل من حيث وقفت — كورساتك، امتحاناتك، وشهاداتك في مكان واحد.
              </p>
            </div>
            <Link
              href="/courses"
              className="inline-flex h-[46px] items-center gap-2 rounded-[13px] bg-white px-5 text-sm font-extrabold text-[#0f1b31] shadow-[0_14px_30px_-14px_rgba(0,0,0,.6)] transition-[transform,background-color] duration-200 hover:-translate-y-px hover:bg-[#edf2ff]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                className="h-4 w-4"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              اشترِ كورس جديد
            </Link>
          </div>

          {/* اختصارات سريعة */}
          <div className="mt-6 flex flex-wrap gap-2">
            {[
              { href: "/orders", label: `🧾 طلباتي (${orders.length})` },
              { href: "/certificates", label: `🎓 شهاداتي (${issuedCertificates.length})` },
              {
                href: "/notifications",
                label: `🔔 الإشعارات ${unreadNotifications > 0 ? `(${unreadNotifications} جديد)` : ""}`,
              },
              { href: "/profile", label: "👤 بيانات حسابي" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex h-10 items-center rounded-full border border-white/15 bg-white/[0.06] px-4 text-xs font-bold text-[#dbe6fa] backdrop-blur transition-[border-color,background-color,color] duration-200 hover:border-white/35 hover:bg-white/[0.13] hover:text-white"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {pendingOrders.length > 0 && (
          <div className="mb-7 flex flex-wrap items-center justify-between gap-3 rounded-uf-xl border border-uf-warning/30 bg-uf-warning-soft px-5 py-4">
            <div className="text-sm font-bold text-uf-warning">
              ⏳ عندك {formatPendingOrdersCount(pendingOrders.length)} — هنفعّل الكورس بعد مراجعة
              الإيصال وتأكيد الدفع.
            </div>
            <Link
              href="/orders"
              className="inline-flex h-9 items-center rounded-full bg-uf-warning px-4 text-xs font-extrabold text-white transition-opacity hover:opacity-90"
            >
              متابعة طلباتي
            </Link>
          </div>
        )}

        {/* كروت الإحصائيات */}
        <div className="uf-stagger mb-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            icon="📚"
            label="كورساتي"
            value={totalCourses}
            hint={totalCourses > 0 ? "كورس مفعّل في حسابك" : "لسه مشترك في كورس"}
            tone="brand"
          />
          <StatCard
            icon="📈"
            label="متوسط التقدم"
            value={avgProgress}
            suffix="%"
            hint="متوسط إنجازك في كل الكورسات"
            tone="teal"
          />
          <StatCard
            icon="📝"
            label="امتحانات متاحة"
            value={availableExams.length}
            hint={
              pendingExams.length > 0
                ? `${pendingExams.length} نتيجة مستنية المراجعة`
                : completedExams.length > 0
                  ? `${completedExams.length} امتحان خلصته`
                  : "ابدأ أول امتحان ليك"
            }
            tone="gold"
          />
          <StatCard
            icon="🎓"
            label="شهاداتي"
            value={validCertificates.length}
            hint={
              claimableCertificates.length > 0
                ? `${claimableCertificates.length} شهادة جاهزة للاستلام`
                : "شهاداتك الصادرة من الكورسات"
            }
            tone="ink"
          />
        </div>

        {/* كمّل من حيث وقفت */}
        {continueLearning && (
          <div className="uf-band relative mb-8 overflow-hidden rounded-uf-2xl p-5 shadow-uf-md sm:p-6">
            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-extrabold text-[#8ab4ff]">
                  ▶️ كمّل من حيث وقفت
                </div>
                <h2 className="mt-1.5 line-clamp-1 text-lg font-extrabold text-white sm:text-xl">
                  {continueLearning.lesson_title}
                </h2>
                <div className="mt-1 text-xs font-semibold text-[#a9b8d0]">
                  في كورس: {continueLearning.course_title} • آخر مشاهدة{" "}
                  {formatCairoDateTime(continueLearning.last_viewed_at)}
                </div>
                <div className="mt-3.5 flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="uf-progress-bar h-full rounded-full bg-[linear-gradient(90deg,#5eddd2,#8ab4ff)]"
                      style={{ width: `${Math.min(100, Math.max(0, continueLearning.percent))}%` }}
                    />
                  </div>
                  <span className="text-xs font-extrabold text-[#8df2e3]">
                    {continueLearning.percent}%
                  </span>
                </div>
              </div>
              <Link
                href={`/learn/${continueLearning.course_id}?lesson=${encodeURIComponent(continueLearning.lesson_id)}`}
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-[13px] bg-white px-5 text-sm font-extrabold text-[#0f1b31] shadow-[0_14px_30px_-14px_rgba(0,0,0,.6)] transition-[transform,background-color] duration-200 hover:-translate-y-px hover:bg-[#edf2ff]"
              >
                أكمل الدرس
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4 shrink-0 rtl:-scale-x-100"
                >
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>
            </div>
          </div>
        )}

        <StudentExperiencePanel
          analytics={analytics}
          recommendations={recommendations}
          initialGoals={goalsRes.items}
          goalsSchemaReady={goalsRes.schemaReady}
          gamification={gamificationRes.profile}
          leaderboard={gamificationRes.leaderboard}
          gamificationSchemaReady={gamificationRes.schemaReady}
          badges={badges}
          currentUserId={session.userId}
          isDemo={session.isDemo}
        />

        <div className="grid gap-7 lg:grid-cols-3">
          {/* العمود الرئيسي */}
          <div className="space-y-8 lg:col-span-2">
            {/* الامتحانات */}
            <section>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-uf-ink">📝 امتحاناتي</h2>
                {(availableExams.length > 0 ||
                  completedExams.length > 0 ||
                  pendingExams.length > 0) && (
                  <span className="text-[11px] font-bold text-uf-ink-3">
                    متاح {availableExams.length} • مكتمل {completedExams.length}
                    {pendingExams.length > 0 ? ` • قيد المراجعة ${pendingExams.length}` : ""}
                  </span>
                )}
              </div>

              {examResults.length === 0 ? (
                <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-6 text-center text-sm font-medium text-uf-ink-2">
                  لسه مفيش امتحانات منشورة في كورساتك.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {[...availableExams, ...pendingExams, ...completedExams]
                    .slice(0, 6)
                    .map((exam) => {
                      const canTry = availableExams.includes(exam);
                      return (
                        <Link
                          key={exam.quiz_id}
                          href={`/learn/${exam.course_id}/quiz/${exam.quiz_id}`}
                          className="flex items-center justify-between gap-3 rounded-uf-xl border border-uf-border bg-uf-surface px-4 py-3.5 shadow-uf-xs transition-[transform,box-shadow,border-color] duration-200 ease-uf hover:-translate-y-0.5 hover:border-uf-brand/35 hover:shadow-uf-sm"
                        >
                          <div className="min-w-0">
                            <div className="line-clamp-1 text-sm font-extrabold text-uf-ink">
                              {exam.title}
                            </div>
                            <div className="mt-0.5 text-[11px] font-semibold text-uf-ink-3">
                              {exam.course_title} • {exam.questions_count} سؤال •{" "}
                              {exam.max_attempts} محاولة
                              {exam.status === "released"
                                ? ` • ${examScoreText(exam)}`
                                : exam.status === "pending_review"
                                  ? ` • ${examScoreText(exam)}`
                                  : ""}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                              canTry
                                ? "bg-uf-brand-soft text-uf-brand-ink"
                                : exam.status === "pending_review"
                                  ? "bg-uf-gold-soft text-uf-gold-ink"
                                  : exam.passed
                                    ? "bg-uf-teal-soft text-uf-teal-ink"
                                    : "bg-uf-surface-muted text-uf-ink-2"
                            }`}
                          >
                            {canTry
                              ? `ابدأ (${Math.max(0, exam.max_attempts - exam.attempts_count)} متبقي)`
                              : exam.status === "pending_review"
                                ? "قيد المراجعة"
                                : exam.passed
                                  ? `ناجح ${Math.round(Number(exam.percent ?? 0))}%`
                                  : `النتيجة ${Math.round(Number(exam.percent ?? 0))}%`}
                          </span>
                        </Link>
                      );
                    })}
                  {examResults.length > 6 && (
                    <div className="text-center text-[11px] font-bold text-uf-ink-3">
                      وفيه كمان {examResults.length - 6} امتحان — افتح الكورس لعرض الكل.
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* الواجبات */}
            <section>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-uf-ink">📋 واجباتي</h2>
                {assignments.length > 0 && (
                  <span className="text-[11px] font-bold text-uf-ink-3">
                    {remainingAssignments.length > 0
                      ? `${remainingAssignments.length} واجب محتاج تسليم`
                      : "كل الواجبات متسلّمة ✅"}
                  </span>
                )}
              </div>
              {assignments.length === 0 ? (
                <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-6 text-center text-sm font-medium text-uf-ink-2">
                  لسه مفيش واجبات منشورة في كورساتك.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {assignments.slice(0, 6).map((a) => {
                    const overdue = a.submission_status === "not_submitted" && isPastDue(a.due_at);
                    return (
                      <Link
                        key={a.id}
                        href={`/learn/${a.course_id}/assignments/${a.id}`}
                        className="flex items-center justify-between gap-3 rounded-uf-xl border border-uf-border bg-uf-surface px-4 py-3.5 shadow-uf-xs transition-[transform,box-shadow,border-color] duration-200 ease-uf hover:-translate-y-0.5 hover:border-uf-brand/35 hover:shadow-uf-sm"
                      >
                        <div className="min-w-0">
                          <div className="line-clamp-1 text-sm font-extrabold text-uf-ink">
                            {a.title}
                          </div>
                          <div className="mt-0.5 text-[11px] font-semibold text-uf-ink-3">
                            {a.course_title}
                            {a.due_at
                              ? ` • التسليم ${formatCairoDateTime(a.due_at)}`
                              : " • مفيش موعد نهائي"}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                            a.submission_status === "graded"
                              ? "bg-uf-teal-soft text-uf-teal-ink"
                              : a.submission_status === "submitted"
                                ? "bg-uf-brand-soft text-uf-brand-ink"
                                : overdue
                                  ? "bg-uf-danger-soft text-uf-danger"
                                  : "bg-uf-gold-soft text-uf-gold-ink"
                          }`}
                        >
                          {a.submission_status === "graded"
                            ? `✅ ${a.grade ?? "—"} / ${a.max_grade}`
                            : a.submission_status === "submitted"
                              ? "📤 متسلّم — مستني التصحيح"
                              : overdue
                                ? "⚠️ متأخر"
                                : "لسه متسلّمش"}
                        </span>
                      </Link>
                    );
                  })}
                  {assignments.length > 6 && (
                    <div className="text-center text-[11px] font-bold text-uf-ink-3">
                      وفيه {assignments.length - 6} واجب تاني جوه الكورسات.
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* كورساتي */}
            <section>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-uf-ink">📚 كورساتي</h2>
                {totalCourses > 0 && (
                  <span className="text-[11px] font-bold text-uf-ink-3">{totalCourses} كورس</span>
                )}
              </div>

              {enrollments.length === 0 ? (
                <div className="rounded-uf-2xl border border-dashed border-uf-border-strong bg-uf-surface p-10 text-center shadow-uf-xs">
                  <div
                    aria-hidden="true"
                    className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-brand-soft text-uf-brand-ink"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-6 w-6"
                    >
                      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5V5.5Z" />
                      <path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20" />
                    </svg>
                  </div>
                  <h3 className="mt-4 text-base font-extrabold text-uf-ink">
                    لسه مشترك في أي كورس
                  </h3>
                  <p className="mt-1 text-sm font-medium text-uf-ink-2">
                    تصفّح الكورسات وابدأ أول رحلة تعلم ليك
                  </p>
                  <Link href="/courses" className={buttonClasses({ className: "mt-5" })}>
                    تصفّح الكورسات
                  </Link>
                </div>
              ) : (
                <div className="uf-stagger grid gap-4 sm:grid-cols-2">
                  {enrollments.map((enr) => {
                    const c = enr.course;
                    if (!c) return null;
                    const gradient = gradientFor(c.id + c.title);
                    const pr = progress[c.id] ?? { total: 0, completed: 0, percent: 0 };
                    const courseExams = examResults.filter((x) => x.course_id === c.id);
                    return (
                      <div
                        key={enr.id}
                        className="flex flex-col overflow-hidden rounded-uf-xl border border-uf-border bg-uf-surface shadow-uf-sm transition-[transform,box-shadow,border-color] duration-200 ease-uf hover:-translate-y-1 hover:border-uf-brand/35 hover:shadow-uf-md"
                      >
                        <Link href={`/learn/${c.id}`} className="block">
                          <div
                            className={`flex h-24 items-center justify-center bg-gradient-to-br ${gradient}`}
                          >
                            {c.thumbnail_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={c.thumbnail_url}
                                alt={c.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="text-3xl font-extrabold text-white/25">
                                {c.title.slice(0, 1)}
                              </span>
                            )}
                          </div>
                          <div className="px-4 pt-4">
                            <h3 className="line-clamp-1 text-sm font-extrabold text-uf-ink">
                              {c.title}
                            </h3>
                            <div className="mt-0.5 text-[11px] font-semibold text-uf-ink-3">
                              {c.price ? formatPrice(Number(c.price)) : "مجاني"}
                              {courseExams.length > 0 ? ` • ${courseExams.length} امتحان` : ""}
                            </div>
                          </div>
                        </Link>

                        <div className="mt-2 flex-1 px-4">
                          <div className="flex items-center justify-between text-[11px] font-bold text-uf-ink-3">
                            <span>تقدمك</span>
                            <span className="text-uf-brand-ink">
                              {pr.total > 0
                                ? `${pr.completed} من ${pr.total} درس • ${pr.percent}%`
                                : "لسه مفيش دروس"}
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-uf-surface-muted">
                            <div
                              className="uf-progress-bar h-full rounded-full bg-[linear-gradient(90deg,#17a99a,#246afd)] transition-all"
                              style={{ width: `${pr.percent}%` }}
                            />
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-uf-border px-4 py-2.5">
                          <Link
                            href={`/learn/${c.id}`}
                            className="text-xs font-extrabold text-uf-brand-ink hover:underline"
                          >
                            {pr.completed > 0 || pr.percent > 0 ? "كمّل التعلم ←" : "ابدأ التعلم ←"}
                          </Link>
                          <Link
                            href={`/learn/${c.id}/progress`}
                            className="inline-flex h-8 items-center rounded-full border border-uf-border-strong bg-uf-surface px-3 text-[11px] font-extrabold text-uf-ink-2 transition-colors hover:border-uf-brand hover:text-uf-brand-ink"
                          >
                            📊 تقدمي ودرجاتي
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* العمود الجانبي */}
          <aside className="space-y-6">
            {/* الإشعارات */}
            <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-4 shadow-uf-xs">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-uf-ink">
                  🔔 الإشعارات{" "}
                  {unreadNotifications > 0 && (
                    <span className="ms-1 rounded-full bg-uf-danger-solid px-2 py-0.5 text-[10px] font-extrabold text-white">
                      {unreadNotifications}
                    </span>
                  )}
                </h2>
                <Link
                  href="/notifications"
                  className="text-[11px] font-extrabold text-uf-brand-ink hover:underline"
                >
                  عرض الكل ←
                </Link>
              </div>
              {notifications.items.length === 0 ? (
                <div className="rounded-uf-lg border border-dashed border-uf-border-strong p-4 text-center text-xs font-medium text-uf-ink-3">
                  مفيش إشعارات لسه.
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {notifications.items.slice(0, 5).map((n) => {
                    const inner = (
                      <div
                        className={`flex items-start gap-2.5 rounded-uf-lg px-2.5 py-2 transition ${n.read_at ? "" : "bg-uf-brand-soft"}`}
                      >
                        <span className="mt-0.5 text-base" aria-hidden="true">
                          {notificationIcon(n.type)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`line-clamp-1 text-xs ${n.read_at ? "font-bold text-uf-ink-2" : "font-extrabold text-uf-ink"}`}
                            >
                              {n.title}
                            </span>
                            {!n.read_at && (
                              <span
                                className="mt-1 h-2 w-2 shrink-0 rounded-full bg-uf-brand"
                                aria-label="غير مقروء"
                              />
                            )}
                          </div>
                          {n.body && (
                            <p className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-uf-ink-3">
                              {n.body}
                            </p>
                          )}
                          <div className="mt-1 text-[10px] font-semibold text-uf-ink-3">
                            {formatNotificationTime(n.created_at)}
                          </div>
                        </div>
                      </div>
                    );
                    return (
                      <li key={n.id}>
                        {isSafeInternalLink(n.link) ? (
                          <Link
                            href={n.link}
                            className="block rounded-uf-lg transition-colors hover:bg-uf-surface-muted"
                          >
                            {inner}
                          </Link>
                        ) : (
                          inner
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* الشهادات */}
            <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-4 shadow-uf-xs">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-uf-ink">🎓 شهاداتي</h2>
                <Link
                  href="/certificates"
                  className="text-[11px] font-extrabold text-uf-brand-ink hover:underline"
                >
                  كل الشهادات ←
                </Link>
              </div>
              {certificates.length === 0 ? (
                <div className="rounded-uf-lg border border-dashed border-uf-border-strong p-4 text-center text-xs font-medium text-uf-ink-3">
                  اشترك في كورس وكمّل دروسه عشان تستحق شهادتك.
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {certificates
                    .slice()
                    .sort((a, b) => {
                      const ac = a.certificate ? 1 : 0;
                      const bc = b.certificate ? 1 : 0;
                      return bc - ac;
                    })
                    .slice(0, 4)
                    .map((c) => {
                      if (c.certificate) {
                        const st = certificateStatus(c.certificate);
                        return (
                          <li
                            key={c.course_id}
                            className="rounded-uf-lg border border-uf-border bg-uf-surface-muted p-3"
                          >
                            <div className="line-clamp-1 text-xs font-extrabold text-uf-ink">
                              {c.course_title}
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold text-uf-ink-3">
                                {st === "valid" ? "سارية ✅" : "ملغاة"} •{" "}
                                {formatCairoDateTime(c.certificate.issued_at)}
                              </span>
                              <Link
                                href={`/certificates/${c.certificate.id}`}
                                className="rounded-full bg-uf-brand px-2.5 py-1 text-[10px] font-extrabold text-white transition-colors hover:bg-uf-brand-hover"
                              >
                                عرض / تحميل
                              </Link>
                            </div>
                          </li>
                        );
                      }
                      if (c.eligibility?.eligible) {
                        return (
                          <li
                            key={c.course_id}
                            className="rounded-uf-lg border border-uf-teal/35 bg-uf-teal-soft p-3"
                          >
                            <div className="line-clamp-1 text-xs font-extrabold text-uf-ink">
                              {c.course_title}
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold text-uf-teal-ink">
                                مستحق للشهادة 🎉
                              </span>
                              <Link
                                href="/certificates"
                                className="rounded-full bg-uf-teal px-2.5 py-1 text-[10px] font-extrabold text-white transition-opacity hover:opacity-90"
                              >
                                استلمها
                              </Link>
                            </div>
                          </li>
                        );
                      }
                      return (
                        <li
                          key={c.course_id}
                          className="rounded-uf-lg border border-uf-border bg-uf-surface p-3"
                        >
                          <div className="line-clamp-1 text-xs font-extrabold text-uf-ink">
                            {c.course_title}
                          </div>
                          <div className="mt-1 text-[10px] font-bold text-uf-ink-3">
                            {eligibilityReasonLabel(c.eligibility?.reason)}
                          </div>
                          {eligibilityProgressText(c.eligibility) && (
                            <div className="mt-0.5 text-[10px] font-semibold text-uf-ink-3">
                              {eligibilityProgressText(c.eligibility)}
                            </div>
                          )}
                        </li>
                      );
                    })}
                </ul>
              )}
            </section>

            {/* آخر الكورسات اللي فتحتها */}
            {recentCourses.length > 0 && (
              <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-4 shadow-uf-xs">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold text-uf-ink">🕘 آخر الكورسات</h2>
                </div>
                <ul className="space-y-1">
                  {recentCourses.map((rc) => (
                    <li key={rc.course_id}>
                      <Link
                        href={`/learn/${rc.course_id}`}
                        className="flex items-center gap-3 rounded-uf-lg p-2 transition-colors hover:bg-uf-surface-muted"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[linear-gradient(135deg,#246bfd,#17a99a)] text-sm font-extrabold text-white">
                          {rc.course_title.slice(0, 1)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block line-clamp-1 text-xs font-extrabold text-uf-ink">
                            {rc.course_title}
                          </span>
                          <span className="block text-[10px] font-bold text-uf-ink-3">
                            {rc.percent}% • {formatCairoDateTime(rc.last_accessed_at)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
