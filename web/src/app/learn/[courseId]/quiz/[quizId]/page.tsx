import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import QuizRunner, { type InitialAttempt } from "@/components/QuizRunner";
import type { MyQuizAttempt, StudentQuiz } from "@/lib/types";

type Params = Promise<{ courseId: string; quizId: string }>;

export default async function StudentQuizPage({ params }: { params: Params }) {
  await connection();
  const { courseId, quizId } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=/learn/${courseId}/quiz/${quizId}`);

  const backLink = (
    <Link href={`/learn/${courseId}`} className="text-xs font-bold text-slate-400 hover:text-brand">
      ← رجوع للكورس
    </Link>
  );

  if (!isSupabaseConfigured() || session.isDemo) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        {backLink}
        <div className="mt-6 text-5xl">📝</div>
        <h1 className="mt-4 text-2xl font-black text-slate-900">الامتحانات والكويزات</h1>
        <p className="mt-2 text-sm leading-7 text-slate-500">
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
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        {backLink}
        <div className="mt-6 text-5xl">🔒</div>
        <h1 className="mt-4 text-2xl font-black text-slate-900">الامتحان ده مش متاح لحسابك</h1>
        <p className="mt-2 text-sm leading-7 text-slate-500">
          الامتحان متاح للطلبة المشتركين في الكورس فقط. اشترِ الكورس وابدأ الامتحان بعد ما يتفعّل.
        </p>
      </div>
    );
  }

  const quiz = data as StudentQuiz | null;
  if (!quiz || quiz.course_id !== courseId) notFound();

  const { data: courseRow } = await supabase.from("courses").select("title").eq("id", courseId).maybeSingle();
  const courseTitle = (courseRow?.title as string | undefined) ?? "الكورس";

  if (!quiz.questions || quiz.questions.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        {backLink}
        <div className="mt-6 text-5xl">📝</div>
        <h1 className="mt-4 text-2xl font-black text-slate-900">{quiz.title}</h1>
        <p className="mt-2 text-sm leading-7 text-slate-500">الامتحان ده لسه مفيهوش أسئلة — المدرس هيضيفها قريب.</p>
      </div>
    );
  }

  // حالة محاولة الطالب: مفيش / مستنية مراجعة المدرس / النتيجة معتمدة وظاهرة
  const { data: attemptData, error: attemptError } = await supabase.rpc("get_my_quiz_attempt", {
    p_quiz_id: quizId,
  });

  if (attemptError) {
    const msg = (attemptError.message ?? "").toLowerCase();
    if (msg.includes("get_my_quiz_attempt") || msg.includes("schema cache") || msg.includes("does not exist")) {
      return (
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          {backLink}
          <div className="mt-6 text-5xl">🛠️</div>
          <h1 className="mt-4 text-2xl font-black text-slate-900">تحديث الامتحانات لسه مش متشغّل</h1>
          <p className="mt-2 text-sm leading-7 text-slate-500">
            الإدارة لازم تشغّل ملف <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">patch_quiz_review.sql</code> في
            Supabase SQL Editor عشان الامتحانات تشتغل.
          </p>
        </div>
      );
    }
  }

  let attempt = (attemptData as MyQuizAttempt | null) ?? null;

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
        for (const s of (signed ?? []) as Array<{ path?: string | null; signedUrl?: string | null }>) {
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

  const initialAttempt: InitialAttempt =
    attempt?.status === "pending"
      ? { status: "pending" }
      : attempt?.status === "released"
        ? { status: "released", result: attempt.result }
        : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6">
        {backLink}
        <p className="mt-2 text-xs font-bold text-brand">{courseTitle}</p>
        <h1 className="mt-0.5 text-2xl font-black text-slate-900">📝 {quiz.title}</h1>
        <p className="mt-1 text-xs font-semibold text-slate-400">
          {initialAttempt === null
            ? "جاوب على كل الأسئلة وبعدين اضغط «تسليم الإجابات» — كل طالب له محاولة واحدة، والنتيجة تظهر بعد مراجعة المدرس."
            : initialAttempt.status === "pending"
              ? "تم تسليم الامتحان — مستني مراجعة المدرس."
              : "النتيجة معتمدة من المدرس ✅"}
        </p>
      </div>
      <QuizRunner quiz={quiz} courseId={courseId} initialAttempt={initialAttempt} />
    </div>
  );
}
