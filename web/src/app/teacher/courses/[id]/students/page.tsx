import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getTeacherCourseStudents, type TeacherStudentQuizRow } from "@/lib/services/progress";
import { formatDate, formatDateTime } from "@/lib/utils/format";
import { normalizeEgyptPhone, toE164 } from "@/lib/utils/phone";

type Params = Promise<{ id: string }>;

function whatsappHref(raw: string | null): string | null {
  const local = normalizeEgyptPhone(raw);
  if (!local) return null;
  return `https://wa.me/${toE164(local).slice(1)}`;
}

export default async function TeacherCourseStudentsPage({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.profile.role !== "teacher") redirect("/dashboard");

  const data = await getTeacherCourseStudents(id, session.userId);
  if (!data) {
    return (
      <div className="space-y-4">
        <Link href="/teacher" className="text-xs font-bold text-uf-ink-3 hover:text-uf-brand-ink">
          ← رجوع للوحة المدرس
        </Link>
        <div className="rounded-uf-xl border border-uf-warning/25 bg-uf-warning-soft p-8 text-center">
          <div className="text-4xl">🔒</div>
          <h2 className="mt-3 text-lg font-black text-uf-ink">
            مش قادرين نعرض متابعة الطلبة للكورس ده
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm font-semibold leading-7 text-uf-ink-2">
            الكورس ده مش موجود أو مش تابع لحسابك — اختار الكورس من لوحة المدرس وشوف الطلبة المشتركين
            فيه من هناك.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/teacher"
              className="rounded-xl bg-uf-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover"
            >
              الذهاب للوحة المدرس
            </Link>
            <Link
              href="/notifications"
              className="rounded-xl border border-uf-border bg-uf-surface px-5 py-2.5 text-xs font-extrabold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
            >
              الإشعارات
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { course, lessons, students, schemaWarning } = data;
  const avgPercent =
    students.length > 0
      ? Math.round(students.reduce((sum, s) => sum + s.percent, 0) / students.length)
      : 0;
  const finishedCount = students.filter((s) => s.lessons_total > 0 && s.percent === 100).length;
  const pendingReviewCount = students.reduce(
    (n, s) => n + s.quizzes.filter((q) => q.status === "pending_review").length,
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href={`/teacher/courses/${id}`}
            className="text-xs font-bold text-uf-ink-3 hover:text-uf-brand-ink"
          >
            ← رجوع لإدارة الكورس
          </Link>
          <h2 className="mt-1 text-xl font-black text-uf-ink">👥 متابعة الطلبة</h2>
          <p className="mt-1 text-sm font-semibold text-uf-ink-3">
            {course.title} — شوف كل طالب اشترى الكورس عمل إيه ووصل لفين.
          </p>
        </div>
        <Link
          href={`/teacher/courses/${id}`}
          className="rounded-xl border border-uf-border bg-uf-surface px-4 py-2 text-xs font-bold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
        >
          إدارة الكورس
        </Link>
      </div>

      {session.isDemo && (
        <p className="rounded-uf-xl bg-uf-surface-muted px-4 py-3 text-xs font-semibold leading-6 text-uf-ink-3">
          🧪 ده وضع تجريبي — الطلبة الحقيقيين وتقدمهم هيظهروا بعد ربط Supabase.
        </p>
      )}

      {schemaWarning && (
        <p className="rounded-uf-xl border border-uf-warning/25 bg-uf-warning-soft px-4 py-3 text-sm font-semibold leading-7 text-uf-warning">
          ⚠️ بعض بيانات المتابعة لسه مش متفعّلة — شغّل ملفي{" "}
          <span dir="ltr">patch_platform_updates.sql</span> و{" "}
          <span dir="ltr">patch_quiz_review.sql</span> في Supabase SQL Editor مرة واحدة.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon="👥" label="طالب مشترك" value={String(students.length)} cls="text-uf-ink" />
        <StatCard
          icon="📈"
          label="متوسط الإنجاز"
          value={`${avgPercent}%`}
          cls="text-uf-brand-ink"
        />
        <StatCard
          icon="🎓"
          label="خلّصوا الكورس"
          value={String(finishedCount)}
          cls="text-uf-teal-ink"
        />
        <StatCard
          icon="⏳"
          label="امتحانات مستنية مراجعتك"
          value={String(pendingReviewCount)}
          cls="text-uf-warning"
        />
      </div>

      {students.length === 0 ? (
        <div className="rounded-uf-xl border border-dashed border-uf-border bg-uf-surface p-12 text-center">
          <div className="text-4xl">👥</div>
          <h3 className="mt-3 text-lg font-extrabold text-uf-ink">لسه محدش اشترى الكورس</h3>
          <p className="mt-1 text-sm text-uf-ink-3">
            أول ما طالب يشتري الكورس ويتفعّل، هيظهر هنا وتقدر تتابع تقدمه.
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {students.map((s) => {
            const studentWa = whatsappHref(s.phone);
            const guardianWa = whatsappHref(s.guardian_phone);
            const viewedOnly = s.lessons_viewed - s.lessons_completed;
            return (
              <li
                key={s.enrollment_id}
                className="rounded-uf-xl border border-uf-border bg-uf-surface p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-uf-xl bg-gradient-to-br from-uf-brand to-uf-teal text-base font-black text-white">
                      {s.full_name.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-uf-ink">{s.full_name}</h3>
                        {s.lessons_total > 0 && s.percent === 100 && (
                          <span className="rounded-lg bg-uf-teal-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-teal-ink">
                            خلّص الكورس 🎉
                          </span>
                        )}
                        {s.percent > 0 && s.percent < 100 && (
                          <span className="rounded-lg bg-uf-brand-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-brand-ink">
                            في الطريق
                          </span>
                        )}
                        {s.percent === 0 && (
                          <span className="rounded-lg bg-uf-surface-muted px-2 py-0.5 text-[10px] font-extrabold text-uf-ink-3">
                            لسه مبدأش
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-uf-ink-3">
                        <span>اشترك {formatDate(s.enrolled_at)}</span>
                        {s.email && <span dir="ltr">📧 {s.email}</span>}
                        {s.phone && <span dir="ltr">📱 {s.phone}</span>}
                        <span dir="ltr">
                          👨‍👩‍👦 ولي الأمر: {s.guardian_phone ? s.guardian_phone : "—"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {studentWa && (
                      <a
                        href={studentWa}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl border border-uf-teal/30 bg-uf-teal-soft px-3 py-2 text-[11px] font-extrabold text-uf-teal-ink hover:bg-uf-teal-soft"
                      >
                        واتساب الطالب
                      </a>
                    )}
                    {guardianWa && (
                      <a
                        href={guardianWa}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl border border-uf-teal/30 bg-uf-teal-soft px-3 py-2 text-[11px] font-extrabold text-uf-teal-ink hover:bg-uf-teal-soft"
                      >
                        واتساب ولي الأمر
                      </a>
                    )}
                  </div>
                </div>

                {/* شريط التقدم */}
                <div className="mt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-uf-ink-2">
                    <span>
                      خلّص <span className="text-uf-brand-ink">{s.lessons_completed}</span> من{" "}
                      {s.lessons_total} درس
                      {viewedOnly > 0 && (
                        <span className="mr-2 text-[11px] font-semibold text-uf-warning">
                          (فتح {viewedOnly} درس لسه مكملهمش)
                        </span>
                      )}
                    </span>
                    <span className="text-uf-brand-ink">{s.percent}%</span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-uf-surface-muted">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-uf-brand to-uf-teal transition-all"
                      style={{ width: `${s.percent}%` }}
                    />
                  </div>
                  <div className="mt-1.5 text-[11px] font-semibold text-uf-ink-3">
                    آخر نشاط: {s.last_activity_at ? formatDateTime(s.last_activity_at) : "—"}
                  </div>
                </div>

                {/* ملخص الامتحانات */}
                {s.quizzes.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {s.quizzes.map((q) => (
                      <Link
                        key={q.quiz_id}
                        href={`/teacher/quizzes/${q.quiz_id}`}
                        className={`rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition hover:opacity-90 ${quizChipCls(q)}`}
                      >
                        📝 {q.title}: {quizChipText(q)}
                      </Link>
                    ))}
                  </div>
                )}

                {/* تفاصيل درس بدرس */}
                <details className="mt-4 rounded-uf-xl border border-uf-border bg-uf-surface-muted">
                  <summary className="cursor-pointer select-none px-4 py-3 text-xs font-extrabold text-uf-brand-ink hover:underline">
                    تفاصيل الدروس والامتحانات ({Object.keys(s.completed).length} درس مكتمل)
                  </summary>
                  <div className="grid gap-4 border-t border-uf-border p-4 lg:grid-cols-2">
                    <div>
                      <h4 className="mb-2 text-xs font-black text-uf-ink">📚 الدروس</h4>
                      {lessons.length === 0 ? (
                        <p className="text-xs text-uf-ink-3">مفيش دروس في الكورس.</p>
                      ) : (
                        <ul className="space-y-1">
                          {lessons.map((l) => {
                            const doneAt = s.completed[l.id];
                            const seenAt = s.viewed[l.id];
                            return (
                              <li
                                key={l.id}
                                className="flex items-center justify-between gap-2 rounded-xl bg-uf-surface px-3 py-2 text-xs"
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  <span>{doneAt ? "✅" : seenAt ? "👁️" : "⬜"}</span>
                                  <span className="min-w-0">
                                    <span
                                      className={`block truncate font-bold ${doneAt ? "text-uf-ink-2" : seenAt ? "text-uf-ink-2" : "text-uf-ink-3"}`}
                                    >
                                      {l.title}
                                    </span>
                                    {l.section_title && (
                                      <span className="block truncate text-[10px] font-semibold text-uf-ink-3">
                                        {l.section_title}
                                      </span>
                                    )}
                                  </span>
                                </span>
                                <span className="shrink-0 text-[10px] font-semibold text-uf-ink-3">
                                  {doneAt
                                    ? `خلصه ${formatDate(doneAt)}`
                                    : seenAt
                                      ? `فتحه ${formatDate(seenAt)}`
                                      : "لسه مفتحوش"}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    <div>
                      <h4 className="mb-2 text-xs font-black text-uf-ink">📝 الامتحانات</h4>
                      {s.quizzes.length === 0 ? (
                        <p className="text-xs text-uf-ink-3">مفيش امتحانات منشورة في الكورس.</p>
                      ) : (
                        <ul className="space-y-1">
                          {s.quizzes.map((q) => (
                            <li
                              key={q.quiz_id}
                              className="rounded-xl bg-uf-surface px-3 py-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate font-bold text-uf-ink-2">{q.title}</span>
                                <span
                                  className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-extrabold ${quizChipCls(q)}`}
                                >
                                  {quizChipText(q)}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[10px] font-semibold text-uf-ink-3">
                                {q.submitted_at && (
                                  <span>سلّم {formatDateTime(q.submitted_at)}</span>
                                )}
                                {q.status === "released" &&
                                  q.score !== null &&
                                  q.max_score !== null && (
                                    <span className="text-uf-ink-3">
                                      الدرجة {Number(q.score)} من {Number(q.max_score)}
                                    </span>
                                  )}
                                {q.status === "pending_review" && (
                                  <span className="text-uf-warning">
                                    مستني مراجعتك واعتماد النتيجة
                                  </span>
                                )}
                                {q.status === "not_attempted" && <span>لسه محلوش</span>}
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                      {s.quizzes.some((q) => q.status === "pending_review") && (
                        <p className="mt-2 rounded-xl bg-uf-warning-soft px-3 py-2 text-[11px] font-semibold leading-5 text-uf-warning">
                          في امتحانات مستنية مراجعتك — ادخل على الامتحان من الشريط اللي فوق وصحّح
                          المقالي واعتمد النتيجة.
                        </p>
                      )}
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  cls,
}: {
  icon: string;
  label: string;
  value: string;
  cls: string;
}) {
  return (
    <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-4">
      <div className="text-xl">{icon}</div>
      <div className={`mt-2 text-2xl font-black ${cls}`}>{value}</div>
      <div className="mt-0.5 text-xs font-bold text-uf-ink-3">{label}</div>
    </div>
  );
}

function quizChipText(q: TeacherStudentQuizRow): string {
  if (q.status === "released") {
    const pct = q.percent !== null ? `${Math.round(Number(q.percent))}%` : "—";
    return `${pct} ${q.passed ? "ناجح ✓" : "لم ينجح"}`;
  }
  if (q.status === "pending_review") return "مستني مراجعتك ⏳";
  return "لسه محلوش";
}

function quizChipCls(q: TeacherStudentQuizRow): string {
  if (q.status === "released") {
    return q.passed
      ? "border-uf-teal/30 bg-uf-teal-soft text-uf-teal-ink"
      : "border-uf-danger/25 bg-uf-danger-soft text-uf-danger";
  }
  if (q.status === "pending_review")
    return "border-uf-warning/25 bg-uf-warning-soft text-uf-warning";
  return "border-uf-border bg-uf-surface text-uf-ink-3";
}
