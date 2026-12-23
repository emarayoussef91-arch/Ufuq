"use server";

import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export type SubmitQuizResult = { ok: true; pendingReview: true } | { ok: false; error: string };

const MAX_FILE_BYTES = 10 * 1024 * 1024;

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

function translateQuizError(raw: string): string {
  const msg = (raw ?? "").toLowerCase();
  if (msg.includes("already attempted")) return "سلّمت الامتحان ده قبل كده — لكل طالب محاولة واحدة بس، والنتيجة هتظهر بعد مراجعة المدرس";
  if (msg.includes("not enrolled")) return "الامتحان ده متاح للطلبة المشتركين في الكورس فقط";
  if (msg.includes("not published")) return "الامتحان ده مش متاح حاليًا";
  if (msg.includes("no questions")) return "الامتحان لسه مفيهوش أسئلة";
  if (msg.includes("quiz not found")) return "الامتحان غير موجود";
  if (
    msg.includes("could not find the function") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist") ||
    msg.includes("answer_files") ||
    msg.includes("question_type")
  ) {
    return "تحديث الامتحانات لسه مش متشغّل — الإدارة لازم تشغّل ملف patch_quiz_review.sql في Supabase";
  }
  return "تعذر تسليم الامتحان، حاول تاني";
}

export async function submitQuizAttemptAction(formData: FormData): Promise<SubmitQuizResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "الامتحانات متاحة بعد ربط قاعدة البيانات." };

  const quizId = String(formData.get("quizId") ?? "").trim();
  if (!quizId) return { ok: false, error: "الامتحان غير محدد" };

  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.isDemo) return { ok: false, error: "ده وضع تجريبي — الامتحانات بتتفعّل بعد ربط Supabase." };

  // 1) تجهيز الإجابات: اختيار من متعدد (رقم) + مقالي (نص)
  let rawAnswers: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(String(formData.get("answers") ?? "{}"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) rawAnswers = parsed as Record<string, unknown>;
  } catch {
    rawAnswers = {};
  }

  const cleanAnswers: Record<string, number | string> = {};
  for (const [qid, v] of Object.entries(rawAnswers)) {
    if (!/^[0-9a-f-]{36}$/i.test(qid)) continue;
    if (typeof v === "number" && Number.isInteger(v) && v >= 0) {
      cleanAnswers[qid] = v;
    } else if (typeof v === "string" && v.trim()) {
      cleanAnswers[qid] = v.trim().slice(0, 5000);
    }
  }

  // 2) رفع ملفات الإجابات المقالية (PDF / صور) على bucket خاص
  const supabase = await createClient();
  const uploadedPaths: string[] = [];
  const fileMap: Record<string, string> = {};

  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("file_")) continue;
    const qid = key.slice(5);
    if (!/^[0-9a-f-]{36}$/i.test(qid)) continue;
    if (!(value instanceof File) || value.size === 0) continue;

    if (value.size > MAX_FILE_BYTES) {
      return { ok: false, error: "حجم ملف الإجابة أكبر من 10 ميجا — اضغط الملف أو صوّره بجودة أقل وحاول تاني" };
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
        return { ok: false, error: "مساحة رفع ملفات الإجابات لسه مش متفعّلة — الإدارة لازم تشغّل ملف patch_quiz_review.sql في Supabase" };
      }
      return { ok: false, error: "تعذر رفع ملف الإجابة — جرّب تاني أو ارفع ملف أصغر" };
    }
    uploadedPaths.push(path);
    fileMap[qid] = path;
  }

  // 3) تسليم المحاولة للداتابيز (تصحيح تلقائي للاختيار من متعدد + إخفاء النتيجة)
  const { error } = await supabase.rpc("submit_quiz_attempt", {
    p_quiz_id: quizId,
    p_answers: cleanAnswers,
    p_answer_files: fileMap,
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

  return { ok: true, pendingReview: true };
}
