import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getLearnData } from "@/lib/queries";
import { getMyCourseProgress, type CourseResultRow } from "@/lib/progress";
import { formatDate, formatDateTime, lessonTypeLabels } from "@/lib/format";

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
        <h1 className="mt-4 text-2xl font-black text-slate-900">الكورس ده مش متاح لحسابك</h1>
        <p className="mt-2 text-sm leading-7 text-slate-500">
          عشان تشوف تقدمك في الكورس لازم تكون مشترك فيه.
        </p>
        <Link href="/dashboard" className="mt-6 inline-block rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
          ← رجوع لكورساتي
        </Link>
      </div>
    );
  }

  const { sections, course } = data;
  const flat = sections.flatMap((s) => s.lessons);
  const totalLessons = flat.length;

  const { lessons: progressRows, results, progressError, resultsError } = await getMyCourseProgress(courseId);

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
      ? Math.round(releasedRows.reduce((sum, r) => sum + Number(r.percent ?? 0), 0) / releasedRows.length)
      : null;
  const passedCount = quizRows.filter((r) => r.passed === true).length;
  const pendingReviewCount = quizRows.filter((r) => r.status === "pending_review").length;

  for (const r of quizRows) {
    if (r.submitted_at && (!lastActivity || r.submitted_at > lastActivity)) lastActivity = r.submitted_at;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/learn/${courseId}`} className="text-xs font-bold text-slate-400 hover:text-brand">
            ← رجوع للكورس
          </Link>
          <h1 className="mt-1 text-2xl font-black text-slate-900">📊 تقدمي ودرجاتي</h1>
          <p className="mt-0.5 text-sm font-bold text-slate-500">{course.title}</p>
        </div>
        <Link
          href={nextLesson ? `/learn/${courseId}?lesson=${nextLesson.id}` : `/learn/${courseId}`}
          className="rounded-xl bg-brand px-5 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-brand-dark"
        >
          {nextLesson ? "▶️ كمّل من حيث وقفت" : "↩️ رجوع للكورس"}
        </Link>
      </div>

      {session.isDemo && (
        <p className="mb-5 rounded-2xl bg-slate-50 px-4 py-3 text-xs font-semibold leading-6 text-slate-500">
          🧪 ده حساب تجريبي — سجّل حساب طالب حقيقي عشان تتابع الدروس اللي خلصتها ودرجات امتحاناتك.
        </p>
      )}

      {progressError && (
        <p className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold leading-7 text-amber-800">
          ⚠️ متابعة الدروس محتاجة تحديث قاعدة البيانات — شغّل ملف <span dir="ltr">patch_platform_updates.sql</span> في Supabase SQL Editor مرة واحدة.
        </p>
      )}

      {/* ملخص التقدم */}
      <div className="rounded-3xl border border-indigo-100 bg-gradient-to-l from-indigo-50 via-violet-50 to-white p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold text-indigo-700">نسبة إنجاز الكورس</div>
            <div className="mt-1 text-4xl font-black text-brand">{percent}%</div>
            <div className="mt-1 text-xs font-bold text-slate-500">
              خلّصت {completedCount} من {totalLessons} درس
            </div>
          </div>
          <div className="text-left text-[11px] font-semibold text-slate-500">
            {lastActivity ? (
              <span>آخر نشاط: {formatDateTime(lastActivity)}</span>
            ) : (
              <span>لسه معملتش أي نشاط في الكورس</span>
            )}
          </div>
        </div>
        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-white/80">
          <div
            className="h-full rounded-full bg-gradient-to-l from-brand via-violet-500 to-amber-400 transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon="📚" label="دروس مكتملة" value={`${completedCount} / ${totalLessons}`} cls="text-slate-900" />
        <StatCard icon="📝" label="امتحانات محلولة" value={`${attemptedCount} / ${quizRows.length}`} cls="text-slate-900" />
        <StatCard
          icon="🎯"
          label="متوسط الدرجات"
          value={avgPercent === null ? "—" : `${avgPercent}%`}
          cls="text-brand"
        />
        <StatCard icon="🏆" label="امتحانات ناجحة" value={`${passedCount}`} cls="text-emerald-600" />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-5">
        {/* الدروس */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-lg font-black text-slate-900">📚 الدروس</h2>
            <span className="text-xs font-bold text-slate-400">{completedCount} من {totalLessons} مكتمل</span>
          </div>

          {totalLessons === 0 ? (
            <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">الكورس لسه مفيهوش دروس.</p>
          ) : (
            <div className="space-y-4">
              {sections.map((sec, si) => (
                <div key={sec.id}>
                  <div className="mb-1.5 flex items-center justify-between px-1 text-xs font-extrabold text-slate-500">
                    <span>
                      <span className="ml-1 text-brand">{String(si + 1).padStart(2, "0")}</span> {sec.title}
                    </span>
                    <span>{sec.lessons.length} دروس</span>
                  </div>
                  <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                    {sec.lessons.map((l) => {
                      const doneAt = completed[l.id];
                      const seenAt = viewed[l.id];
                      return (
                        <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-3">
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-50 text-base">
                              {doneAt ? "✅" : seenAt ? "👁️" : l.type === "video" ? "▶️" : l.type === "pdf" ? "📄" : "📝"}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-extrabold text-slate-900">{l.title}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-400">
                                <span>{lessonTypeLabels[l.type] ?? l.type}</span>
                                {doneAt ? (
                                  <>
                                    <span>•</span>
                                    <span className="text-emerald-600">خلصته {formatDate(doneAt)}</span>
                                  </>
                                ) : seenAt ? (
                                  <>
                                    <span>•</span>
                                    <span className="text-amber-600">فتحته {formatDate(seenAt)} — لسه مكملتوش</span>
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
                            className="shrink-0 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-extrabold text-slate-600 transition hover:border-brand hover:text-brand"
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
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-lg font-black text-slate-900">📝 الامتحانات</h2>
            {pendingReviewCount > 0 && (
              <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-700">
                {pendingReviewCount} مستني المراجعة
              </span>
            )}
          </div>

          {quizRows.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">لسه مفيش امتحانات منشورة في الكورس ده.</p>
          ) : (
            <ul className="space-y-3">
              {quizRows.map((r) => (
                <li key={r.quiz_id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold leading-6 text-slate-900">{r.title}</div>
                      <div className="mt-0.5 text-[11px] font-semibold text-slate-400">
                        {r.questions_count} سؤال • النجاح {r.pass_percent}%
                      </div>
                    </div>
                    <StatusBadge row={r} />
                  </div>

                  {r.status === "released" && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                          r.passed ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"
                        }`}
                      >
                        {r.percent !== null ? `${Math.round(Number(r.percent))}%` : "—"}
                        {r.score !== null && r.max_score !== null && r.max_score > 0
                          ? ` (${Number(r.score)} من ${Number(r.max_score)})`
                          : ""}
                      </span>
                      <span className={`text-[11px] font-extrabold ${r.passed ? "text-emerald-600" : "text-rose-500"}`}>
                        {r.passed ? "ناجح 🎉" : "محتاج تعيد المحاولة"}
                      </span>
                    </div>
                  )}

                  {r.status === "pending_review" && (
                    <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold leading-5 text-amber-700">
                      سلمت الامتحان — الدرجة هتظهر بعد ما المدرس يراجع إجاباتك ويعتمد النتيجة.
                    </p>
                  )}

                  {r.status === "not_attempted" && (
                    <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold leading-5 text-slate-500">
                      لسه محلتهوش — تقدر تحله مرة واحدة بس.
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-400">
                    <span>
                      {r.status === "released" && r.released_at
                        ? `اتعرضت ${formatDate(r.released_at)}`
                        : r.submitted_at
                          ? `اتسلّم ${formatDate(r.submitted_at)}`
                          : ""}
                    </span>
                    <Link
                      href={`/learn/${courseId}/quiz/${r.quiz_id}`}
                      className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-extrabold text-slate-600 transition hover:border-brand hover:text-brand"
                    >
                      {r.status === "not_attempted" ? "ابدأ الامتحان ←" : "عرض الامتحان ←"}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {resultsError && (
            <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold leading-5 text-amber-700">
              ⚠️ تفاصيل الدرجات الكاملة هتظهر بعد تشغيل <span dir="ltr">patch_platform_updates.sql</span> في Supabase.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, cls }: { icon: string; label: string; value: string; cls: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="text-xl">{icon}</div>
      <div className={`mt-2 text-xl font-black ${cls}`}>{value}</div>
      <div className="mt-0.5 text-xs font-bold text-slate-500">{label}</div>
    </div>
  );
}

function StatusBadge({ row }: { row: CourseResultRow }) {
  if (row.status === "released") {
    return row.passed ? (
      <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-extrabold text-emerald-700">ناجح ✓</span>
    ) : (
      <span className="shrink-0 rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-extrabold text-rose-600">لم ينجح</span>
    );
  }
  if (row.status === "pending_review") {
    return <span className="shrink-0 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-extrabold text-amber-700">مستني المراجعة ⏳</span>;
  }
  return <span className="shrink-0 rounded-lg bg-indigo-50 px-2 py-1 text-[10px] font-extrabold text-brand">جديد</span>;
}
