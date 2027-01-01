"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSession } from "@/lib/services/auth";
import { XP_RULES } from "@/lib/utils/gamification";

export type ProgressActionResult = { ok: boolean; error?: string };

function isMissingSchema(message: string | undefined): boolean {
  const msg = (message ?? "").toLowerCase();
  return (
    msg.includes("lesson_progress") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

/**
 * تسجيل إن الطالب فتح درس (completed=false) أو خلّصه (completed=true).
 * بتشتغل بس للطالب المشترك في الكورس.
 */
export async function markLessonProgressAction(input: {
  courseId: string;
  lessonId: string;
  completed?: boolean;
}): Promise<ProgressActionResult> {
  if (!isSupabaseConfigured()) return { ok: true };

  const session = await getSession();
  if (!session || session.isDemo) return { ok: true };

  const supabase = await createClient();

  // نتأكد إن الدرس فعلاً تابع للكورس
  const { data: lesson } = await supabase
    .from("lessons")
    .select("id, course_id")
    .eq("id", input.lessonId)
    .eq("course_id", input.courseId)
    .maybeSingle();
  if (!lesson) return { ok: false, error: "الدرس مش موجود في الكورس ده" };

  // لازم يكون مشترك في الكورس عشان نسجّل تقدمه
  const { data: enr } = await supabase
    .from("enrollments")
    .select("id")
    .eq("course_id", input.courseId)
    .eq("student_id", session.userId)
    .maybeSingle();
  if (!enr) return { ok: true }; // المدرس/الأدمن بيتفرجوا — مش محتاجين تسجيل تقدم

  const now = new Date().toISOString();

  const { data: existing, error: selectError } = await supabase
    .from("lesson_progress")
    .select("id, completed_at")
    .eq("student_id", session.userId)
    .eq("lesson_id", input.lessonId)
    .maybeSingle();

  if (selectError) {
    if (isMissingSchema(selectError.message)) {
      return {
        ok: false,
        error: "متابعة التقدم محتاجة تشغيل patch_platform_updates.sql في Supabase الأول",
      };
    }
    return { ok: false, error: "تعذر حفظ تقدمك، حاول تاني" };
  }

  if (existing) {
    const update: Record<string, unknown> = { last_viewed_at: now };
    if (input.completed && !existing.completed_at) update.completed_at = now;
    const { error } = await supabase.from("lesson_progress").update(update).eq("id", existing.id);
    if (error) {
      if (isMissingSchema(error.message)) {
        return {
          ok: false,
          error: "متابعة التقدم محتاجة تشغيل patch_platform_updates.sql في Supabase الأول",
        };
      }
      return { ok: false, error: "تعذر حفظ تقدمك، حاول تاني" };
    }
    if (input.completed && !existing.completed_at) {
      try {
        const adminCtx = createAdminClient(session.tenantId);
        if (adminCtx) {
          await adminCtx.client.rpc("award_student_xp", {
            p_tenant_id: adminCtx.tenantId,
            p_student_id: session.userId,
            p_event_type: "lesson_complete",
            p_source_id: input.lessonId,
            p_xp: XP_RULES.lesson_complete,
          });
        }
      } catch {
        // Non-fatal if Phase 2 migration not applied yet
      }
    }
    return { ok: true };
  }

  const { error: insertError } = await supabase.from("lesson_progress").insert({
    student_id: session.userId,
    course_id: input.courseId,
    lesson_id: input.lessonId,
    last_viewed_at: now,
    completed_at: input.completed ? now : null,
  });
  if (insertError) {
    // لو اتحفظ في نفس اللحظة من تاب تاني — مش مشكلة
    if (insertError.code === "23505") return { ok: true };
    if (isMissingSchema(insertError.message)) {
      return {
        ok: false,
        error: "متابعة التقدم محتاجة تشغيل patch_platform_updates.sql في Supabase الأول",
      };
    }
    return { ok: false, error: "تعذر حفظ تقدمك، حاول تاني" };
  }
  if (input.completed) {
    try {
      const adminCtx = createAdminClient(session.tenantId);
      if (adminCtx) {
        await adminCtx.client.rpc("award_student_xp", {
          p_tenant_id: adminCtx.tenantId,
          p_student_id: session.userId,
          p_event_type: "lesson_complete",
          p_source_id: input.lessonId,
          p_xp: XP_RULES.lesson_complete,
        });
      }
    } catch {
      // Non-fatal if Phase 2 migration not applied yet
    }
  }
  return { ok: true };
}
