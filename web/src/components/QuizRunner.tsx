"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { submitQuizAttemptAction } from "@/app/actions/quizzes";
import type { QuizResult, StudentQuiz } from "@/lib/types";

const letters = ["أ", "ب", "ج", "د", "هـ", "و"];

export type InitialAttempt =
  | { status: "pending" }
  | { status: "released"; result: QuizResult }
  | null;

export default function QuizRunner({
  quiz,
  courseId,
  initialAttempt = null,
}: {
  quiz: StudentQuiz;
  courseId: string;
  initialAttempt?: InitialAttempt;
}) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [result, setResult] = useState<QuizResult | null>(
    initialAttempt?.status === "released" ? initialAttempt.result : null,
  );
  const [pendingReview, setPendingReview] = useState(initialAttempt?.status === "pending");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const limitSeconds = quiz.time_limit_minutes ? quiz.time_limit_minutes * 60 : null;
  const [remaining, setRemaining] = useState<number | null>(limitSeconds);
  const submittedRef = useRef(false);
  const done = Boolean(result) || pendingReview;

  function doSubmit(ans: Record<string, number>, txs: Record<string, string>, fls: Record<string, File | null>) {
    setError("");
    startTransition(async () => {
      const fd = new FormData();
      fd.set("quizId", quiz.id);
      const payload: Record<string, number | string> = {};

      for (const q of quiz.questions) {
        if (q.question_type === "essay") {
          const t = (txs[q.id] ?? "").trim();
          if (t) payload[q.id] = t;
          const f = fls[q.id];
          if (f) fd.set(`file_${q.id}`, f);
        } else if (typeof ans[q.id] === "number") {
          payload[q.id] = ans[q.id];
        }
      }
      fd.set("answers", JSON.stringify(payload));

      const res = await submitQuizAttemptAction(fd);
      if (!res.ok) {
        submittedRef.current = false;
        setError(res.error);
        return;
      }
      setResult(null);
      setPendingReview(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // عدّاد الوقت (لو الامتحان محدد له وقت) + تسليم تلقائي عند انتهاء الوقت
  useEffect(() => {
    if (remaining === null || done) return;
    if (remaining <= 0) {
      if (!submittedRef.current) {
        submittedRef.current = true;
        doSubmit({ ...answers }, { ...texts }, { ...files });
      }
      return;
    }
    const t = setTimeout(() => setRemaining((r) => (r === null ? null : r - 1)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, done]);

  function isAnswered(qid: string, type: string): boolean {
    if (type === "essay") {
      return Boolean((texts[qid] ?? "").trim()) || Boolean(files[qid]);
    }
    return typeof answers[qid] === "number";
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || done) return;
    const answeredCount = quiz.questions.filter((q) => isAnswered(q.id, q.question_type)).length;
    if (answeredCount === 0) {
      setError("جاوب على سؤال واحد على الأقل قبل التسليم");
      return;
    }
    if (answeredCount < quiz.questions.length) {
      const ok = window.confirm(
        `فيه ${quiz.questions.length - answeredCount} سؤال من غير إجابة — تحب تسلّم كده؟ (مش هتقدر تعدّل بعد التسليم)`,
      );
      if (!ok) return;
    }
    submittedRef.current = true;
    doSubmit({ ...answers }, { ...texts }, { ...files });
  }

  // ---------- شاشة "تم التسليم — مستني مراجعة المدرس" ----------
  if (pendingReview) {
    return (
      <div className="space-y-5">
        <div className="rounded-3xl border border-amber-200 bg-amber-50/60 p-8 text-center">
          <div className="text-5xl">📨</div>
          <h2 className="mt-3 text-2xl font-black text-slate-900">تم تسليم الامتحان بنجاح</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm font-semibold leading-7 text-slate-600">
            إجاباتك وصلت للمدرس. النتيجة هتظهر هنا أول ما المدرس يراجع إجاباتك ويعتمدها.
          </p>
          <p className="mt-2 text-xs font-semibold text-slate-400">
            الامتحان بيتحل مرة واحدة بس — مش متاح إعادة المحاولة.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href={`/learn/${courseId}`}
              className="rounded-xl bg-brand px-5 py-2.5 text-sm font-extrabold text-white hover:bg-brand-dark"
            >
              ← رجوع للكورس
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ---------- شاشة النتيجة (بعد ما المدرس يعتمدها) ----------
  if (result) {
    const reviewMap = new Map(result.review.map((r) => [r.question_id, r]));
    const percent = Math.round(Number(result.percent));
    return (
      <div className="space-y-5">
        <div
          className={`rounded-3xl border p-7 text-center ${
            result.passed ? "border-emerald-200 bg-emerald-50/60" : "border-amber-200 bg-amber-50/60"
          }`}
        >
          <div className="text-5xl">{result.passed ? "🎉" : "💪"}</div>
          <h2 className="mt-3 text-2xl font-black text-slate-900">
            {result.passed ? "مبروك! نجحت في الامتحان" : "النتيجة معتمدة من المدرس"}
          </h2>
          <p className="mt-1.5 text-sm font-semibold text-slate-500">
            {result.passed
              ? `جبت ${percent}% — أعلى من نسبة النجاح (${quiz.pass_percent}%)`
              : `جبت ${percent}% — نسبة النجاح ${quiz.pass_percent}%`}
          </p>
          <div className="mx-auto mt-5 grid max-w-md grid-cols-3 gap-3">
            <div className="rounded-2xl border border-white bg-white/80 p-3">
              <div className="text-2xl font-black text-brand">{percent}%</div>
              <div className="mt-0.5 text-[11px] font-bold text-slate-500">النسبة</div>
            </div>
            <div className="rounded-2xl border border-white bg-white/80 p-3">
              <div className="text-2xl font-black text-slate-900">
                {Number(result.score).toLocaleString("ar-EG")}/{Number(result.max_score).toLocaleString("ar-EG")}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-slate-500">الدرجة</div>
            </div>
            <div className="rounded-2xl border border-white bg-white/80 p-3">
              <div className="text-2xl font-black text-slate-900">
                {result.correct_count}/{result.total_questions}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-slate-500">إجابات كاملة</div>
            </div>
          </div>
          <p className="mt-4 inline-block rounded-xl bg-white/70 px-3 py-1.5 text-[11px] font-bold text-emerald-700">
            ✅ النتيجة دي راجعها المدرس واعتمدها
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              href={`/learn/${courseId}`}
              className="rounded-xl bg-brand px-5 py-2.5 text-sm font-extrabold text-white hover:bg-brand-dark"
            >
              ← رجوع للكورس
            </Link>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-black text-slate-900">مراجعة الإجابات</h2>
          {quiz.questions.map((q, qi) => {
            const r = reviewMap.get(q.id);
            const isEssay = q.question_type === "essay";
            const earned = Number(r?.earned_points ?? 0);
            const points = Number(r?.points ?? q.points);
            const selected = r?.selected_option ?? null;
            const correct = r?.correct_option ?? -1;
            return (
              <div key={q.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-extrabold leading-7 text-slate-900">
                    <span className="ml-1 text-brand">{qi + 1}.</span> {q.question_text}
                  </h3>
                  <span
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                      isEssay
                        ? earned >= points
                          ? "bg-emerald-50 text-emerald-700"
                          : earned > 0
                            ? "bg-amber-50 text-amber-700"
                            : "bg-rose-50 text-rose-600"
                        : r?.is_correct
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-600"
                    }`}
                  >
                    {isEssay
                      ? `درجة مقالي: ${earned.toLocaleString("ar-EG")} / ${points.toLocaleString("ar-EG")}`
                      : r?.is_correct
                        ? "إجابة صحيحة ✓"
                        : selected === null
                          ? "من غير إجابة"
                          : "إجابة خاطئة ✗"}
                  </span>
                </div>

                {isEssay ? (
                  <div className="mt-3 space-y-2.5">
                    {r?.text_answer ? (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                        <div className="mb-1 text-[11px] font-extrabold text-slate-400">إجابتك المكتوبة</div>
                        <p className="whitespace-pre-wrap text-sm font-semibold leading-7 text-slate-700">{r.text_answer}</p>
                      </div>
                    ) : null}
                    {r?.file_url ? (
                      <a
                        href={r.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-extrabold text-brand hover:bg-indigo-100"
                      >
                        📎 فتح ملف الإجابة المرفوع
                      </a>
                    ) : r?.file_path ? (
                      <p className="text-xs font-semibold text-slate-400">📎 تم رفع ملف الإجابة — راجعه المدرس.</p>
                    ) : null}
                    {!r?.text_answer && !r?.file_path && (
                      <p className="text-xs font-semibold text-slate-400">مفيش إجابة مسلّمة على السؤال ده.</p>
                    )}
                  </div>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {q.options.map((opt, oi) => {
                      const isCorrect = oi === correct;
                      const isSelected = oi === selected;
                      return (
                        <li
                          key={oi}
                          className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-semibold ${
                            isCorrect
                              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                              : isSelected
                                ? "border-rose-300 bg-rose-50 text-rose-700"
                                : "border-slate-200 bg-slate-50 text-slate-600"
                          }`}
                        >
                          <span className="font-extrabold">{letters[oi] ?? oi + 1})</span>
                          <span className="flex-1">{opt}</span>
                          {isCorrect && <span className="text-[11px] font-extrabold text-emerald-600">الإجابة الصحيحة</span>}
                          {isSelected && !isCorrect && (
                            <span className="text-[11px] font-extrabold text-rose-500">إجابتك</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- شاشة حل الامتحان ----------
  const answeredCount = quiz.questions.filter((q) => isAnswered(q.id, q.question_type)).length;
  const formattedTime =
    remaining !== null
      ? `${String(Math.floor(Math.max(0, remaining) / 60)).padStart(2, "0")}:${String(Math.max(0, remaining) % 60).padStart(2, "0")}`
      : null;
  const timeUp = remaining !== null && remaining <= 0;

  return (
    <form onSubmit={handleManualSubmit} className="space-y-5">
      {quiz.description && (
        <p className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm font-semibold leading-7 text-slate-600">
          {quiz.description}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-slate-500">
          <span>📝 {quiz.questions.length} سؤال</span>
          <span>🎯 النجاح {quiz.pass_percent}%</span>
          <span>
            ✅ جاوبت على {answeredCount} من {quiz.questions.length}
          </span>
        </div>
        {formattedTime !== null && (
          <span
            className={`rounded-xl px-3 py-1.5 text-sm font-black tabular-nums ${
              timeUp
                ? "bg-rose-50 text-rose-600"
                : remaining !== null && remaining <= 60
                  ? "bg-amber-50 text-amber-700"
                  : "bg-indigo-50 text-brand"
            }`}
            dir="ltr"
          >
            ⏱ {formattedTime}
          </span>
        )}
      </div>

      <p className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-xs font-semibold leading-6 text-slate-600">
        ⚠️ الامتحان بيتحل <b>مرة واحدة فقط</b>، والنتيجة مش هتظهر فورًا — المدرس هيراجع إجاباتك الأول وبعدين يعتمد النتيجة.
      </p>

      {quiz.questions.map((q, qi) => {
        const isEssay = q.question_type === "essay";
        const chosenFile = files[q.id] ?? null;
        return (
          <div key={q.id} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-extrabold leading-8 text-slate-900">
                <span className="ml-1 text-brand">{qi + 1}.</span> {q.question_text}
              </h3>
              <div className="flex shrink-0 items-center gap-1.5">
                {isEssay && (
                  <span className="rounded-lg bg-violet-50 px-2 py-0.5 text-[11px] font-extrabold text-violet-700">
                    مقالي ✍️
                  </span>
                )}
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-500">
                  {Number(q.points).toLocaleString("ar-EG")} درجة
                </span>
              </div>
            </div>

            {isEssay ? (
              <div className="mt-4 space-y-3">
                <textarea
                  value={texts[q.id] ?? ""}
                  onChange={(e) => setTexts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  rows={4}
                  maxLength={5000}
                  disabled={pending || timeUp}
                  placeholder="اكتب إجابتك هنا... (أو ارفع صورة الحل / ملف PDF تحت)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold leading-7 text-slate-800 outline-none transition focus:border-brand focus:bg-white disabled:opacity-60"
                />
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3">
                  <label className="block text-xs font-extrabold text-slate-600">
                    📎 أو ارفع صورة الحل / ملف PDF (اختياري)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                    disabled={pending || timeUp}
                    onChange={(e) =>
                      setFiles((prev) => ({ ...prev, [q.id]: e.target.files && e.target.files[0] ? e.target.files[0] : null }))
                    }
                    className="mt-2 block w-full cursor-pointer text-xs font-semibold text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand file:px-3 file:py-2 file:text-xs file:font-extrabold file:text-white hover:file:bg-brand-dark disabled:opacity-60"
                  />
                  {chosenFile && (
                    <p className="mt-2 text-[11px] font-bold text-emerald-700">
                      ✅ هيرفع مع الإجابة: {chosenFile.name} (
                      {(chosenFile.size / (1024 * 1024)).toLocaleString("ar-EG", { maximumFractionDigits: 1 })} ميجا)
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] font-semibold text-slate-400">
                    المسموح: PDF أو صورة JPG / PNG / WEBP — بحد أقصى 10 ميجا للملف.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid gap-2.5">
                {q.options.map((opt, oi) => {
                  const checked = answers[q.id] === oi;
                  return (
                    <label
                      key={oi}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                        checked
                          ? "border-brand bg-indigo-50/70 text-brand"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                      } ${timeUp ? "pointer-events-none opacity-70" : ""}`}
                    >
                      <input
                        type="radio"
                        name={`q-${q.id}`}
                        checked={checked}
                        onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                        disabled={pending || timeUp}
                        className="h-4 w-4 accent-indigo-600"
                      />
                      <span className="font-extrabold">{letters[oi] ?? oi + 1})</span>
                      <span className="flex-1">{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending || timeUp}
          className="rounded-xl bg-brand px-7 py-3 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-brand-dark disabled:opacity-60"
        >
          {pending ? "جاري التسليم..." : "تسليم الإجابات"}
        </button>
        <Link href={`/learn/${courseId}`} className="text-xs font-bold text-slate-400 hover:text-brand">
          ← رجوع للكورس
        </Link>
      </div>
    </form>
  );
}
