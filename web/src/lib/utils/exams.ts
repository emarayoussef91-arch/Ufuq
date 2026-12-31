import type { QuestionType, StudentQuizQuestion } from "../types/index.ts";

export type StudentExamRow = {
  quiz_id: string;
  course_id: string;
  course_title: string;
  title: string;
  pass_percent: number;
  questions_count: number;
  max_attempts: number;
  attempts_count: number;
  status: "not_attempted" | "pending_review" | "released";
  score: number | null;
  max_score: number | null;
  percent: number | null;
  passed: boolean | null;
  submitted_at: string | null;
  released_at: string | null;
};

export type PartitionedExams = {
  available: StudentExamRow[];
  completed: StudentExamRow[];
  pending: StudentExamRow[];
};

export function questionTypeLabel(type: string | null | undefined): string {
  if (type === "essay") return "مقالي";
  if (type === "true_false") return "صح / خطأ";
  return "اختيار من متعدد";
}

export function isObjectiveQuestion(type: string | null | undefined): boolean {
  return type !== "essay";
}

/** يحدد إذا كان الطالب لسه يقدر يحل الامتحان (محاولات متبقية ولم ينجح بعد) */
export function canAttemptExam(
  row: Pick<StudentExamRow, "max_attempts" | "attempts_count" | "passed">,
): boolean {
  const max = Math.max(1, Number(row.max_attempts) || 1);
  const used = Math.max(0, Number(row.attempts_count) || 0);
  if (row.passed) return false;
  return used < max;
}

export function partitionExams(rows: StudentExamRow[]): PartitionedExams {
  const available: StudentExamRow[] = [];
  const completed: StudentExamRow[] = [];
  const pending: StudentExamRow[] = [];
  for (const row of rows) {
    if (row.status === "pending_review") {
      // مستني مراجعة المدرس — مش بنعرضه في «متاح» عشان ميتكررش، وبيظهر في «مستني النتيجة»
      pending.push(row);
    } else if (canAttemptExam(row)) {
      available.push(row);
    } else {
      completed.push(row);
    }
  }
  return { available, completed, pending };
}

export function formatQuizTimer(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return null;
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/**
 * يبني الإجابات اللي هتتبعت للسيرفر: أرقام للاختيار من متعدد/صح وخطأ، ونصوص للمقالي.
 * بيتجاهل أي إجابة مش من ضمن الأسئلة أو خارج نطاق الاختيارات.
 */
export function buildQuizAnswersPayload(
  questions: Array<Pick<StudentQuizQuestion, "id" | "question_type" | "options">>,
  answers: Record<string, number>,
  texts: Record<string, string>,
): Record<string, number | string> {
  const payload: Record<string, number | string> = {};
  for (const q of questions) {
    if (q.question_type === "essay") {
      const t = (texts[q.id] ?? "").trim();
      if (t) payload[q.id] = t.slice(0, 5000);
    } else {
      const chosen = answers[q.id];
      const optionCount = Array.isArray(q.options) ? q.options.length : 0;
      if (
        typeof chosen === "number" &&
        Number.isInteger(chosen) &&
        chosen >= 0 &&
        chosen < optionCount
      ) {
        payload[q.id] = chosen;
      }
    }
  }
  return payload;
}

/** يترجم أخطاء RPC الامتحانات لرسائل عربية واضحة */
export function translateQuizError(raw: string): string {
  const msg = (raw ?? "").toLowerCase();
  if (msg.includes("max attempts")) {
    return "استنفدت كل المحاولات المتاحة للامتحان ده";
  }
  if (msg.includes("time expired")) {
    return "انتهى وقت الامتحان — بنسلّم آخر إجابات محفوظة تلقائيًا";
  }
  if (msg.includes("already submitted")) {
    return "المحاولة دي اتسلّمت بالفعل";
  }
  if (msg.includes("attempt not found")) {
    return "المحاولة مش موجودة أو مش بتاعتك";
  }
  if (msg.includes("already attempted")) {
    return "سلّمت الامتحان ده قبل كده";
  }
  if (msg.includes("not enrolled")) {
    return "الامتحان ده متاح للطلبة المشتركين في الكورس فقط";
  }
  if (msg.includes("not published")) {
    return "الامتحان ده مش متاح حاليًا";
  }
  if (msg.includes("no questions")) {
    return "الامتحان لسه مفيهوش أسئلة";
  }
  if (msg.includes("quiz not found")) {
    return "الامتحان غير موجود";
  }
  if (msg.includes("not allowed")) {
    return "مش مسموح لك بالوصول للامتحان ده";
  }
  if (
    msg.includes("could not find the function") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist") ||
    msg.includes("answer_files") ||
    msg.includes("question_type") ||
    msg.includes("max_attempts")
  ) {
    return "تحديث الامتحانات لسه مش متشغّل — الإدارة لازم تشغّل ملف patch_full_platform.sql في Supabase";
  }
  return "تعذر تنفيذ العملية، حاول تاني";
}

export function quizAttemptStatusLabel(status: StudentExamRow["status"]): string {
  if (status === "pending_review") return "مستني مراجعة المدرس";
  if (status === "released") return "النتيجة ظاهرة";
  return "لسه محلتوش";
}

export function questionTypeFromRaw(raw: unknown): QuestionType {
  if (raw === "essay") return "essay";
  if (raw === "true_false") return "true_false";
  return "mcq";
}
