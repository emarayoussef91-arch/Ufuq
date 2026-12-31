import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getLearnData } from "@/lib/services/queries";
import { getMyCourseProgress, type CourseResultRow } from "@/lib/services/progress";
import { formatDate, formatDateTime, lessonTypeLabels } from "@/lib/utils/format";

type Params = Promise<{ courseId: string }>;

export default async function CourseProgressPage({ params }: { params: Params }) {
  await connection();
  const { courseId } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=/learn/${courseId}/progress`);

  const data = await getLearnData(courseId);
  if (data.status === "notfound") notFound();
  if (data.status === "forbidden") {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="text-5xl">🔒</div>
        <h1 className="mt-4 text-2xl font-black text-uf-ink">الكورس ده مش متاح لحسابك</h1>
        <p className="mt-2 text-sm leading-7 text-uf-ink-3">
          عشان تشوف تقدمك في الكورس لازم تكون مشترك فيه.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-block rounded-xl bg-uf-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-uf-brand-hover"
        >
          ← رجوع لكورساتي
        </Link>
      </div>
    );
  }

  const { sections, course } = data;
  const flat = sections.flatMap((s) => s.lessons);
  const totalLessons = flat.length;

  const {
    lessons: progressRows,
    results,
    progressError,
    resultsError,
  } = await getMyCourseProgress(courseId);

  const completed: Record<string, string> = {};
  const viewed: Record<string, string> = {};
  let lastActivity: string | null = null;
  for (const p of progressRows) {
    if (p.last_viewed_at) {
      viewed[p.lesson_id] = p.last_viewed_at;
      if (!lastActivity || p.last_viewed_at > lastActivity) lastActivity = p.last_viewed_at;
    }
    if (p.completed_at) {
      completed[p.lesson_id] = p.completed_at;
      if (!lastActivity || p.completed_at > lastActivity) lastActivity = p.completed_at;
    }
  }

  const completedCount = flat.filter((l) => Boolean(completed[l.id])).length;
  const percent = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
  const nextLesson = flat.find((l) => !completed[l.id]) ?? null;

  // لو RPC النتائج مش متشغّل بعد، نعرض ملخص الكويزات المتاح بدل ما الصفحة تبقى فاضية
  const quizRows: CourseResultRow[] = resultsError
    ? data.quizzes.map((q) => {
        const attempts = Number(q.attempts_count ?? 0);
        const pending = Boolean(q.pending_review);
        const hasScore = q.best_percent !== null && q.best_percent !== undefined;
        const status: CourseResultRow["status"] = pending
          ? "pending_review"
          : hasScore
            ? "released"
            : attempts > 0
              ? "pending_review"
              : "not_attempted";
        return {
          quiz_id: q.id,
          title: q.title,
          pass_percent: q.pass_percent,
          questions_count: Number(q.questions_count ?? 0),
          status,
          score: null,
          max_score: null,
          percent: hasScore && !pending ? Number(q.best_percent) : null,
          passed: hasScore && !pending ? Boolean(q.passed) : null,
          submitted_at: null,
          released_at: null,
        };
      })
    : results;

  const attemptedCount = quizRows.filter((r) => r.status !== "not_attempted").length;
  const releasedRows = quizRows.filter((r) => r.status === "released" && r.percent !== null);
  const avgPercent =
    releasedRows.length > 0
      ? Math.round(
          releasedRows.reduce((sum, r) => sum + Number(r.percent ?? 0), 0) / releasedRows.length,
        )
      : null;
  const passedCount = quizRows.filter((r) => r.passed === true).length;
  const pendingReviewCount = quizRows.filter((r) => r.status === "pending_review").length;

  for (const r of quizRows) {
    if (r.submitted_at && (!lastActivity || r.submitted_at > lastActivity))
      lastActivity = r.submitted_at;
  }

  return (
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-5xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <nav
            aria-label="مسار التصفح"
            className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/dashboard" className="rounded transition-colors hover:text-white">
              لوحة التحكم
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              href={`/learn/${courseId}`}
              className="rounded transition-colors hover:text-white"
            >
              الكورس
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">تقدمي ودرجاتي</span>
          </nav>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-[clamp(1.7rem,3.6vw,2.4rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
                📊 تقدمي ودرجاتي
              </h1>
              <p className="mt-2 text-sm font-medium text-[#b6c5db]">
                <bdi>{course.title}</bdi>
              </p>
            </div>
            <Link
              href={
                nextLesson ? `/learn/${courseId}?lesson=${nextLesson.id}` : `/learn/${courseId}`
              }
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-[13px] bg-white px-5 text-sm font-extrabold text-[#0f1b31] shadow-[0_14px_30px_-14px_rgba(0,0,0,.6)] transition-[transform,background-color] duration-200 hover:-translate-y-px hover:bg-[#edf2ff]"
            >
              {nextLesson ? "▶️ كمّل من حيث وقفت" : "↩️ رجوع للكورس"}
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {session.isDemo && (
          <p className="mb-5 rounded-uf-xl bg-uf-surface-muted px-4 py-3 text-xs font-semibold leading-6 text-uf-ink-3">
            🧪 ده حساب تجريبي — سجّل حساب طالب حقيقي عشان تتابع الدروس اللي خلصتها ودرجات امتحاناتك.
          </p>
        )}

        {progressError && (
          <p className="mb-5 rounded-uf-xl border border-uf-warning/25 bg-uf-warning-soft px-4 py-3 text-sm font-semibold leading-7 text-uf-warning">
            ⚠️ متابعة الدروس محتاجة تحديث قاعدة البيانات — شغّل ملف{" "}
            <span dir="ltr">patch_platform_updates.sql</span> في Supabase SQL Editor مرة واحدة.
          </p>
        )}

        {/* ملخص التقدم */}
        <div className="rounded-uf-2xl border border-uf-brand/25 bg-gradient-to-l from-uf-brand-soft via-uf-surface to-uf-surface p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold text-uf-brand-ink">نسبة إنجاز الكورس</div>
              <div className="mt-1 text-4xl font-black text-uf-brand-ink">{percent}%</div>
              <div className="mt-1 text-xs font-bold text-uf-ink-3">
                خلّصت {completedCount} من {totalLessons} درس
              </div>
            </div>
            <div className="text-left text-[11px] font-semibold text-uf-ink-3">
              {lastActivity ? (
                <span>آخر نشاط: {formatDateTime(lastActivity)}</span>
              ) : (
                <span>لسه معملتش أي نشاط في الكورس</span>
              )}
            </div>
          </div>
          <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-uf-surface">
            <div
              className="h-full rounded-full bg-gradient-to-l from-uf-brand via-uf-teal to-uf-gold transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            icon="📚"
            label="دروس مكتملة"
            value={`${completedCount} / ${totalLessons}`}
            cls="text-uf-ink"
          />
          <StatCard
            icon="📝"
            label="امتحانات محلولة"
            value={`${attemptedCount} / ${quizRows.length}`}
            cls="text-uf-ink"
          />
          <StatCard
            icon="🎯"
            label="متوسط الدرجات"
            value={avgPercent === null ? "—" : `${avgPercent}%`}
            cls="text-uf-brand-ink"
          />
          <StatCard
            icon="🏆"
            label="امتحانات ناجحة"
            value={`${passedCount}`}
            cls="text-uf-teal-ink"
          />
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-5">
          {/* الدروس */}
          <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 lg:col-span-3">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-uf-ink">📚 الدروس</h2>
              <span className="text-xs font-bold text-uf-ink-3">
                {completedCount} من {totalLessons} مكتمل
              </span>
            </div>

            {totalLessons === 0 ? (
              <p className="rounded-xl bg-uf-surface-muted px-4 py-3 text-sm text-uf-ink-3">
                الكورس لسه مفيهوش دروس.
              </p>
            ) : (
              <div className="space-y-4">
                {sections.map((sec, si) => (
                  <div key={sec.id}>
                    <div className="mb-1.5 flex items-center justify-between px-1 text-xs font-extrabold text-uf-ink-3">
                      <span>
                        <span className="ml-1 text-uf-brand-ink">
                          {String(si + 1).padStart(2, "0")}
                        </span>{" "}
                        {sec.title}
                      </span>
                      <span>{sec.lessons.length} دروس</span>
                    </div>
                    <ul className="divide-y divide-uf-border rounded-uf-xl border border-uf-border">
                      {sec.lessons.map((l) => {
                        const doneAt = completed[l.id];
                        const seenAt = viewed[l.id];
                        return (
                          <li
                            key={l.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-3"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-uf-surface-muted text-base">
                                {doneAt
                                  ? "✅"
                                  : seenAt
                                    ? "👁️"
                                    : l.type === "video"
                                      ? "▶️"
                                      : l.type === "pdf"
                                        ? "📄"
                                        : "📝"}
                              </span>
                              <div className="min-w-0">
                                <div className="truncate text-sm font-extrabold text-uf-ink">
                                  {l.title}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-uf-ink-3">
                                  <span>{lessonTypeLabels[l.type] ?? l.type}</span>
                                  {doneAt ? (
                                    <>
                                      <span>•</span>
                                      <span className="text-uf-teal-ink">
                                        خلصته {formatDate(doneAt)}
                                      </span>
                                    </>
                                  ) : seenAt ? (
                                    <>
                                      <span>•</span>
                                      <span className="text-uf-warning">
                                        فتحته {formatDate(seenAt)} — لسه مكملتوش
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span>•</span>
                                      <span>لسه مفتحتوش</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                            <Link
                              href={`/learn/${courseId}?lesson=${l.id}`}
                              className="shrink-0 rounded-xl border border-uf-border px-3.5 py-2 text-xs font-extrabold text-uf-ink-2 transition hover:border-uf-brand hover:text-uf-brand-ink"
                            >
                              {doneAt ? "مراجعة" : seenAt ? "كمّل الدرس ←" : "فتح الدرس ←"}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* الامتحانات */}
          <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-uf-ink">📝 الامتحانات</h2>
              {pendingReviewCount > 0 && (
                <span className="rounded-lg bg-uf-warning-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-warning">
                  {pendingReviewCount} مستني المراجعة
                </span>
              )}
            </div>

            {quizRows.length === 0 ? (
              <p className="rounded-xl bg-uf-surface-muted px-4 py-3 text-sm text-uf-ink-3">
                لسه مفيش امتحانات منشورة في الكورس ده.
              </p>
            ) : (
              <ul className="space-y-3">
                {quizRows.map((r) => (
                  <li key={r.quiz_id} className="rounded-uf-xl border border-uf-border p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold leading-6 text-uf-ink">
                          {r.title}
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-uf-ink-3">
                          {r.questions_count} سؤال • النجاح {r.pass_percent}%
                        </div>
                      </div>
                      <StatusBadge row={r} />
                    </div>

                    {r.status === "released" && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                            r.passed
                              ? "bg-uf-teal-soft text-uf-teal-ink"
                              : "bg-uf-danger-soft text-uf-danger"
                          }`}
                        >
                          {r.percent !== null ? `${Math.round(Number(r.percent))}%` : "—"}
                          {r.score !== null && r.max_score !== null && r.max_score > 0
                            ? ` (${Number(r.score)} من ${Number(r.max_score)})`
                            : ""}
                        </span>
                        <span
                          className={`text-[11px] font-extrabold ${r.passed ? "text-uf-teal-ink" : "text-uf-danger"}`}
                        >
                          {r.passed ? "ناجح 🎉" : "محتاج تعيد المحاولة"}
                        </span>
                      </div>
                    )}

                    {r.status === "pending_review" && (
                      <p className="mt-3 rounded-xl bg-uf-warning-soft px-3 py-2 text-[11px] font-semibold leading-5 text-uf-warning">
                        سلمت الامتحان — الدرجة هتظهر بعد ما المدرس يراجع إجاباتك ويعتمد النتيجة.
                      </p>
                    )}

                    {r.status === "not_attempted" && (
                      <p className="mt-3 rounded-xl bg-uf-surface-muted px-3 py-2 text-[11px] font-semibold leading-5 text-uf-ink-3">
                        لسه محلتهوش — تقدر تحله مرة واحدة بس.
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-uf-ink-3">
                      <span>
                        {r.status === "released" && r.released_at
                          ? `اتعرضت ${formatDate(r.released_at)}`
                          : r.submitted_at
                            ? `اتسلّم ${formatDate(r.submitted_at)}`
                            : ""}
                      </span>
                      <Link
                        href={`/learn/${courseId}/quiz/${r.quiz_id}`}
                        className="rounded-xl border border-uf-border px-3.5 py-2 text-xs font-extrabold text-uf-ink-2 transition hover:border-uf-brand hover:text-uf-brand-ink"
                      >
                        {r.status === "not_attempted" ? "ابدأ الامتحان ←" : "عرض الامتحان ←"}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {resultsError && (
              <p className="mt-4 rounded-xl bg-uf-warning-soft px-3 py-2 text-[11px] font-semibold leading-5 text-uf-warning">
                ⚠️ تفاصيل الدرجات الكاملة هتظهر بعد تشغيل{" "}
                <span dir="ltr">patch_platform_updates.sql</span> في Supabase.
              </p>
            )}
          </section>
        </div>
      </div>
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
      <div className={`mt-2 text-xl font-black ${cls}`}>{value}</div>
      <div className="mt-0.5 text-xs font-bold text-uf-ink-3">{label}</div>
    </div>
  );
}

function StatusBadge({ row }: { row: CourseResultRow }) {
  if (row.status === "released") {
    return row.passed ? (
      <span className="shrink-0 rounded-lg bg-uf-teal-soft px-2 py-1 text-[10px] font-extrabold text-uf-teal-ink">
        ناجح ✓
      </span>
    ) : (
      <span className="shrink-0 rounded-lg bg-uf-danger-soft px-2 py-1 text-[10px] font-extrabold text-uf-danger">
        لم ينجح
      </span>
    );
  }
  if (row.status === "pending_review") {
    return (
      <span className="shrink-0 rounded-lg bg-uf-warning-soft px-2 py-1 text-[10px] font-extrabold text-uf-warning">
        مستني المراجعة ⏳
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-lg bg-uf-brand-soft px-2 py-1 text-[10px] font-extrabold text-uf-brand-ink">
      جديد
    </span>
  );
}
