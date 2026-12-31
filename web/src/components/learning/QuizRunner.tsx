"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  saveQuizProgressAction,
  startQuizAttemptAction,
  submitQuizAttemptAction,
} from "@/app/actions/quizzes";
import { buildQuizAnswersPayload, formatQuizTimer } from "@/lib/utils/exams";
import { formatCairoDateTime } from "@/lib/utils/format";
import type {
  ActiveQuizAttempt,
  QuizHistoryItem,
  QuizResult,
  QuizReviewItem,
  StudentQuiz,
  StudentQuizQuestion,
} from "@/lib/types";

const letters = ["أ", "ب", "ج", "د", "هـ", "و"];

export type InitialAttempt =
  { status: "pending" } | { status: "released"; result: QuizResult } | null;

function splitAttemptAnswers(attempt: ActiveQuizAttempt | null): {
  answers: Record<string, number>;
  texts: Record<string, string>;
} {
  const answers: Record<string, number> = {};
  const texts: Record<string, string> = {};
  if (attempt?.answers) {
    for (const [qid, v] of Object.entries(attempt.answers)) {
      if (typeof v === "number") answers[qid] = v;
      else if (typeof v === "string") texts[qid] = v;
    }
  }
  return { answers, texts };
}

function optionsOf(q: StudentQuizQuestion): string[] {
  if (Array.isArray(q.options) && q.options.length > 0) return q.options;
  return q.question_type === "true_false" ? ["صح", "خطأ"] : [];
}

function optionPrefix(type: string, index: number): string {
  if (type === "true_false") return index === 0 ? "✓" : "✗";
  return letters[index] ?? String(index + 1);
}

export default function QuizRunner({
  quiz,
  courseId,
  initialAttempt = null,
  initialActive = null,
  initialHistory = [],
}: {
  quiz: StudentQuiz;
  courseId: string;
  initialAttempt?: InitialAttempt;
  initialActive?: ActiveQuizAttempt | null;
  initialHistory?: QuizHistoryItem[];
}) {
  const maxAttempts = Math.max(1, Number(quiz.max_attempts) || 1);
  const initialSplit = splitAttemptAnswers(initialActive);

  const [activeAttempt, setActiveAttempt] = useState<ActiveQuizAttempt | null>(initialActive);
  const [answers, setAnswers] = useState<Record<string, number>>(initialSplit.answers);
  const [texts, setTexts] = useState<Record<string, string>>(initialSplit.texts);
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [result, setResult] = useState<QuizResult | null>(
    initialAttempt?.status === "released" ? initialAttempt.result : null,
  );
  const [pendingReview, setPendingReview] = useState(initialAttempt?.status === "pending");
  const [history, setHistory] = useState<QuizHistoryItem[]>(initialHistory);
  const [remaining, setRemaining] = useState<number | null>(
    initialActive?.remaining_seconds ?? null,
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [pending, startTransition] = useTransition();
  const [starting, setStarting] = useState(false);

  const submittedRef = useRef(false);
  const skipSaveRef = useRef(true);
  const latestRef = useRef({ answers, texts, files, activeAttempt });
  const done = Boolean(result) || pendingReview;
  const busy = pending || starting;
  const activeId = activeAttempt?.attempt_id ?? null;
  const activeRemaining = activeAttempt?.remaining_seconds ?? null;

  // نحافظ على أحدث القيم عشان المؤقّت والتسليم التلقائي
  useEffect(() => {
    latestRef.current = { answers, texts, files, activeAttempt };
  });

  // ---------- المؤقّت (من السيرفر) ----------
  useEffect(() => {
    if (!activeId || activeRemaining === null || done) return;
    const startAt = Date.now();
    const tick = () => {
      const left = activeRemaining - Math.floor((Date.now() - startAt) / 1000);
      setRemaining(Math.max(0, left));
    };
    tick();
    const iv = setInterval(tick, 500);
    return () => clearInterval(iv);
  }, [activeId, activeRemaining, done]);

  // ---------- الحفظ التلقائي ----------
  useEffect(() => {
    skipSaveRef.current = true;
  }, [activeId]);

  useEffect(() => {
    if (!activeAttempt || done) return;
    if (remaining !== null && remaining <= 0) return;
    if (skipSaveRef.current) {
      skipSaveRef.current = false;
      return;
    }
    const attemptId = activeAttempt.attempt_id;
    setSaveState("saving");
    const t = setTimeout(async () => {
      const res = await saveQuizProgressAction({ quizId: quiz.id, attemptId, answers, texts });
      if (res.ok) {
        setSaveState("saved");
      } else {
        setSaveState("error");
        if (res.expired) {
          // الوقت خلص والسيرفر رفض الحفظ — نجرب نسلم فورًا
          submittedRef.current = false;
          setRemaining(0);
        }
      }
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, texts, activeId, done]);

  // ---------- بدء / استئناف محاولة ----------
  async function beginAttempt() {
    if (busy) return;
    setError("");
    setNotice("");
    setStarting(true);
    const res = await startQuizAttemptAction(quiz.id);
    setStarting(false);
    if (!res.ok) {
      if (res.expired) {
        setActiveAttempt(null);
        setResult(null);
        setPendingReview(true);
      }
      setError(res.error);
      return;
    }
    submittedRef.current = false;
    setResult(null);
    setPendingReview(false);
    setActiveAttempt(res.attempt);
    const split = splitAttemptAnswers(res.attempt);
    setAnswers(split.answers);
    setTexts(split.texts);
    setFiles({});
    setRemaining(res.attempt.remaining_seconds);
    setSaveState("idle");
    setNotice(
      res.attempt.attempt_number > 1
        ? `بدأت المحاولة رقم ${res.attempt.attempt_number} من ${res.attempt.max_attempts}`
        : res.attempt.remaining_seconds !== null
          ? "المؤقّت بدأ — إجاباتك بتتحفظ تلقائيًا"
          : "إجاباتك بتتحفظ تلقائيًا",
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function doSubmit(auto: boolean) {
    const state = latestRef.current;
    const attempt = state.activeAttempt;
    if (!attempt) {
      setError("المحاولة مش موجودة — اضغط «ابدأ الامتحان» الأول");
      return;
    }
    if (auto) submittedRef.current = true;
    setError("");
    startTransition(async () => {
      const fd = new FormData();
      fd.set("quizId", quiz.id);
      fd.set("attemptId", attempt.attempt_id);
      const payload = buildQuizAnswersPayload(quiz.questions, state.answers, state.texts);
      for (const q of quiz.questions) {
        if (q.question_type === "essay") {
          const f = state.files[q.id];
          if (f) fd.set(`file_${q.id}`, f);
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
      setActiveAttempt(null);
      setNotice("");
      setHistory((prev) => [
        {
          attempt_id: attempt.attempt_id,
          attempt_number: res.attemptNumber ?? attempt.attempt_number,
          submitted_at: new Date().toISOString(),
          released: false,
          score: null,
          max_score: null,
          percent: null,
          passed: null,
        },
        ...prev,
      ]);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // ---------- تسليم تلقائي عند انتهاء الوقت ----------
  useEffect(() => {
    if (remaining === null || done || !activeAttempt) return;
    if (remaining <= 0 && !submittedRef.current) {
      doSubmit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, done, activeAttempt]);

  const timeUp = remaining !== null && remaining <= 0;

  function isAnswered(q: StudentQuizQuestion): boolean {
    if (q.question_type === "essay") {
      return Boolean((texts[q.id] ?? "").trim()) || Boolean(files[q.id]);
    }
    return typeof answers[q.id] === "number";
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || done || !activeAttempt) return;
    if (timeUp) {
      doSubmit(true);
      return;
    }
    const answeredCount = quiz.questions.filter((q) => isAnswered(q)).length;
    if (answeredCount === 0) {
      setError("جاوب على سؤال واحد على الأقل قبل التسليم");
      return;
    }
    if (answeredCount < quiz.questions.length) {
      const ok = window.confirm(
        `فيه ${quiz.questions.length - answeredCount} سؤال من غير إجابة — تحب تسلّم كده؟`,
      );
      if (!ok) return;
    }
    submittedRef.current = true;
    doSubmit(false);
  }

  const attemptsUsed = history.length;
  const attemptsLeft = Math.max(0, maxAttempts - attemptsUsed);

  // ---------- سجل المحاولات ----------
  const historyBlock =
    history.length > 0 ? (
      <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
        <h2 className="text-sm font-black text-uf-ink">
          📜 سجل محاولاتك ({history.length} من {maxAttempts})
        </h2>
        <ul className="mt-3 space-y-2">
          {history.map((h) => (
            <li
              key={h.attempt_id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-uf-border bg-uf-surface-muted/70 px-3.5 py-2.5"
            >
              <div className="text-xs font-extrabold text-uf-ink-2">
                المحاولة #{h.attempt_number}
                {h.submitted_at && (
                  <span className="mr-2 font-semibold text-uf-ink-3">
                    {formatCairoDateTime(h.submitted_at)}
                  </span>
                )}
              </div>
              <span
                className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                  h.released && h.percent !== null
                    ? h.passed
                      ? "bg-uf-teal-soft text-uf-teal-ink"
                      : "bg-uf-warning-soft text-uf-warning"
                    : "bg-uf-brand-soft text-uf-brand-ink"
                }`}
              >
                {h.released && h.percent !== null
                  ? `${Math.round(Number(h.percent))}% • ${h.passed ? "ناجح ✅" : "لم ينجح"}`
                  : "مستنية اعتماد المدرس ⏳"}
              </span>
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  // ---------- شاشة "تم التسليم — مستني اعتماد المدرس" ----------
  if (pendingReview) {
    return (
      <div className="space-y-5">
        <div className="rounded-uf-2xl border border-uf-warning/25 bg-uf-warning-soft/60 p-8 text-center">
          <div className="text-5xl">📨</div>
          <h2 className="mt-3 text-2xl font-black text-uf-ink">تم تسليم الامتحان بنجاح</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm font-semibold leading-7 text-uf-ink-2">
            إجاباتك وصلت للمدرس. النتيجة هتظهر هنا أول ما المدرس يراجع إجاباتك ويعتمدها.
          </p>
          {attemptsLeft > 0 && (
            <p className="mt-2 text-xs font-semibold text-uf-ink-3">
              لسه ليك {attemptsLeft} محاولة من {maxAttempts} — تقدر تبدأ محاولة جديدة لو حبيت.
            </p>
          )}
          {error && (
            <p className="mx-auto mt-4 max-w-lg rounded-xl bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {attemptsLeft > 0 && (
              <button
                type="button"
                onClick={beginAttempt}
                disabled={busy}
                className="rounded-xl bg-uf-brand px-5 py-2.5 text-sm font-extrabold text-white hover:bg-uf-brand-hover disabled:opacity-60"
              >
                {starting ? "جاري تجهيز المحاولة..." : "ابدأ محاولة جديدة"}
              </button>
            )}
            <Link
              href={`/learn/${courseId}`}
              className="rounded-xl border border-uf-border bg-uf-surface px-5 py-2.5 text-sm font-extrabold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
            >
              ← رجوع للكورس
            </Link>
          </div>
        </div>
        {historyBlock}
      </div>
    );
  }

  // ---------- شاشة النتيجة (بعد ما المدرس يعتمدها) ----------
  if (result) {
    const review = Array.isArray(result.review) ? result.review : [];
    const reviewMap = new Map<string, QuizReviewItem>(review.map((r) => [r.question_id, r]));
    const showReview = review.length > 0 && result.show_answers !== false;
    const percent = Math.round(Number(result.percent));
    const canRetry = !result.passed && attemptsLeft > 0;
    return (
      <div className="space-y-5">
        <div
          className={`rounded-uf-2xl border p-7 text-center ${
            result.passed
              ? "border-uf-teal/30 bg-uf-teal-soft/60"
              : "border-uf-warning/25 bg-uf-warning-soft/60"
          }`}
        >
          <div className="text-5xl">{result.passed ? "🎉" : "💪"}</div>
          <h2 className="mt-3 text-2xl font-black text-uf-ink">
            {result.passed ? "مبروك! نجحت في الامتحان" : "النتيجة معتمدة من المدرس"}
          </h2>
          <p className="mt-1.5 text-sm font-semibold text-uf-ink-3">
            {result.passed
              ? `جبت ${percent}% — أعلى من نسبة النجاح (${quiz.pass_percent}%)`
              : `جبت ${percent}% — نسبة النجاح ${quiz.pass_percent}%`}
            {result.attempt_number ? ` • المحاولة #${result.attempt_number}` : ""}
          </p>
          <div className="mx-auto mt-5 grid max-w-md grid-cols-3 gap-3">
            <div className="rounded-uf-xl border border-white bg-white/80 p-3">
              <div className="text-2xl font-black text-uf-brand-ink">{percent}%</div>
              <div className="mt-0.5 text-[11px] font-bold text-uf-ink-3">النسبة</div>
            </div>
            <div className="rounded-uf-xl border border-white bg-white/80 p-3">
              <div className="text-2xl font-black text-uf-ink">
                {Number(result.score).toLocaleString("ar-EG")}/
                {Number(result.max_score).toLocaleString("ar-EG")}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-uf-ink-3">الدرجة</div>
            </div>
            <div className="rounded-uf-xl border border-white bg-white/80 p-3">
              <div className="text-2xl font-black text-uf-ink">
                {result.correct_count}/{result.total_questions}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-uf-ink-3">
                إجابات صحيحة (موضوعي)
              </div>
            </div>
          </div>
          <p className="mt-4 inline-block rounded-xl bg-white/70 px-3 py-1.5 text-[11px] font-bold text-uf-teal-ink">
            ✅ النتيجة دي راجعها المدرس واعتمدها
          </p>
          {error && (
            <p className="mx-auto mt-4 max-w-lg rounded-xl bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger">
              {error}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {canRetry && (
              <button
                type="button"
                onClick={beginAttempt}
                disabled={busy}
                className="rounded-xl bg-uf-brand px-5 py-2.5 text-sm font-extrabold text-white hover:bg-uf-brand-hover disabled:opacity-60"
              >
                {starting
                  ? "جاري تجهيز المحاولة..."
                  : `🔄 ابدأ محاولة جديدة (متبقي ${attemptsLeft})`}
              </button>
            )}
            <Link
              href={`/learn/${courseId}`}
              className="rounded-xl border border-uf-border bg-uf-surface px-5 py-2.5 text-sm font-extrabold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
            >
              ← رجوع للكورس
            </Link>
          </div>
        </div>

        {showReview ? (
          <div className="space-y-4">
            <h2 className="text-lg font-black text-uf-ink">مراجعة الإجابات</h2>
            {quiz.questions.map((q, qi) => {
              const r = reviewMap.get(q.id);
              const isEssay = q.question_type === "essay";
              const opts = optionsOf(q);
              const earned = Number(r?.earned_points ?? 0);
              const points = Number(r?.points ?? q.points);
              const selected = r?.selected_option ?? null;
              const correct = r?.correct_option ?? -1;
              return (
                <div key={q.id} className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-extrabold leading-7 text-uf-ink">
                      <span className="ml-1 text-uf-brand-ink">{qi + 1}.</span> {q.question_text}
                    </h3>
                    <span
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                        isEssay
                          ? earned >= points
                            ? "bg-uf-teal-soft text-uf-teal-ink"
                            : earned > 0
                              ? "bg-uf-warning-soft text-uf-warning"
                              : "bg-uf-danger-soft text-uf-danger"
                          : r?.is_correct
                            ? "bg-uf-teal-soft text-uf-teal-ink"
                            : "bg-uf-danger-soft text-uf-danger"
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
                        <div className="rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-3">
                          <div className="mb-1 text-[11px] font-extrabold text-uf-ink-3">
                            إجابتك المكتوبة
                          </div>
                          <p className="whitespace-pre-wrap text-sm font-semibold leading-7 text-uf-ink-2">
                            {r.text_answer}
                          </p>
                        </div>
                      ) : null}
                      {r?.file_url ? (
                        <a
                          href={r.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl border border-uf-brand/25 bg-uf-brand-soft px-4 py-2 text-sm font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
                        >
                          📎 فتح ملف الإجابة المرفوع
                        </a>
                      ) : r?.file_path ? (
                        <p className="text-xs font-semibold text-uf-ink-3">
                          📎 تم رفع ملف الإجابة — راجعه المدرس.
                        </p>
                      ) : null}
                      {!r?.text_answer && !r?.file_path && (
                        <p className="text-xs font-semibold text-uf-ink-3">
                          مفيش إجابة مسلّمة على السؤال ده.
                        </p>
                      )}
                    </div>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {opts.map((opt, oi) => {
                        const isCorrect = oi === correct;
                        const isSelected = oi === selected;
                        return (
                          <li
                            key={oi}
                            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-semibold ${
                              isCorrect
                                ? "border-uf-teal/30 bg-uf-teal-soft text-uf-teal-ink"
                                : isSelected
                                  ? "border-uf-danger/25 bg-uf-danger-soft text-uf-danger"
                                  : "border-uf-border bg-uf-surface-muted text-uf-ink-2"
                            }`}
                          >
                            <span className="font-extrabold">
                              {q.question_type === "true_false"
                                ? optionPrefix(q.question_type, oi)
                                : `${letters[oi] ?? oi + 1})`}
                            </span>
                            <span className="flex-1">{opt}</span>
                            {isCorrect && (
                              <span className="text-[11px] font-extrabold text-uf-teal-ink">
                                الإجابة الصحيحة
                              </span>
                            )}
                            {isSelected && !isCorrect && (
                              <span className="text-[11px] font-extrabold text-uf-danger">
                                إجابتك
                              </span>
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
        ) : (
          <p className="rounded-uf-xl border border-uf-border bg-uf-surface px-5 py-4 text-xs font-semibold leading-6 text-uf-ink-3">
            📝 المدرس اختار عدم إظهار الإجابات الصحيحة — ظاهرة ليك الدرجة والنسبة بس.
          </p>
        )}

        {historyBlock}
      </div>
    );
  }

  // ---------- شاشة البداية (مفيش محاولة جارية) ----------
  if (!activeAttempt) {
    const bestPercent = history.reduce<number | null>((best, h) => {
      if (h.released && h.percent !== null) {
        const p = Number(h.percent);
        return best === null || p > best ? p : best;
      }
      return best;
    }, null);
    const limitMinutes = quiz.time_limit_minutes;
    return (
      <div className="space-y-5">
        <div className="rounded-uf-2xl border border-uf-border bg-uf-surface p-7 text-center">
          <div className="text-5xl">📝</div>
          <h2 className="mt-3 text-xl font-black text-uf-ink">{quiz.title}</h2>
          {quiz.description && (
            <p className="mx-auto mt-2 max-w-lg text-sm font-semibold leading-7 text-uf-ink-2">
              {quiz.description}
            </p>
          )}
          <div className="mx-auto mt-5 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-uf-xl border border-uf-border bg-uf-surface-muted p-3">
              <div className="text-lg font-black text-uf-ink">{quiz.questions.length}</div>
              <div className="mt-0.5 text-[11px] font-bold text-uf-ink-3">سؤال</div>
            </div>
            <div className="rounded-uf-xl border border-uf-border bg-uf-surface-muted p-3">
              <div className="text-lg font-black text-uf-ink">{quiz.pass_percent}%</div>
              <div className="mt-0.5 text-[11px] font-bold text-uf-ink-3">نسبة النجاح</div>
            </div>
            <div className="rounded-uf-xl border border-uf-border bg-uf-surface-muted p-3">
              <div className="text-lg font-black text-uf-ink">
                {limitMinutes ? `${limitMinutes} د` : "مفتوح"}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-uf-ink-3">وقت الامتحان</div>
            </div>
            <div className="rounded-uf-xl border border-uf-border bg-uf-surface-muted p-3">
              <div className="text-lg font-black text-uf-ink">
                {history.length}/{maxAttempts}
              </div>
              <div className="mt-0.5 text-[11px] font-bold text-uf-ink-3">المحاولات المستخدمة</div>
            </div>
          </div>
          {bestPercent !== null && (
            <p className="mt-3 text-xs font-bold text-uf-ink-3">
              أفضل نتيجة ليك: {Math.round(bestPercent)}%
            </p>
          )}
          <p className="mx-auto mt-4 max-w-lg rounded-xl border border-uf-brand/25 bg-uf-brand-soft/60 px-4 py-3 text-xs font-semibold leading-6 text-uf-ink-2">
            ⏱ أول ما تضغط «ابدأ الامتحان» المؤقّت هيشتغل من السيرفر، وإجاباتك بتتحفظ تلقائيًا كل ما
            تغيّر إجابة — لو قفلت الصفحة ورجعت هتكمّل من نفس المكان.
            <br />
            📤 بعد التسليم النتيجة مش بتظهر فورًا — المدرس هيراجعها ويعتمدها.
          </p>
          {error && (
            <p className="mx-auto mt-4 max-w-lg rounded-xl bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {attemptsLeft > 0 ? (
              <button
                type="button"
                onClick={beginAttempt}
                disabled={starting}
                className="rounded-xl bg-uf-brand px-7 py-3 text-sm font-extrabold text-white shadow-uf-md transition hover:bg-uf-brand-hover disabled:opacity-60"
              >
                {starting
                  ? "جاري تجهيز المحاولة..."
                  : history.length > 0
                    ? `🔄 ابدأ محاولة جديدة (متبقي ${attemptsLeft})`
                    : "ابدأ الامتحان"}
              </button>
            ) : (
              <span className="rounded-xl bg-uf-surface-muted px-5 py-2.5 text-xs font-extrabold text-uf-ink-2">
                استنفدت كل المحاولات المتاحة ({maxAttempts})
              </span>
            )}
            <Link
              href={`/learn/${courseId}`}
              className="rounded-xl border border-uf-border bg-uf-surface px-5 py-2.5 text-sm font-extrabold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
            >
              ← رجوع للكورس
            </Link>
          </div>
        </div>
        {historyBlock}
      </div>
    );
  }

  // ---------- شاشة حل الامتحان ----------
  const answeredCount = quiz.questions.filter((q) => isAnswered(q)).length;
  const formattedTime = formatQuizTimer(remaining);

  return (
    <form onSubmit={handleManualSubmit} className="space-y-5">
      {quiz.description && (
        <p className="rounded-uf-xl border border-uf-border bg-uf-surface px-5 py-4 text-sm font-semibold leading-7 text-uf-ink-2">
          {quiz.description}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-uf-xl border border-uf-border bg-uf-surface px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-uf-ink-3">
          <span>📝 {quiz.questions.length} سؤال</span>
          <span>🎯 النجاح {quiz.pass_percent}%</span>
          <span>
            ✅ جاوبت على {answeredCount} من {quiz.questions.length}
          </span>
          <span>
            🔁 المحاولة {activeAttempt.attempt_number} من{" "}
            {Math.max(activeAttempt.max_attempts, maxAttempts)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {remaining !== null && (
            <span
              className={`rounded-xl px-3 py-1.5 text-sm font-black tabular-nums ${
                timeUp
                  ? "bg-uf-danger-soft text-uf-danger"
                  : remaining <= 60
                    ? "bg-uf-warning-soft text-uf-warning"
                    : "bg-uf-brand-soft text-uf-brand-ink"
              }`}
              dir="ltr"
            >
              ⏱ {formattedTime}
            </span>
          )}
          <span
            className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
              saveState === "saving"
                ? "bg-uf-warning-soft text-uf-warning"
                : saveState === "saved"
                  ? "bg-uf-teal-soft text-uf-teal-ink"
                  : saveState === "error"
                    ? "bg-uf-danger-soft text-uf-danger"
                    : "bg-uf-surface-muted text-uf-ink-3"
            }`}
          >
            {saveState === "saving"
              ? "💾 جاري الحفظ..."
              : saveState === "saved"
                ? "✅ محفوظ تلقائيًا"
                : saveState === "error"
                  ? "⚠️ الحفظ التلقائي فشل — هيتعاد تلقائيًا"
                  : "💾 حفظ تلقائي"}
          </span>
        </div>
      </div>

      {notice && (
        <p className="rounded-xl border border-uf-brand/25 bg-uf-brand-soft/60 px-4 py-3 text-xs font-semibold text-uf-ink-2">
          {notice}
        </p>
      )}

      {timeUp && (
        <p className="rounded-xl border border-uf-danger/25 bg-uf-danger-soft px-4 py-3 text-xs font-bold text-uf-danger">
          ⏰ انتهى وقت الامتحان — بنسلّم إجاباتك المحفوظة تلقائيًا... لو مظهرتش رسالة التسليم اضغط زر
          التسليم تحت.
        </p>
      )}

      {quiz.questions.map((q, qi) => {
        const isEssay = q.question_type === "essay";
        const isTrueFalse = q.question_type === "true_false";
        const opts = optionsOf(q);
        const chosenFile = files[q.id] ?? null;
        return (
          <div key={q.id} className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-extrabold leading-8 text-uf-ink">
                <span className="ml-1 text-uf-brand-ink">{qi + 1}.</span> {q.question_text}
              </h3>
              <div className="flex shrink-0 items-center gap-1.5">
                {isEssay && (
                  <span className="rounded-lg bg-uf-brand-soft px-2 py-0.5 text-[11px] font-extrabold text-uf-brand-ink">
                    مقالي ✍️
                  </span>
                )}
                {isTrueFalse && (
                  <span className="rounded-lg bg-uf-teal-soft px-2 py-0.5 text-[11px] font-extrabold text-uf-teal-ink">
                    صح / خطأ
                  </span>
                )}
                <span className="rounded-lg bg-uf-surface-muted px-2 py-0.5 text-[11px] font-extrabold text-uf-ink-3">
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
                  className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-3 text-sm font-semibold leading-7 text-uf-ink outline-none transition focus:border-uf-brand focus:bg-uf-surface disabled:opacity-60"
                />
                <div className="rounded-xl border border-dashed border-uf-border bg-uf-surface-muted/70 px-4 py-3">
                  <label className="block text-xs font-extrabold text-uf-ink-2">
                    📎 أو ارفع صورة الحل / ملف PDF (اختياري)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                    disabled={pending || timeUp}
                    onChange={(e) =>
                      setFiles((prev) => ({
                        ...prev,
                        [q.id]: e.target.files && e.target.files[0] ? e.target.files[0] : null,
                      }))
                    }
                    className="mt-2 block w-full cursor-pointer text-xs font-semibold text-uf-ink-2 file:mr-3 file:rounded-lg file:border-0 file:bg-uf-brand file:px-3 file:py-2 file:text-xs file:font-extrabold file:text-white hover:file:bg-uf-brand-hover disabled:opacity-60"
                  />
                  {chosenFile && (
                    <p className="mt-2 text-[11px] font-bold text-uf-teal-ink">
                      ✅ هيرفع مع الإجابة: {chosenFile.name} (
                      {(chosenFile.size / (1024 * 1024)).toLocaleString("ar-EG", {
                        maximumFractionDigits: 1,
                      })}{" "}
                      ميجا)
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] font-semibold text-uf-ink-3">
                    المسموح: PDF أو صورة JPG / PNG / WEBP — بحد أقصى 10 ميجا للملف.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid gap-2.5">
                {opts.map((opt, oi) => {
                  const checked = answers[q.id] === oi;
                  return (
                    <label
                      key={oi}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                        checked
                          ? "border-uf-brand bg-uf-brand-soft/70 text-uf-brand-ink"
                          : "border-uf-border bg-uf-surface-muted text-uf-ink-2 hover:border-uf-border"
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
                      <span className="font-extrabold">
                        {isTrueFalse
                          ? optionPrefix(q.question_type, oi)
                          : `${letters[oi] ?? oi + 1})`}
                      </span>
                      <span className="flex-1">{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {error && (
        <p className="rounded-xl bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-uf-brand px-7 py-3 text-sm font-extrabold text-white shadow-uf-md transition hover:bg-uf-brand-hover disabled:opacity-60"
        >
          {pending ? "جاري التسليم..." : timeUp ? "تسليم الإجابات (انتهى الوقت)" : "تسليم الإجابات"}
        </button>
        <Link
          href={`/learn/${courseId}`}
          className="text-xs font-bold text-uf-ink-3 hover:text-uf-brand-ink"
        >
          ← رجوع للكورس
        </Link>
      </div>
    </form>
  );
}
