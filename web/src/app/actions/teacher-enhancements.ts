"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSession } from "@/lib/services/auth";

export type ReorderResult = { ok: boolean; error?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function assertCourseOwnerOrAdmin(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantId: string,
  userId: string,
  role: string,
  courseId: string,
): Promise<boolean> {
  if (!UUID_RE.test(courseId)) return false;
  const { data: course } = await supabase
    .from("courses")
    .select("id, tenant_id, teacher_id")
    .eq("id", courseId)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (!course) return false;
  return course.teacher_id === userId || role === "admin";
}

export async function reorderSectionsAction(
  courseId: string,
  orderedSectionIds: string[],
): Promise<ReorderResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.profile.role !== "teacher" && session.profile.role !== "admin") {
    return { ok: false, error: "غير مصرح لك بتعديل ترتيب الأقسام" };
  }
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: true };
  }
  if (!Array.isArray(orderedSectionIds) || orderedSectionIds.length === 0) {
    return { ok: false, error: "قائمة الأقسام غير صالحة" };
  }
  if (!orderedSectionIds.every((id) => typeof id === "string" && UUID_RE.test(id))) {
    return { ok: false, error: "معرّفات الأقسام غير صالحة" };
  }

  const supabase = await createClient();
  const allowed = await assertCourseOwnerOrAdmin(
    supabase,
    session.tenantId,
    session.userId,
    session.profile.role,
    courseId,
  );
  if (!allowed) return { ok: false, error: "مش مسموح لك بتعديل هذا الكورس" };

  for (let i = 0; i < orderedSectionIds.length; i++) {
    const { error } = await supabase
      .from("sections")
      .update({ position: i + 1 })
      .eq("id", orderedSectionIds[i])
      .eq("course_id", courseId)
      .eq("tenant_id", session.tenantId);
    if (error) return { ok: false, error: "تعذر حفظ ترتيب الأقسام" };
  }

  revalidatePath(`/teacher/courses/${courseId}`);
  return { ok: true };
}

export async function reorderLessonsAction(
  courseId: string,
  sectionId: string,
  orderedLessonIds: string[],
): Promise<ReorderResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.profile.role !== "teacher" && session.profile.role !== "admin") {
    return { ok: false, error: "غير مصرح لك بتعديل ترتيب الدروس" };
  }
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: true };
  }
  if (
    !UUID_RE.test(sectionId) ||
    !Array.isArray(orderedLessonIds) ||
    orderedLessonIds.length === 0
  ) {
    return { ok: false, error: "بيانات الترتيب غير صالحة" };
  }
  if (!orderedLessonIds.every((id) => typeof id === "string" && UUID_RE.test(id))) {
    return { ok: false, error: "معرّفات الدروس غير صالحة" };
  }

  const supabase = await createClient();
  const allowed = await assertCourseOwnerOrAdmin(
    supabase,
    session.tenantId,
    session.userId,
    session.profile.role,
    courseId,
  );
  if (!allowed) return { ok: false, error: "مش مسموح لك بتعديل هذا الكورس" };

  for (let i = 0; i < orderedLessonIds.length; i++) {
    const { error } = await supabase
      .from("lessons")
      .update({ position: i + 1, section_id: sectionId })
      .eq("id", orderedLessonIds[i])
      .eq("course_id", courseId)
      .eq("tenant_id", session.tenantId);
    if (error) return { ok: false, error: "تعذر حفظ ترتيب الدروس" };
  }

  revalidatePath(`/teacher/courses/${courseId}`);
  return { ok: true };
}
