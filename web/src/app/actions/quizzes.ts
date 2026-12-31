"use server";

import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/services/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { translateQuizError } from "@/lib/utils/exams";
import type { ActiveQuizAttempt } from "@/lib/types";

export type SubmitQuizResult =
  | { ok: true; pendingReview: true; attemptNumber?: number; timedOut?: boolean }
  | { ok: false; error: string };

export type StartQuizResult =
  { ok: true; attempt: ActiveQuizAttempt } | { ok: false; error: string; expired?: boolean };

export type SaveProgressResult =
  { ok: true; savedAt: string } | { ok: false; error: string; expired?: boolean };

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QID_RE = /^[0-9a-f-]{36}$/i;

function allowedExt(ext: string): boolean {
  return ["pdf", "jpg", "jpeg", "png", "webp"].includes(ext);
}

function detectExt(file: File): string {
  const m = /\.([a-zA-Z0-9]+)$/.exec(file.name || "");
  const fromName = m ? m[1].toLowerCase() : "";
  if (fromName) return fromName === "jpeg" ? "jpg" : fromName;
  const type = (file.type || "").toLowerCase();
  if (type === "application/pdf") return "pdf";
  if (type === "image/jpeg") return "jpg";
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  return "";
}

function contentTypeFor(ext: string): string {
  if (ext === "pdf") return "application/pdf";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
}

function sanitizeAnswers(raw: unknown): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [qid, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!QID_RE.test(qid)) continue;
    if (typeof v === "number" && Number.isInteger(v) && v >= 0) {
      out[qid] = v;
    } else if (typeof v === "string" && v.trim()) {
      out[qid] = v.trim().slice(0, 5000);
    }
  }
  return out;
}

function sanitizeStringMap(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (QID_RE.test(k) && typeof v === "string" && v) out[k] = v;
  }
  return out;
}

function buildProgressPayload(
  answers: Record<string, number> | undefined,
  texts: Record<string, string> | undefined,
): Record<string, number | string> {
  const payload: Record<string, number | string> = {};
  if (answers && typeof answers === "object") {
    for (const [qid, v] of Object.entries(answers)) {
      if (QID_RE.test(qid) && typeof v === "number" && Number.isInteger(v) && v >= 0)
        payload[qid] = v;
    }
  }
  if (texts && typeof texts === "object") {
    for (const [qid, v] of Object.entries(texts)) {
      if (QID_RE.test(qid) && typeof v === "string" && v.trim())
        payload[qid] = v.trim().slice(0, 5000);
    }
  }
  return payload;
}

/** بدء أو استئناف محاولة امتحان (المحاولات والمؤقّت مفروضين من السيرفر) */
export async function startQuizAttemptAction(quizId: string): Promise<StartQuizResult> {
  if (!isSupabaseConfigured())
    return { ok: false, error: "الامتحانات متاحة بعد ربط قاعدة البيانات." };
  const id = String(quizId ?? "").trim();
  if (!UUID_RE.test(id)) return { ok: false, error: "الامتحان غير محدد" };

  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.isDemo)
    return { ok: false, error: "ده وضع تجريبي — الامتحانات بتتفعّل بعد ربط Supabase." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_quiz_attempt", { p_quiz_id: id });
  if (error) return { ok: false, error: translateQuizError(error.message ?? "") };

  const row = (data ?? null) as Record<string, unknown> | null;
  if (!row) return { ok: false, error: translateQuizError("") };

  if (row.submitted_expired === true) {
    return {
      ok: false,
      expired: true,
      error: "انتهى وقت المحاولة واتسلّمت تلقائيًا — حدّث الصفحة عشان تشوف النتيجة",
    };
  }

  const attempt: ActiveQuizAttempt = {
    attempt_id: String(row.attempt_id ?? ""),
    attempt_number: Number(row.attempt_number ?? 1) || 1,
    max_attempts: Number(row.max_attempts ?? 1) || 1,
    started_at: String(row.started_at ?? new Date().toISOString()),
    expires_at: row.expires_at ? String(row.expires_at) : null,
    remaining_seconds: typeof row.remaining_seconds === "number" ? row.remaining_seconds : null,
    answers: sanitizeAnswers(row.answers),
    answer_files: sanitizeStringMap(row.answer_files),
  };
  if (!attempt.attempt_id) return { ok: false, error: translateQuizError("") };
  return { ok: true, attempt };
}

/** حفظ تلقائي لمسودة إجابات المحاولة الجارية */
export async function saveQuizProgressAction(input: {
  quizId: string;
  attemptId: string;
  answers?: Record<string, number>;
  texts?: Record<string, string>;
}): Promise<SaveProgressResult> {
  const quizId = String(input?.quizId ?? "").trim();
  const attemptId = String(input?.attemptId ?? "").trim();
  if (!UUID_RE.test(quizId) || !UUID_RE.test(attemptId)) {
    return { ok: false, error: "المحاولة غير محددة" };
  }
  if (!isSupabaseConfigured())
    return { ok: false, error: "الامتحانات متاحة بعد ربط قاعدة البيانات." };

  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.isDemo) return { ok: false, error: "ده وضع تجريبي" };

  const supabase = await createClient();
  const payload = buildProgressPayload(input.answers, input.texts);
  const { data, error } = await supabase.rpc("save_quiz_progress", {
    p_quiz_id: quizId,
    p_attempt_id: attemptId,
    p_answers: payload,
    p_answer_files: {},
  });
  if (error) {
    const raw = error.message ?? "";
    const expired = raw.toLowerCase().includes("time expired");
    return { ok: false, error: translateQuizError(raw), expired };
  }
  const row = (data ?? null) as { saved_at?: string } | null;
  return { ok: true, savedAt: row?.saved_at ?? new Date().toISOString() };
}

export async function submitQuizAttemptAction(formData: FormData): Promise<SubmitQuizResult> {
  if (!isSupabaseConfigured())
    return { ok: false, error: "الامتحانات متاحة بعد ربط قاعدة البيانات." };

  const quizId = String(formData.get("quizId") ?? "").trim();
  if (!UUID_RE.test(quizId)) return { ok: false, error: "الامتحان غير محدد" };
  const attemptIdRaw = String(formData.get("attemptId") ?? "").trim();
  const attemptId = UUID_RE.test(attemptIdRaw) ? attemptIdRaw : null;

  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.isDemo)
    return { ok: false, error: "ده وضع تجريبي — الامتحانات بتتفعّل بعد ربط Supabase." };

  // 1) تجهيز الإجابات: اختيار من متعدد/صح وخطأ (رقم) + مقالي (نص)
  let rawAnswers: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(String(formData.get("answers") ?? "{}"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      rawAnswers = parsed as Record<string, unknown>;
  } catch {
    rawAnswers = {};
  }
  const cleanAnswers = sanitizeAnswers(rawAnswers);

  // 2) رفع ملفات الإجابات المقالية (PDF / صور) على bucket خاص
  const supabase = await createClient();
  const uploadedPaths: string[] = [];
  const fileMap: Record<string, string> = {};

  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("file_")) continue;
    const qid = key.slice(5);
    if (!QID_RE.test(qid)) continue;
    if (!(value instanceof File) || value.size === 0) continue;

    if (value.size > MAX_FILE_BYTES) {
      return {
        ok: false,
        error: "حجم ملف الإجابة أكبر من 10 ميجا — اضغط الملف أو صوّره بجودة أقل وحاول تاني",
      };
    }
    const ext = detectExt(value);
    if (!allowedExt(ext)) {
      return { ok: false, error: "الملفات المسموحة PDF أو صور (JPG / PNG / WEBP) بس" };
    }

    const path = `${quizId}/${session.userId}/${qid}-${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("quiz-answers").upload(path, value, {
      cacheControl: "3600",
      upsert: false,
      contentType: value.type || contentTypeFor(ext),
    });
    if (uploadError) {
      const m = (uploadError.message ?? "").toLowerCase();
      if (m.includes("bucket") || m.includes("not found")) {
        return {
          ok: false,
          error:
            "مساحة رفع ملفات الإجابات لسه مش متفعّلة — الإدارة لازم تشغّل ملف patch_quiz_review.sql في Supabase",
        };
      }
      return { ok: false, error: "تعذر رفع ملف الإجابة — جرّب تاني أو ارفع ملف أصغر" };
    }
    uploadedPaths.push(path);
    fileMap[qid] = path;
  }

  // 3) تسليم المحاولة للداتابيز (تصحيح تلقائي على السيرفر + فرض المؤقّت + إخفاء النتيجة لحد اعتماد المدرس)
  const { data, error } = await supabase.rpc("submit_quiz_attempt", {
    p_quiz_id: quizId,
    p_answers: cleanAnswers,
    p_answer_files: fileMap,
    p_attempt_id: attemptId,
  });

  if (error) {
    if (uploadedPaths.length > 0) {
      try {
        await supabase.storage.from("quiz-answers").remove(uploadedPaths);
      } catch {
        // تنظيف اختياري
      }
    }
    return { ok: false, error: translateQuizError(error.message ?? "") };
  }

  const row = (data ?? null) as { attempt_number?: number; timed_out?: boolean } | null;
  return {
    ok: true,
    pendingReview: true,
    attemptNumber: typeof row?.attempt_number === "number" ? row.attempt_number : undefined,
    timedOut: Boolean(row?.timed_out),
  };
}
