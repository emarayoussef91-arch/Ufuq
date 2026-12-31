import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import QuizRunner, { type InitialAttempt } from "@/components/learning/QuizRunner";
import type { ActiveQuizAttempt, MyQuizAttempt, QuizHistoryItem, StudentQuiz } from "@/lib/types";

type Params = Promise<{ courseId: string; quizId: string }>;

export default async function StudentQuizPage({ params }: { params: Params }) {
  await connection();
  const { courseId, quizId } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=/learn/${courseId}/quiz/${quizId}`);

  const backLink = (
    <Link
      href={`/learn/${courseId}`}
      className="text-xs font-bold text-uf-ink-3 hover:text-uf-brand-ink"
    >
      ← رجوع للكورس
    </Link>
  );

  if (!isSupabaseConfigured() || session.isDemo) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        {backLink}
        <div className="mt-6 text-5xl">📝</div>
        <h1 className="mt-4 text-2xl font-black text-uf-ink">الامتحانات والكويزات</h1>
        <p className="mt-2 text-sm leading-7 text-uf-ink-3">
          الامتحانات بتتفعّل بعد ربط المنصة بقاعدة البيانات (Supabase).
        </p>
      </div>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_quiz_for_student", { p_quiz_id: quizId });

  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("not found")) notFound();
    if (
      msg.includes("get_quiz_for_student") ||
      msg.includes("schema cache") ||
      msg.includes("could not find the function")
    ) {
      return (
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          {backLink}
          <div className="mt-6 text-5xl">🛠️</div>
          <h1 className="mt-4 text-2xl font-black text-uf-ink">تحديث الامتحانات لسه مش متشغّل</h1>
          <p className="mt-2 text-sm leading-7 text-uf-ink-3">
            الإدارة لازم تشغّل ملف{" "}
            <code className="rounded bg-uf-surface-muted px-1.5 py-0.5 text-xs">
              patch_full_platform.sql
            </code>{" "}
            في Supabase SQL Editor عشان الامتحانات تشتغل.
          </p>
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        {backLink}
        <div className="mt-6 text-5xl">🔒</div>
        <h1 className="mt-4 text-2xl font-black text-uf-ink">الامتحان ده مش متاح لحسابك</h1>
        <p className="mt-2 text-sm leading-7 text-uf-ink-3">
          الامتحان متاح للطلبة المشتركين في الكورس فقط. اشترِ الكورس وابدأ الامتحان بعد ما يتفعّل.
        </p>
      </div>
    );
  }

  const rawQuiz = data as StudentQuiz | null;
  if (!rawQuiz || rawQuiz.course_id !== courseId) notFound();

  const quiz: StudentQuiz = {
    ...rawQuiz,
    max_attempts: Math.max(1, Number(rawQuiz.max_attempts ?? 1) || 1),
    show_answers: Boolean(rawQuiz.show_answers),
    questions: (rawQuiz.questions ?? []).map((q) => ({
      ...q,
      question_type:
        q.question_type === "essay"
          ? "essay"
          : q.question_type === "true_false"
            ? "true_false"
            : "mcq",
      options:
        Array.isArray(q.options) && q.options.length > 0
          ? q.options
          : q.question_type === "true_false"
            ? ["صح", "خطأ"]
            : [],
    })),
  };

  const { data: courseRow } = await supabase
    .from("courses")
    .select("title")
    .eq("id", courseId)
    .maybeSingle();
  const courseTitle = (courseRow?.title as string | undefined) ?? "الكورس";

  if (quiz.questions.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        {backLink}
        <div className="mt-6 text-5xl">📝</div>
        <h1 className="mt-4 text-2xl font-black text-uf-ink">{quiz.title}</h1>
        <p className="mt-2 text-sm leading-7 text-uf-ink-3">
          الامتحان ده لسه مفيهوش أسئلة — المدرس هيضيفها قريب.
        </p>
      </div>
    );
  }

  // حالة محاولة الطالب: مفيش / مستنية اعتماد المدرس / النتيجة معتمدة وظاهرة + المحاولة الجارية + السجل
  const [attemptRes, activeRes, historyRes] = await Promise.all([
    supabase.rpc("get_my_quiz_attempt", { p_quiz_id: quizId }),
    supabase.rpc("get_my_active_attempt", { p_quiz_id: quizId }),
    supabase.rpc("get_my_quiz_history", { p_quiz_id: quizId }),
  ]);

  if (attemptRes.error) {
    const msg = (attemptRes.error.message ?? "").toLowerCase();
    if (
      msg.includes("get_my_quiz_attempt") ||
      msg.includes("get_my_active_attempt") ||
      msg.includes("schema cache") ||
      msg.includes("does not exist") ||
      msg.includes("could not find the function")
    ) {
      return (
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          {backLink}
          <div className="mt-6 text-5xl">🛠️</div>
          <h1 className="mt-4 text-2xl font-black text-uf-ink">تحديث الامتحانات لسه مش متشغّل</h1>
          <p className="mt-2 text-sm leading-7 text-uf-ink-3">
            الإدارة لازم تشغّل ملف{" "}
            <code className="rounded bg-uf-surface-muted px-1.5 py-0.5 text-xs">
              patch_full_platform.sql
            </code>{" "}
            في Supabase SQL Editor عشان الامتحانات تشتغل.
          </p>
        </div>
      );
    }
  }

  let attempt = (attemptRes.data as MyQuizAttempt | null) ?? null;

  // تجهيز روابط مؤقتة لملفات الإجابات المقالية (PDF / صور) بعد اعتماد النتيجة
  if (attempt && attempt.status === "released") {
    const paths = attempt.result.review
      .map((r) => r.file_path)
      .filter((p): p is string => typeof p === "string" && p.length > 0);
    if (paths.length > 0) {
      try {
        const { data: signed } = await supabase.storage
          .from("quiz-answers")
          .createSignedUrls(Array.from(new Set(paths)), 3600);
        const urlByPath = new Map<string, string>();
        for (const s of (signed ?? []) as Array<{
          path?: string | null;
          signedUrl?: string | null;
        }>) {
          if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
        }
        attempt = {
          ...attempt,
          result: {
            ...attempt.result,
            review: attempt.result.review.map((r) =>
              r.file_path ? { ...r, file_url: urlByPath.get(r.file_path) ?? null } : r,
            ),
          },
        };
      } catch {
        // الروابط اختيارية
      }
    }
  }

  const activeRaw =
    !activeRes.error && activeRes.data && typeof activeRes.data === "object"
      ? (activeRes.data as Record<string, unknown>)
      : null;
  const initialActive: ActiveQuizAttempt | null =
    activeRaw && typeof activeRaw.attempt_id === "string"
      ? {
          attempt_id: activeRaw.attempt_id,
          attempt_number: Number(activeRaw.attempt_number ?? 1) || 1,
          max_attempts: Number(activeRaw.max_attempts ?? quiz.max_attempts) || quiz.max_attempts,
          started_at: String(activeRaw.started_at ?? new Date().toISOString()),
          expires_at: activeRaw.expires_at ? String(activeRaw.expires_at) : null,
          remaining_seconds:
            typeof activeRaw.remaining_seconds === "number" ? activeRaw.remaining_seconds : null,
          answers:
            activeRaw.answers &&
            typeof activeRaw.answers === "object" &&
            !Array.isArray(activeRaw.answers)
              ? (activeRaw.answers as Record<string, number | string>)
              : {},
          answer_files:
            activeRaw.answer_files &&
            typeof activeRaw.answer_files === "object" &&
            !Array.isArray(activeRaw.answer_files)
              ? (activeRaw.answer_files as Record<string, string>)
              : {},
        }
      : null;

  const initialHistory: QuizHistoryItem[] =
    !historyRes.error && Array.isArray(historyRes.data)
      ? (historyRes.data as QuizHistoryItem[])
      : [];

  const initialAttempt: InitialAttempt =
    attempt?.status === "pending"
      ? { status: "pending" }
      : attempt?.status === "released"
        ? { status: "released", result: attempt.result }
        : null;

  const attemptsUsed = initialHistory.length;
  const attemptsLeft = Math.max(0, quiz.max_attempts - attemptsUsed);

  const subtitle = initialActive
    ? `عندك محاولة جارية (رقم ${initialActive.attempt_number} من ${quiz.max_attempts}) — كمّل من حيث وقفت، إجاباتك محفوظة تلقائيًا.`
    : initialAttempt?.status === "pending"
      ? `تم تسليم الامتحان — مستني اعتماد المدرس.${attemptsLeft > 0 ? ` ولسه ليك ${attemptsLeft} محاولة.` : ""}`
      : initialAttempt?.status === "released"
        ? "النتيجة معتمدة من المدرس ✅"
        : `جاوب على كل الأسئلة وبعدين اضغط «تسليم الإجابات» — متاح ليك ${quiz.max_attempts} ${quiz.max_attempts === 1 ? "محاولة" : "محاولات"}، والنتيجة تظهر بعد اعتماد المدرس.`;

  return (
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-3xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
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
            <span className="text-white">امتحان</span>
          </nav>
          <p className="mt-3 text-xs font-bold text-[#8ab4ff]">{courseTitle}</p>
          <h1 className="mt-1 text-[clamp(1.6rem,3.4vw,2.3rem)] font-extrabold leading-[1.35] tracking-[-.01em] text-white">
            📝 {quiz.title}
          </h1>
          <p className="mt-2 text-sm font-medium leading-[1.85] text-[#b6c5db]">{subtitle}</p>
        </div>
      </section>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-4 text-xs font-bold">{backLink}</div>
        <QuizRunner
          quiz={quiz}
          courseId={courseId}
          initialAttempt={initialAttempt}
          initialActive={initialActive}
          initialHistory={initialHistory}
        />
      </div>
    </div>
  );
}
