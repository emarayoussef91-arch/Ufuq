"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/services/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export type SubmitAssignmentResult = { ok: true } | { ok: false; error: string };

const MAX_FILE_BYTES = 10 * 1024 * 1024;

function detectExt(file: File): string {
  const m = /\.([a-zA-Z0-9]+)$/.exec(file.name || "");
  const raw = (m ? m[1] : "").toLowerCase();
  const fromName = raw === "jpeg" ? "jpg" : raw;
  if (["pdf", "jpg", "png", "webp"].includes(fromName)) return fromName;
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

function translateAssignmentError(raw: string): string {
  const msg = (raw ?? "").toLowerCase();
  if (msg.includes("already reviewed"))
    return "المدرس صحح الواجب ده خلاص — مش متاح تعدّل التسليم بعد التصحيح";
  if (msg.includes("already submitted"))
    return "انت سلّمت الواجب ده قبل كده — حدّث الصفحة وحاول تاني";
  if (msg.includes("not enrolled")) return "الواجب ده متاح للطلبة المشتركين في الكورس فقط";
  if (msg.includes("not published")) return "الواجب ده مش متاح حاليًا";
  if (msg.includes("assignment not found")) return "الواجب غير موجود";
  if (msg.includes("answer too long")) return "الإجابة المكتوبة طويلة جدًا (5000 حرف كحد أقصى)";
  if (msg.includes("empty submission")) return "اكتب إجابة أو ارفع ملف (PDF أو صورة) قبل التسليم";
  if (msg.includes("you must be logged in")) return "لازم تسجّل الدخول الأول";
  if (
    msg.includes("could not find the function") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist")
  ) {
    return "نظام الواجبات لسه مش متفعّل — الإدارة لازم تشغّل ملف patch_assignments.sql في Supabase";
  }
  return "تعذر تسليم الواجب، حاول تاني";
}

export async function submitAssignmentAction(formData: FormData): Promise<SubmitAssignmentResult> {
  if (!isSupabaseConfigured())
    return { ok: false, error: "الواجبات متاحة بعد ربط قاعدة البيانات." };

  const assignmentId = String(formData.get("assignmentId") ?? "").trim();
  const courseId = String(formData.get("courseId") ?? "").trim();
  if (!assignmentId) return { ok: false, error: "الواجب غير محدد" };

  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.isDemo)
    return { ok: false, error: "ده وضع تجريبي — الواجبات بتتفعّل بعد ربط Supabase." };

  const answerText = String(formData.get("answerText") ?? "").trim();
  if (answerText.length > 5000) {
    return { ok: false, error: "الإجابة المكتوبة طويلة جدًا (5000 حرف كحد أقصى)" };
  }

  // 1) رفع ملف الإجابة (اختياري) على bucket خاص: <assignment_id>/<student_id>/<timestamp>.<ext>
  const supabase = await createClient();
  let filePath: string | null = null;
  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE_BYTES) {
      return {
        ok: false,
        error: "حجم ملف الإجابة أكبر من 10 ميجا — اضغط الملف أو صوّره بجودة أقل وحاول تاني",
      };
    }
    const ext = detectExt(file);
    if (!ext) {
      return { ok: false, error: "الملفات المسموحة PDF أو صور (JPG / PNG / WEBP) بس" };
    }

    const path = `${assignmentId}/${session.userId}/${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("assignment-files")
      .upload(path, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type || contentTypeFor(ext),
      });
    if (uploadError) {
      const m = (uploadError.message ?? "").toLowerCase();
      if (m.includes("bucket") || m.includes("not found")) {
        return {
          ok: false,
          error:
            "مساحة رفع ملفات الواجبات لسه مش متفعّلة — الإدارة لازم تشغّل ملف patch_assignments.sql في Supabase",
        };
      }
      if (
        m.includes("row-level security") ||
        m.includes("row level security") ||
        m.includes("policy")
      ) {
        return {
          ok: false,
          error: "مش مسموح ترفع ملف للواجب ده — تأكد إنك مشترك في الكورس وإن الواجب متاح",
        };
      }
      return { ok: false, error: "تعذر رفع ملف الإجابة — جرّب تاني أو ارفع ملف أصغر" };
    }
    filePath = path;
  }

  if (!answerText && !filePath) {
    return { ok: false, error: "اكتب إجابة أو ارفع ملف (PDF أو صورة) قبل التسليم" };
  }

  // 2) التسليم في الداتابيز (إنشاء أول مرة / تعديل قبل تصحيح المدرس)
  const { error } = await supabase.rpc("submit_assignment", {
    p_assignment_id: assignmentId,
    p_answer_text: answerText || null,
    p_file_url: filePath,
  });

  if (error) {
    if (filePath) {
      try {
        await supabase.storage.from("assignment-files").remove([filePath]);
      } catch {
        // تنظيف اختياري
      }
    }
    return { ok: false, error: translateAssignmentError(error.message ?? "") };
  }

  if (courseId) {
    revalidatePath(`/learn/${courseId}`);
  }
  revalidatePath(`/learn/${courseId}/assignments/${assignmentId}`);
  return { ok: true };
}
