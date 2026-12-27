import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getTeacherCourseForEdit, getTeacherQuizDetail } from "@/lib/dashboard-queries";
import { formatDateTime } from "@/lib/format";
import QuizQuestionForm from "@/components/QuizQuestionForm";
import QuizImportForm from "@/components/QuizImportForm";
import ConfirmButton from "@/components/ConfirmButton";
import {
  deleteQuestionAction,
  deleteQuizAction,
  reviewQuizAttemptAction,
  updateQuizAction,
} from "@/app/teacher/actions";

type Params = Promise<{ id: string }>;
type Search = Promise<{ msg?: string; err?: string }>;

const letters = ["أ", "ب", "ج", "د", "هـ", "و"];

export default async function TeacherQuizPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  await connection();
  const { id } = await params;
  const { msg, err } = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login");

  const detail = await getTeacherQuizDetail(id, session.userId);
  if (!detail) notFound();
  const { quiz, course, questions, attempts } = detail;

  const courseData = await getTeacherCourseForEdit(course.id, session.userId);
  const lessons = courseData?.sections.flatMap((s) => s.lessons) ?? [];
  const totalPoints = questions.reduce((sum, q) => sum + Number(q.points), 0);
  const passCount = attempts.filter((a) => a.submitted_at !== null && a.passed).length;
  const waitingCount = attempts.filter((a) => a.submitted_at !== null && !a.results_released).length;
  const essayCount = questions.filter((q) => q.question_type === "essay").length;

  return (
    <div className="space-y-6">
      <Link href={`/teacher/courses/${course.id}`} className="text-xs font-bold text-slate-400 hover:text-brand">
        ← رجوع لإدارة الكورس
      </Link>

      {msg && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{err}</p>}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-brand">{course.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-black text-slate-900">📝 {quiz.title}</h2>
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                quiz.is_published ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"
              }`}
            >
              {quiz.is_published ? "منشور للطلبة" : "مسودة"}
            </span>
          </div>
          <p className="mt-1 text-xs font-semibold text-slate-400">
            {questions.length} سؤال {essayCount > 0 ? `(منهم ${essayCount} مقالي)` : ""} • إجمالي{" "}
            {totalPoints.toLocaleString("ar-EG")} درجة • النجاح {quiz.pass_percent}% • {attempts.length} محاولة ({passCount}{" "}
            ناجح)
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-400">
            🔒 كل طالب له {quiz.max_attempts} محاولة كحد أقصى — التصحيح التلقائي (اختيار من متعدد + صح/خطأ) بيحصل على السيرفر، والنتيجة مش بتظهر للطالب غير لما تراجعها من «نتائج الطلبة» تحت وتدوس «إظهار النتيجة للطالب».
            {quiz.show_answers ? " وإظهار الإجابات الصحيحة مفعّل بعد اعتماد النتيجة." : " وإظهار الإجابات الصحيحة متوقف — الطالب هيشوف الدرجة بس."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/teacher/reports/quiz/${quiz.id}`}
            className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-extrabold text-brand hover:bg-indigo-100"
          >
            📊 تقرير الامتحان للطباعة
          </Link>
          <form action={deleteQuizAction}>
            <input type="hidden" name="quizId" value={quiz.id} />
            <ConfirmButton
              message={`متأكد إنك عايز تحذف الامتحان "${quiz.title}"؟ هيتم حذف ${questions.length} سؤال و${attempts.length} محاولة ونتائجها نهائيًا، ومش هينفع التراجع.`}
              className="rounded-xl border border-rose-200 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
              pendingText="جاري الحذف..."
            >
              حذف الامتحان
            </ConfirmButton>
          </form>
        </div>
      </div>

      {!quiz.is_published && questions.length > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold leading-6 text-amber-800">
          الامتحان لسه مسودة — الطلبة مش هيشوفوه لحد ما تعلّم «نشر الامتحان للطلبة» من الإعدادات تحت.
        </p>
      )}

      {/* إعدادات الامتحان */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-black text-slate-900">إعدادات الامتحان</h3>
        <form action={updateQuizAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="quizId" value={quiz.id} />
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">عنوان الامتحان *</label>
            <input
              name="title"
              required
              defaultValue={quiz.title}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">وصف قصير (اختياري)</label>
            <textarea
              name="description"
              rows={2}
              defaultValue={quiz.description ?? ""}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm leading-6 outline-none focus:border-brand focus:bg-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">نسبة النجاح % *</label>
            <input
              name="passPercent"
              type="number"
              min={0}
              max={100}
              required
              defaultValue={quiz.pass_percent}
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">وقت الامتحان بالدقائق (اختياري)</label>
            <input
              name="timeLimit"
              type="number"
              min={1}
              defaultValue={quiz.time_limit_minutes ?? ""}
              placeholder="بدون مؤقّت"
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">أقصى عدد محاولات للطالب *</label>
            <input
              name="maxAttempts"
              type="number"
              min={1}
              max={20}
              required
              defaultValue={quiz.max_attempts ?? 1}
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
            />
            <p className="mt-1 text-[11px] font-semibold text-slate-400">
              من 1 لـ 20 — لو الطالب نجح مش هيقدر يعيد، ولو استنفد المحاولات مش هيقدر يبدأ تاني.
            </p>
          </div>
          <label className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold leading-6 text-slate-600">
            <input
              type="checkbox"
              name="showAnswers"
              defaultChecked={Boolean(quiz.show_answers)}
              className="mt-0.5 h-4 w-4 accent-indigo-600"
            />
            <span>
              إظهار الإجابات الصحيحة للطالب بعد اعتماد النتيجة
              <span className="block text-[11px] font-semibold text-slate-400">لو شلتها الطالب هيشوف الدرجة والنسبة بس من غير مراجعة الإجابات.</span>
            </span>
          </label>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">ربط بدرس معين (اختياري)</label>
            <select
              name="lessonId"
              defaultValue={quiz.lesson_id ?? ""}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
            >
              <option value="">بدون ربط بدرس معين</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-600 sm:col-span-2">
            <input
              type="checkbox"
              name="isPublished"
              defaultChecked={quiz.is_published}
              className="h-4 w-4 accent-indigo-600"
            />
            نشر الامتحان للطلبة (لو شلتها الامتحان بيرجع مسودة ومش هيظهر للطلبة)
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-xl bg-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-brand-dark"
            >
              حفظ الإعدادات
            </button>
          </div>
        </form>
      </section>

      {/* الأسئلة */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-slate-900">الأسئلة ({questions.length})</h3>
          <p className="text-xs font-semibold text-slate-400">الإجابة الصحيحة معلّمة بالأخضر — الطالب مش بيشوفها غير بعد ما تعتمد النتيجة.</p>
        </div>

        {questions.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
            لسه مفيش أسئلة — ضيف أول سؤال من الفورم اللي تحت، أو استورد أسئلتك بالجملة من Word / Excel / PDF.
          </p>
        ) : (
          <ol className="mt-5 space-y-4">
            {questions.map((q, qi) => (
              <li key={q.id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <h4 className="text-sm font-extrabold leading-7 text-slate-900">
                    <span className="ml-1 text-brand">{qi + 1}.</span> {q.question_text}
                  </h4>
                  <div className="flex shrink-0 items-center gap-2">
                    {q.question_type === "essay" && (
                      <span className="rounded-lg bg-violet-50 px-2 py-0.5 text-[11px] font-extrabold text-violet-700">
                        مقالي ✍️
                      </span>
                    )}
                    {q.question_type === "true_false" && (
                      <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
                        صح / خطأ ✅
                      </span>
                    )}
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-500">
                      {Number(q.points).toLocaleString("ar-EG")} درجة
                    </span>
                    <form action={deleteQuestionAction}>
                      <input type="hidden" name="quizId" value={quiz.id} />
                      <input type="hidden" name="questionId" value={q.id} />
                      <button type="submit" className="text-xs font-bold text-rose-500 hover:underline">
                        حذف
                      </button>
                    </form>
                  </div>
                </div>
                {q.question_type === "essay" ? (
                  <p className="mt-3 rounded-xl border border-violet-100 bg-violet-50/60 px-3 py-2.5 text-xs font-semibold leading-6 text-violet-800">
                    ✍️ سؤال مقالي — الطالب يكتب الإجابة و/أو يرفع صورة الحل أو ملف PDF، وإنت اللي تصححه من «نتائج الطلبة» تحت.
                  </p>
                ) : (
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt, oi) => {
                      const isCorrect = oi === q.correct_option;
                      return (
                        <li
                          key={oi}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${
                            isCorrect
                              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 bg-slate-50 text-slate-600"
                          }`}
                        >
                          <span className="font-extrabold">
                            {q.question_type === "true_false" ? (oi === 0 ? "✓" : "✗") : (letters[oi] ?? oi + 1) + ")"}
                          </span>
                          <span className="flex-1">{opt}</span>
                          {isCorrect && <span className="text-[10px] font-extrabold text-emerald-600">✓ الصحيحة</span>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}

        <details className="mt-5 border-t border-slate-100 pt-4" open={questions.length === 0}>
          <summary className="cursor-pointer select-none text-xs font-extrabold text-brand hover:underline">
            + إضافة سؤال جديد (اختيار من متعدد / صح أو خطأ / مقالي)
          </summary>
          <QuizQuestionForm quizId={quiz.id} />
        </details>

        <details className="mt-4 border-t border-slate-100 pt-4" open={questions.length === 0}>
          <summary className="cursor-pointer select-none text-xs font-extrabold text-brand hover:underline">
            📥 استيراد أسئلة بالجملة من Word / Excel / PDF أو لصق نص (معاينة وتعديل قبل الحفظ)
          </summary>
          <QuizImportForm quizId={quiz.id} />
        </details>
      </section>

      {/* نتائج ومحاولات الطلبة */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-slate-900">نتائج الطلبة ({attempts.length})</h3>
          {waitingCount > 0 && (
            <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-700">
              ⏳ {waitingCount} محاولة مستنية مراجعتك
            </span>
          )}
        </div>
        <p className="mt-1 text-xs font-semibold leading-6 text-slate-400">
          افتح المحاولة لبص على إجابات الطالب (والملفات المرفوعة)، صحّح المقالي لو فيه، وبعدين اضغط «إظهار النتيجة للطالب» — قبل كده الطالب مش شايف أي درجات. الدرجة اللي بتتكتب هنا بقت محفوظة تلقائيًا.
        </p>
        {attempts.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
            لسه محدش حل الامتحان. أول ما طالب يسلّم هتلاقي محاولته هنا.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {attempts.map((a) => {
              const answers = a.answers ?? {};
              const essayScores = a.essay_scores ?? {};
              const answerFiles = a.answer_files ?? {};
              const released = Boolean(a.results_released);
              if (!a.submitted_at) {
                return (
                  <div key={a.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-sm font-black text-slate-900">
                          {a.student_name}
                          <span className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-extrabold text-slate-500">
                            المحاولة #{a.attempt_number ?? 1}
                          </span>
                        </div>
                        {a.student_email && (
                          <div className="text-[11px] font-normal text-slate-400" dir="ltr">
                            {a.student_email}
                          </div>
                        )}
                        <div className="mt-1 text-[11px] font-semibold text-slate-400">
                          بدأ: {formatDateTime(a.started_at ?? a.created_at)} — لسه شغال ومسلّمش إجاباته
                        </div>
                      </div>
                      <span className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-500">⏳ محاولة جارية</span>
                    </div>
                  </div>
                );
              }
              return (
                <div
                  key={a.id}
                  className={`rounded-2xl border p-4 ${
                    released ? "border-emerald-200 bg-emerald-50/30" : "border-amber-200 bg-amber-50/30"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-sm font-black text-slate-900">
                        {a.student_name}
                        {(a.attempt_number ?? 1) > 1 || quiz.max_attempts > 1 ? (
                          <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-500">
                            المحاولة #{a.attempt_number ?? 1}
                          </span>
                        ) : null}
                      </div>
                      {a.student_email && (
                        <div className="text-[11px] font-normal text-slate-400" dir="ltr">
                          {a.student_email}
                        </div>
                      )}
                      <div className="mt-1 text-[11px] font-semibold text-slate-400">
                        سلّم: {formatDateTime(a.submitted_at ?? a.created_at)}
                        {released && a.released_at ? ` • اتعرضت للطالب: ${formatDateTime(a.released_at)}` : ""}
                        {a.submitted_at ? "" : " • محاولة جارية لسه متسلّمتش"}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                      <span className="rounded-lg bg-white px-2.5 py-1 text-slate-700" dir="ltr">
                        {Number(a.score).toLocaleString("ar-EG")} / {Number(a.max_score).toLocaleString("ar-EG")}
                      </span>
                      <span className="rounded-lg bg-white px-2.5 py-1 text-brand">{Math.round(Number(a.percent))}%</span>
                      <span
                        className={`rounded-lg px-2.5 py-1 ${
                          a.passed ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {a.passed ? "ناجح ✓" : "لم ينجح"}
                      </span>
                      <span
                        className={`rounded-lg px-2.5 py-1 ${
                          released ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {released ? "النتيجة ظاهرة للطالب ✅" : "مستنية مراجعتك ⏳"}
                      </span>
                    </div>
                  </div>

                  <details className="mt-3 rounded-xl border border-slate-200 bg-white" open={!released && questions.some((q) => q.question_type === "essay")}>
                    <summary className="cursor-pointer select-none px-4 py-3 text-xs font-extrabold text-brand hover:underline">
                      📋 عرض إجابات الطالب وتصحيح المقالي
                    </summary>
                    <form action={reviewQuizAttemptAction} className="border-t border-slate-100 p-4">
                      <input type="hidden" name="quizId" value={quiz.id} />
                      <input type="hidden" name="attemptId" value={a.id} />

                      <ol className="space-y-3">
                        {questions.map((q, qi) => {
                          const isEssay = q.question_type === "essay";
                          const points = Number(q.points).toLocaleString("ar-EG");
                          if (isEssay) {
                            const raw = answers[q.id];
                            const textAnswer = typeof raw === "string" ? raw : "";
                            const fileUrl = a.file_urls?.[q.id] ?? "";
                            return (
                              <li key={q.id} className="rounded-xl border border-violet-200 bg-violet-50/30 p-3.5">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <p className="text-sm font-extrabold leading-7 text-slate-900">
                                    <span className="ml-1 text-brand">{qi + 1}.</span> {q.question_text}
                                  </p>
                                  <span className="shrink-0 rounded-lg bg-violet-50 px-2 py-0.5 text-[11px] font-extrabold text-violet-700">
                                    مقالي — {points} درجة
                                  </span>
                                </div>
                                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_170px]">
                                  <div className="space-y-2">
                                    {textAnswer ? (
                                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                                        <div className="mb-1 text-[10px] font-extrabold text-slate-400">إجابة الطالب المكتوبة</div>
                                        <p className="whitespace-pre-wrap text-sm font-semibold leading-7 text-slate-700">
                                          {textAnswer}
                                        </p>
                                      </div>
                                    ) : (
                                      <p className="text-xs font-semibold text-slate-400">الطالب مكتبش إجابة نصية.</p>
                                    )}
                                    {fileUrl ? (
                                      <a
                                        href={fileUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-extrabold text-brand hover:bg-indigo-100"
                                      >
                                        📎 فتح ملف الإجابة المرفوع (PDF / صورة)
                                      </a>
                                    ) : answerFiles[q.id] ? (
                                      <p className="text-[11px] font-semibold text-amber-600">
                                        📎 فيه ملف إجابة مرفوع بس الرابط مش متاح حاليًا — حدّث الصفحة.
                                      </p>
                                    ) : (
                                      <p className="text-xs font-semibold text-slate-400">الطالب مرفعش ملف.</p>
                                    )}
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-xs font-bold text-slate-600">
                                      درجة السؤال (من {points})
                                    </label>
                                    <input
                                      name={`essay_${q.id}`}
                                      type="number"
                                      min={0}
                                      max={Number(q.points)}
                                      step={0.5}
                                      defaultValue={essayScores[q.id] ?? ""}
                                      placeholder="0"
                                      dir="ltr"
                                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                                    />
                                  </div>
                                </div>
                              </li>
                            );
                          }

                          const raw = answers[q.id];
                          const selected =
                            typeof raw === "number"
                              ? raw
                              : typeof raw === "string" && /^[0-9]+$/.test(raw)
                                ? Number(raw)
                                : null;
                          const isCorrect = selected !== null && selected === Number(q.correct_option);
                          return (
                            <li key={q.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <p className="text-sm font-extrabold leading-7 text-slate-900">
                                  <span className="ml-1 text-brand">{qi + 1}.</span> {q.question_text}
                                </p>
                                <span
                                  className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                                    isCorrect ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"
                                  }`}
                                >
                                  {isCorrect
                                    ? `صحيح +${points} درجة`
                                    : selected === null
                                      ? `من غير إجابة (0 من ${points})`
                                      : `خطأ (0 من ${points})`}
                                </span>
                              </div>
                              <ul className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                                {q.options.map((opt, oi) => {
                                  const isRight = oi === Number(q.correct_option);
                                  const isPicked = oi === selected;
                                  return (
                                    <li
                                      key={oi}
                                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold ${
                                        isRight
                                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                          : isPicked
                                            ? "border-rose-300 bg-rose-50 text-rose-700"
                                            : "border-slate-200 bg-white text-slate-500"
                                      }`}
                                    >
                                      <span className="font-extrabold">{letters[oi] ?? oi + 1})</span>
                                      <span className="flex-1">{opt}</span>
                                      {isRight && (
                                        <span className="text-[10px] font-extrabold text-emerald-600">
                                          الصحيحة{isPicked ? " ✓ اختيار الطالب" : ""}
                                        </span>
                                      )}
                                      {isPicked && !isRight && (
                                        <span className="text-[10px] font-extrabold text-rose-500">إجابة الطالب</span>
                                      )}
                                    </li>
                                  );
                                })}
                              </ul>
                            </li>
                          );
                        })}
                      </ol>

                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                        <button
                          type="submit"
                          name="action"
                          value="save"
                          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-700 hover:border-brand hover:text-brand"
                        >
                          💾 حفظ الدرجات
                        </button>
                        {released ? (
                          <button
                            type="submit"
                            name="action"
                            value="hide"
                            className="rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-xs font-extrabold text-rose-600 hover:bg-rose-50"
                          >
                            🙈 إخفاء النتيجة عن الطالب
                          </button>
                        ) : (
                          <button
                            type="submit"
                            name="action"
                            value="release"
                            className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md shadow-emerald-500/20 hover:bg-emerald-700"
                          >
                            ✅ إظهار النتيجة للطالب
                          </button>
                        )}
                        {released && (
                          <span className="text-[11px] font-semibold text-slate-400">
                            لو عدّلت الدرجات واضغطت «حفظ الدرجات» هتتحدث النتيجة الظاهرة للطالب على طول.
                          </span>
                        )}
                      </div>
                    </form>
                  </details>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
