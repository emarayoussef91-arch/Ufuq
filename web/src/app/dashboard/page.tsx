import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getStudentDashboard } from "@/lib/dashboard-queries";
import { formatCairoDateTime, formatPendingOrdersCount, formatPrice, gradientFor } from "@/lib/format";
import { partitionExams } from "@/lib/exams";
import {
  certificateStatus,
  eligibilityProgressText,
  eligibilityReasonLabel,
} from "@/lib/certificate-utils";
import {
  formatNotificationTime,
  isSafeInternalLink,
  notificationIcon,
} from "@/lib/notification-utils";
import type { StudentExamRow } from "@/lib/exams";

function StatCard({
  icon,
  label,
  value,
  hint,
  tone = "brand",
}: {
  icon: string;
  label: string;
  value: string | number;
  hint?: string;
  tone?: "brand" | "emerald" | "amber" | "violet";
}) {
  const tones: Record<string, string> = {
    brand: "from-indigo-50 to-white border-indigo-100 text-brand",
    emerald: "from-emerald-50 to-white border-emerald-100 text-emerald-600",
    amber: "from-amber-50 to-white border-amber-100 text-amber-600",
    violet: "from-violet-50 to-white border-violet-100 text-violet-600",
  };
  return (
    <div className={`rounded-2xl border bg-gradient-to-bl p-4 ${tones[tone]}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-slate-500">{label}</span>
        <span className="text-xl" aria-hidden>
          {icon}
        </span>
      </div>
      <div className="mt-2 text-2xl font-black text-slate-900">{value}</div>
      {hint && <div className="mt-1 text-[11px] font-bold text-slate-500">{hint}</div>}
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
  const score = row.score !== null && row.max_score !== null ? ` • ${Math.round(Number(row.score))}/${Math.round(Number(row.max_score))}` : "";
  return `${pct}%${score} • ${verdict}`;
}

export default async function DashboardPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/dashboard");

  const {
    enrollments,
    orders,
    progress,
    certificates,
    notifications,
    examResults,
    continueLearning,
    recentCourses,
    assignments,
  } = await getStudentDashboard(session.userId);
  const pendingOrders = orders.filter((o) => o.status === "pending");

  const totalCourses = enrollments.length;
  const avgProgress =
    totalCourses > 0
      ? Math.round(enrollments.reduce((sum, e) => sum + (progress[e.course_id]?.percent ?? 0), 0) / totalCourses)
      : 0;
  const { available: availableExams, completed: completedExams, pending: pendingExams } = partitionExams(examResults);
  const issuedCertificates = certificates.filter((c) => Boolean(c.certificate));
  const validCertificates = issuedCertificates.filter((c) => certificateStatus(c.certificate) === "valid");
  const claimableCertificates = certificates.filter((c) => !c.certificate && c.eligibility?.eligible);
  const remainingAssignments = assignments.filter((a) => a.submission_status === "not_submitted");
  const unreadNotifications = notifications.unread;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      {/* الترويسة */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-900">لوحة التحكم</h1>
          <p className="mt-2 text-sm text-slate-500">أهلاً بيك {session.profile.full_name} 👋 — كمّل من حيث وقفت</p>
        </div>
        <Link href="/courses" className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
          + اشترِ كورس جديد
        </Link>
      </div>

      {/* اختصارات سريعة */}
      <div className="mb-6 flex flex-wrap gap-2">
        <Link href="/orders" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:border-brand hover:text-brand">
          🧾 طلباتي ({orders.length})
        </Link>
        <Link href="/certificates" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:border-brand hover:text-brand">
          🎓 شهاداتي ({issuedCertificates.length})
        </Link>
        <Link href="/notifications" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:border-brand hover:text-brand">
          🔔 الإشعارات {unreadNotifications > 0 ? `(${unreadNotifications} جديد)` : ""}
        </Link>
        <Link href="/profile" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:border-brand hover:text-brand">
          👤 بيانات حسابي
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

      {/* كروت الإحصائيات */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon="📚" label="كورساتي" value={totalCourses} hint={totalCourses > 0 ? "كورس مفعّل في حسابك" : "لسه مشترك في كورس"} tone="brand" />
        <StatCard icon="📈" label="متوسط التقدم" value={`${avgProgress}%`} hint="متوسط إنجازك في كل الكورسات" tone="emerald" />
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
          tone="amber"
        />
        <StatCard
          icon="🎓"
          label="شهاداتي"
          value={validCertificates.length}
          hint={claimableCertificates.length > 0 ? `${claimableCertificates.length} شهادة جاهزة للاستلام` : "شهاداتك الصادرة من الكورسات"}
          tone="violet"
        />
      </div>

      {/* كمّل من حيث وقفت */}
      {continueLearning && (
        <div className="mb-8 overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-l from-indigo-50 via-white to-violet-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-extrabold text-brand">▶️ كمّل من حيث وقفت</div>
              <h2 className="mt-1 line-clamp-1 text-lg font-black text-slate-900">{continueLearning.lesson_title}</h2>
              <div className="mt-1 text-xs font-bold text-slate-500">
                في كورس: {continueLearning.course_title} • آخر مشاهدة {formatCairoDateTime(continueLearning.last_viewed_at)}
              </div>
              <div className="mt-3 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-brand to-violet-500"
                    style={{ width: `${Math.min(100, Math.max(0, continueLearning.percent))}%` }}
                  />
                </div>
                <span className="text-xs font-black text-brand">{continueLearning.percent}%</span>
              </div>
            </div>
            <Link
              href={`/learn/${continueLearning.course_id}?lesson=${encodeURIComponent(continueLearning.lesson_id)}`}
              className="rounded-xl bg-brand px-5 py-2.5 text-sm font-extrabold text-white hover:bg-brand-dark"
            >
              أكمل الدرس ←
            </Link>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* العمود الرئيسي */}
        <div className="space-y-8 lg:col-span-2">
          {/* الامتحانات */}
          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-slate-900">📝 امتحاناتي</h2>
              {(availableExams.length > 0 || completedExams.length > 0 || pendingExams.length > 0) && (
                <span className="text-[11px] font-bold text-slate-400">
                  متاح {availableExams.length} • مكتمل {completedExams.length}
                  {pendingExams.length > 0 ? ` • قيد المراجعة ${pendingExams.length}` : ""}
                </span>
              )}
            </div>

            {examResults.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                لسه مفيش امتحانات منشورة في كورساتك.
              </div>
            ) : (
              <div className="space-y-2.5">
                {[...availableExams, ...pendingExams, ...completedExams].slice(0, 6).map((exam) => {
                  const canTry = availableExams.includes(exam);
                  return (
                    <Link
                      key={exam.quiz_id}
                      href={`/learn/${exam.course_id}/quiz/${exam.quiz_id}`}
                      className="card-hover flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="line-clamp-1 text-sm font-extrabold text-slate-900">{exam.title}</div>
                        <div className="mt-0.5 text-[11px] font-bold text-slate-400">
                          {exam.course_title} • {exam.questions_count} سؤال • {exam.max_attempts} محاولة
                          {exam.status === "released" ? ` • ${examScoreText(exam)}` : exam.status === "pending_review" ? ` • ${examScoreText(exam)}` : ""}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                          canTry
                            ? "bg-brand/10 text-brand"
                            : exam.status === "pending_review"
                              ? "bg-amber-50 text-amber-700"
                              : exam.passed
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {canTry
                          ? `ابدأ ← (${Math.max(0, exam.max_attempts - exam.attempts_count)} متبقي)`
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
                  <div className="text-center text-[11px] font-bold text-slate-400">وفيه كمان {examResults.length - 6} امتحان — افتح الكورس لعرض الكل.</div>
                )}
              </div>
            )}
          </section>

          {/* الواجبات */}
          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-slate-900">📋 واجباتي</h2>
              {assignments.length > 0 && (
                <span className="text-[11px] font-bold text-slate-400">
                  {remainingAssignments.length > 0 ? `${remainingAssignments.length} واجب محتاج تسليم` : "كل الواجبات متسلّمة ✅"}
                </span>
              )}
            </div>
            {assignments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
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
                      className="card-hover flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="line-clamp-1 text-sm font-extrabold text-slate-900">{a.title}</div>
                        <div className="mt-0.5 text-[11px] font-bold text-slate-400">
                          {a.course_title}
                          {a.due_at ? ` • التسليم ${formatCairoDateTime(a.due_at)}` : " • مفيش موعد نهائي"}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                          a.submission_status === "graded"
                            ? "bg-emerald-50 text-emerald-700"
                            : a.submission_status === "submitted"
                              ? "bg-indigo-50 text-brand"
                              : overdue
                                ? "bg-rose-50 text-rose-600"
                                : "bg-amber-50 text-amber-700"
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
                  <div className="text-center text-[11px] font-bold text-slate-400">وفيه {assignments.length - 6} واجب تاني جوه الكورسات.</div>
                )}
              </div>
            )}
          </section>

          {/* كورساتي */}
          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-slate-900">📚 كورساتي</h2>
              {totalCourses > 0 && <span className="text-[11px] font-bold text-slate-400">{totalCourses} كورس</span>}
            </div>

            {enrollments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <div className="text-4xl">📚</div>
                <h3 className="mt-3 text-base font-extrabold text-slate-900">لسه مشترك في أي كورس</h3>
                <p className="mt-1 text-sm text-slate-500">تصفّح الكورسات وابدأ أول رحلة تعلم ليك</p>
                <Link href="/courses" className="mt-5 inline-block rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
                  تصفّح الكورسات
                </Link>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {enrollments.map((enr) => {
                  const c = enr.course;
                  if (!c) return null;
                  const gradient = gradientFor(c.id + c.title);
                  const pr = progress[c.id] ?? { total: 0, completed: 0, percent: 0 };
                  const courseExams = examResults.filter((x) => x.course_id === c.id);
                  return (
                    <div key={enr.id} className="card-hover flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
                      <Link href={`/learn/${c.id}`} className="block">
                        <div className={`flex h-24 items-center justify-center bg-gradient-to-br ${gradient}`}>
                          {c.thumbnail_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={c.thumbnail_url} alt={c.title} className="h-full w-full object-cover" />
                          ) : (
                            <span className="text-3xl font-black text-white/25">{c.title.slice(0, 1)}</span>
                          )}
                        </div>
                        <div className="px-4 pt-4">
                          <h3 className="line-clamp-1 text-sm font-extrabold text-slate-900">{c.title}</h3>
                          <div className="mt-0.5 text-[11px] font-semibold text-slate-400">
                            {c.price ? formatPrice(Number(c.price)) : "مجاني"}
                            {courseExams.length > 0 ? ` • ${courseExams.length} امتحان` : ""}
                          </div>
                        </div>
                      </Link>

                      <div className="mt-2 flex-1 px-4">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                          <span>تقدمك</span>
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

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5">
                        <Link href={`/learn/${c.id}`} className="text-xs font-extrabold text-brand hover:underline">
                          {pr.completed > 0 || pr.percent > 0 ? "كمّل التعلم ←" : "ابدأ التعلم ←"}
                        </Link>
                        <Link
                          href={`/learn/${c.id}/progress`}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-600 transition hover:border-brand hover:text-brand"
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
        <aside className="space-y-8">
          {/* الإشعارات */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-slate-900">
                🔔 الإشعارات {unreadNotifications > 0 && <span className="mr-1 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-black text-white">{unreadNotifications}</span>}
              </h2>
              <Link href="/notifications" className="text-[11px] font-extrabold text-brand hover:underline">
                عرض الكل ←
              </Link>
            </div>
            {notifications.items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">مفيش إشعارات لسه.</div>
            ) : (
              <ul className="space-y-2">
                {notifications.items.slice(0, 5).map((n) => {
                  const inner = (
                    <div className={`flex items-start gap-2.5 rounded-xl px-2.5 py-2 transition ${n.read_at ? "bg-white" : "bg-indigo-50/60"}`}>
                      <span className="mt-0.5 text-base" aria-hidden>
                        {notificationIcon(n.type)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className={`line-clamp-1 text-xs ${n.read_at ? "font-bold text-slate-700" : "font-extrabold text-slate-900"}`}>{n.title}</span>
                          {!n.read_at && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="غير مقروء" />}
                        </div>
                        {n.body && <p className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-slate-500">{n.body}</p>}
                        <div className="mt-1 text-[10px] font-semibold text-slate-400">{formatNotificationTime(n.created_at)}</div>
                      </div>
                    </div>
                  );
                  return (
                    <li key={n.id}>
                      {isSafeInternalLink(n.link) ? (
                        <Link href={n.link} className="block hover:bg-slate-50 rounded-xl">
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
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-slate-900">🎓 شهاداتي</h2>
              <Link href="/certificates" className="text-[11px] font-extrabold text-brand hover:underline">
                كل الشهادات ←
              </Link>
            </div>
            {certificates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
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
                        <li key={c.course_id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                          <div className="line-clamp-1 text-xs font-extrabold text-slate-900">{c.course_title}</div>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-slate-500">
                              {st === "valid" ? "سارية ✅" : "ملغاة"} • {formatCairoDateTime(c.certificate.issued_at)}
                            </span>
                            <Link href={`/certificates/${c.certificate.id}`} className="rounded-lg bg-brand px-2.5 py-1 text-[10px] font-extrabold text-white hover:bg-brand-dark">
                              عرض / تحميل
                            </Link>
                          </div>
                        </li>
                      );
                    }
                    if (c.eligibility?.eligible) {
                      return (
                        <li key={c.course_id} className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                          <div className="line-clamp-1 text-xs font-extrabold text-slate-900">{c.course_title}</div>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-emerald-700">مستحق للشهادة 🎉</span>
                            <Link href="/certificates" className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-extrabold text-white hover:bg-emerald-700">
                              استلمها
                            </Link>
                          </div>
                        </li>
                      );
                    }
                    return (
                      <li key={c.course_id} className="rounded-xl border border-slate-100 bg-white p-3">
                        <div className="line-clamp-1 text-xs font-extrabold text-slate-900">{c.course_title}</div>
                        <div className="mt-1 text-[10px] font-bold text-slate-500">{eligibilityReasonLabel(c.eligibility?.reason)}</div>
                        {eligibilityProgressText(c.eligibility) && (
                          <div className="mt-0.5 text-[10px] font-semibold text-slate-400">{eligibilityProgressText(c.eligibility)}</div>
                        )}
                      </li>
                    );
                  })}
              </ul>
            )}
          </section>

          {/* آخر الكورسات اللي فتحتها */}
          {recentCourses.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-black text-slate-900">🕘 آخر الكورسات</h2>
              </div>
              <ul className="space-y-2">
                {recentCourses.map((rc) => (
                  <li key={rc.course_id}>
                    <Link href={`/learn/${rc.course_id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-slate-50">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand/15 to-violet-500/15 text-sm font-black text-brand">
                        {rc.course_title.slice(0, 1)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block line-clamp-1 text-xs font-extrabold text-slate-800">{rc.course_title}</span>
                        <span className="block text-[10px] font-bold text-slate-400">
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
  );
}
