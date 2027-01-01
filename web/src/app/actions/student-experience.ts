"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSession } from "@/lib/services/auth";
import { XP_RULES, canAwardDailyXp, type GamificationEventType } from "@/lib/utils/gamification";
import {
  validateDiscussionBody,
  validateGoalInput,
  validateNoteInput,
} from "@/lib/utils/student-tools";
import {
  getLessonDiscussions,
  getLessonNotes,
  type LessonNoteRow,
} from "@/lib/services/student-experience";
import type { DiscussionRow } from "@/lib/utils/student-tools";

export type SimpleResult<T = undefined> = { ok: boolean; error?: string; data?: T };

const MISSING_SCHEMA_MSG =
  "هذه الميزة تتطلب تطبيق ملف الترحيل patch_student_experience.sql على قاعدة البيانات أولاً.";

function isMissingSchemaMsg(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes("does not exist") ||
    lower.includes("schema cache") ||
    lower.includes("could not find the table") ||
    lower.includes("could not find the function")
  );
}

/**
 * Server-side XP award helper (anti-abuse):
 * - Always derives tenantId & studentId from the verified server session.
 * - Enforces daily caps for user-generated actions (notes, discussions).
 * - Uses service-role-only RPC with unique event key (idempotent).
 */
async function awardXpSafely(params: {
  tenantId: string;
  studentId: string;
  eventType: GamificationEventType;
  sourceId: string;
}): Promise<void> {
  try {
    const adminCtx = createAdminClient(params.tenantId);
    if (!adminCtx) return;
    const { client: admin } = adminCtx;

    // Enforce daily caps on UGC events
    if (params.eventType === "note_created" || params.eventType === "discussion_post") {
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);
      const { count } = await admin
        .from("gamification_events")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", adminCtx.tenantId)
        .eq("student_id", params.studentId)
        .eq("event_type", params.eventType)
        .gte("created_at", startOfDay.toISOString());
      if (!canAwardDailyXp(params.eventType, count ?? 0)) return;
    }

    await admin.rpc("award_student_xp", {
      p_tenant_id: adminCtx.tenantId,
      p_student_id: params.studentId,
      p_event_type: params.eventType,
      p_source_id: params.sourceId,
      p_xp: XP_RULES[params.eventType],
    });
  } catch {
    // Non-fatal: core user action already succeeded
  }
}

async function verifyCourseAccess(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantId: string,
  userId: string,
  role: string,
  courseId: string,
): Promise<{ allowed: boolean; isModerator: boolean; teacherId: string | null }> {
  const { data: course } = await supabase
    .from("courses")
    .select("id, tenant_id, teacher_id")
    .eq("id", courseId)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (!course) return { allowed: false, isModerator: false, teacherId: null };

  const isTeacher = course.teacher_id === userId;
  const isAdmin = role === "admin";
  if (isTeacher || isAdmin) {
    return { allowed: true, isModerator: true, teacherId: String(course.teacher_id) };
  }

  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("course_id", courseId)
    .eq("student_id", userId)
    .maybeSingle();
  return {
    allowed: Boolean(enrollment),
    isModerator: false,
    teacherId: String(course.teacher_id),
  };
}

// ============================================================
//  1. Learning Goals
// ============================================================
export async function createLearningGoalAction(input: {
  title: string;
  weeklyLessonsTarget: number;
  targetDate?: string | null;
  courseId?: string | null;
}): Promise<SimpleResult<{ id: string }>> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "الأهداف التعليمية متاحة بعد ربط قاعدة البيانات." };
  }

  const valid = validateGoalInput(input);
  if (!valid.ok) return { ok: false, error: valid.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("student_learning_goals")
    .insert({
      tenant_id: session.tenantId,
      student_id: session.userId,
      course_id: input.courseId || null,
      title: valid.title,
      weekly_lessons_target: valid.weeklyLessonsTarget,
      target_date: valid.targetDate,
      status: "active",
    })
    .select("id")
    .single();

  if (error) {
    return {
      ok: false,
      error: isMissingSchemaMsg(error.message ?? "") ? MISSING_SCHEMA_MSG : "تعذر حفظ الهدف",
    };
  }
  revalidatePath("/dashboard");
  return { ok: true, data: { id: String(data.id) } };
}

export async function updateLearningGoalStatusAction(
  goalId: string,
  status: "active" | "completed" | "paused",
): Promise<SimpleResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "الأهداف التعليمية متاحة بعد ربط قاعدة البيانات." };
  }
  if (!goalId || !["active", "completed", "paused"].includes(status)) {
    return { ok: false, error: "بيانات غير صالحة" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("student_learning_goals")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", goalId)
    .eq("tenant_id", session.tenantId)
    .eq("student_id", session.userId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: "تعذر تحديث الهدف" };
  }

  if (status === "completed") {
    await awardXpSafely({
      tenantId: session.tenantId,
      studentId: session.userId,
      eventType: "goal_completed",
      sourceId: goalId,
    });
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteLearningGoalAction(goalId: string): Promise<SimpleResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "الأهداف التعليمية متاحة بعد ربط قاعدة البيانات." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("student_learning_goals")
    .delete()
    .eq("id", goalId)
    .eq("tenant_id", session.tenantId)
    .eq("student_id", session.userId);
  if (error) return { ok: false, error: "تعذر حذف الهدف" };
  revalidatePath("/dashboard");
  return { ok: true };
}

// ============================================================
//  2. Smart Lesson Notes
// ============================================================
export async function fetchLessonNotesAction(
  courseId: string,
  lessonId: string,
): Promise<SimpleResult<{ items: LessonNoteRow[]; schemaReady: boolean }>> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: true, data: { items: [], schemaReady: false } };
  }
  const res = await getLessonNotes(session.tenantId, session.userId, courseId, lessonId);
  return { ok: true, data: res };
}

export async function createLessonNoteAction(input: {
  courseId: string;
  lessonId: string;
  content: string;
  tag?: string | null;
  timestampRaw?: string | null;
}): Promise<SimpleResult<LessonNoteRow>> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "الملاحظات الذكية متاحة بعد ربط قاعدة البيانات." };
  }

  const valid = validateNoteInput(input);
  if (!valid.ok) return { ok: false, error: valid.error };

  const supabase = await createClient();
  const access = await verifyCourseAccess(
    supabase,
    session.tenantId,
    session.userId,
    session.profile.role,
    input.courseId,
  );
  if (!access.allowed) return { ok: false, error: "مش مسموح لك بإضافة ملاحظات لهذا الكورس" };

  const { data, error } = await supabase
    .from("lesson_notes")
    .insert({
      tenant_id: session.tenantId,
      student_id: session.userId,
      course_id: input.courseId,
      lesson_id: input.lessonId,
      content: valid.content,
      tag: valid.tag,
      video_timestamp_seconds: valid.videoTimestampSeconds,
    })
    .select(
      "id, course_id, lesson_id, content, video_timestamp_seconds, tag, created_at, updated_at",
    )
    .single();

  if (error) {
    return {
      ok: false,
      error: isMissingSchemaMsg(error.message ?? "") ? MISSING_SCHEMA_MSG : "تعذر حفظ الملاحظة",
    };
  }

  await awardXpSafely({
    tenantId: session.tenantId,
    studentId: session.userId,
    eventType: "note_created",
    sourceId: String(data.id),
  });

  return { ok: true, data: data as LessonNoteRow };
}

export async function updateLessonNoteAction(input: {
  noteId: string;
  content: string;
  tag?: string | null;
  timestampRaw?: string | null;
}): Promise<SimpleResult<LessonNoteRow>> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "الملاحظات الذكية متاحة بعد ربط قاعدة البيانات." };
  }

  const valid = validateNoteInput(input);
  if (!valid.ok) return { ok: false, error: valid.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lesson_notes")
    .update({
      content: valid.content,
      tag: valid.tag,
      video_timestamp_seconds: valid.videoTimestampSeconds,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.noteId)
    .eq("tenant_id", session.tenantId)
    .eq("student_id", session.userId)
    .select(
      "id, course_id, lesson_id, content, video_timestamp_seconds, tag, created_at, updated_at",
    )
    .maybeSingle();

  if (error || !data) return { ok: false, error: "تعذر تعديل الملاحظة" };
  return { ok: true, data: data as LessonNoteRow };
}

export async function deleteLessonNoteAction(noteId: string): Promise<SimpleResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "الملاحظات الذكية متاحة بعد ربط قاعدة البيانات." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("lesson_notes")
    .delete()
    .eq("id", noteId)
    .eq("tenant_id", session.tenantId)
    .eq("student_id", session.userId);
  if (error) return { ok: false, error: "تعذر حذف الملاحظة" };
  return { ok: true };
}

// ============================================================
//  3. Lesson Discussions & Moderation
// ============================================================
export async function fetchLessonDiscussionsAction(
  courseId: string,
  lessonId: string,
): Promise<SimpleResult<{ items: DiscussionRow[]; schemaReady: boolean }>> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: true, data: { items: [], schemaReady: false } };
  }
  const supabase = await createClient();
  const access = await verifyCourseAccess(
    supabase,
    session.tenantId,
    session.userId,
    session.profile.role,
    courseId,
  );
  if (!access.allowed) return { ok: false, error: "غير مصرح لك بعرض نقاشات هذا الكورس" };
  const res = await getLessonDiscussions(session.tenantId, courseId, lessonId);
  return { ok: true, data: res };
}

export async function createDiscussionAction(input: {
  courseId: string;
  lessonId: string;
  body: string;
  parentId?: string | null;
}): Promise<SimpleResult<DiscussionRow>> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "نظام النقاش متاح بعد ربط قاعدة البيانات." };
  }

  const valid = validateDiscussionBody(input.body);
  if (!valid.ok) return { ok: false, error: valid.error };

  const supabase = await createClient();
  const access = await verifyCourseAccess(
    supabase,
    session.tenantId,
    session.userId,
    session.profile.role,
    input.courseId,
  );
  if (!access.allowed) return { ok: false, error: "مش مسموح لك بالمشاركة في نقاش هذا الكورس" };

  let parentAuthorId: string | null = null;
  if (input.parentId) {
    const { data: parent } = await supabase
      .from("lesson_discussions")
      .select("id, author_id, course_id, lesson_id")
      .eq("id", input.parentId)
      .eq("tenant_id", session.tenantId)
      .maybeSingle();
    if (!parent || parent.course_id !== input.courseId || parent.lesson_id !== input.lessonId) {
      return { ok: false, error: "السؤال الأصلي غير موجود" };
    }
    parentAuthorId = String(parent.author_id);
  }

  const { data, error } = await supabase
    .from("lesson_discussions")
    .insert({
      tenant_id: session.tenantId,
      course_id: input.courseId,
      lesson_id: input.lessonId,
      parent_id: input.parentId || null,
      author_id: session.userId,
      body: valid.body,
    })
    .select("id, parent_id, author_id, body, is_pinned, is_resolved, is_hidden, created_at")
    .single();

  if (error) {
    return {
      ok: false,
      error: isMissingSchemaMsg(error.message ?? "") ? MISSING_SCHEMA_MSG : "تعذر نشر المشاركة",
    };
  }

  // Notify teacher on new question, or student on teacher/admin reply (best-effort)
  try {
    const adminCtx = createAdminClient(session.tenantId);
    if (adminCtx) {
      const targetUserId = input.parentId ? parentAuthorId : access.teacherId;
      if (targetUserId && targetUserId !== session.userId) {
        const isReply = Boolean(input.parentId);
        await adminCtx.client.from("notifications").insert({
          tenant_id: adminCtx.tenantId,
          user_id: targetUserId,
          type: "announcement",
          title: isReply ? "رد جديد على سؤالك" : "سؤال جديد على أحد دروسك",
          body: valid.body.slice(0, 140),
          link: `/learn/${input.courseId}?lesson=${encodeURIComponent(input.lessonId)}`,
          dedupe_key: `discussion:${data.id}:${targetUserId}`,
        });
      }
    }
  } catch {
    // Non-fatal
  }

  if (session.profile.role === "student") {
    await awardXpSafely({
      tenantId: session.tenantId,
      studentId: session.userId,
      eventType: "discussion_post",
      sourceId: String(data.id),
    });
  }

  return {
    ok: true,
    data: {
      id: String(data.id),
      parent_id: (data.parent_id as string | null) ?? null,
      author_id: String(data.author_id),
      author_name: session.profile.full_name,
      author_role: session.profile.role,
      body: String(data.body),
      is_pinned: Boolean(data.is_pinned),
      is_resolved: Boolean(data.is_resolved),
      is_hidden: Boolean(data.is_hidden),
      created_at: String(data.created_at),
    },
  };
}

export async function toggleDiscussionModerationAction(input: {
  courseId: string;
  discussionId: string;
  field: "is_pinned" | "is_resolved" | "is_hidden";
  value: boolean;
}): Promise<SimpleResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "الإشراف متاح بعد ربط قاعدة البيانات." };
  }
  if (!["is_pinned", "is_resolved", "is_hidden"].includes(input.field)) {
    return { ok: false, error: "إجراء غير صالح" };
  }

  const supabase = await createClient();
  const access = await verifyCourseAccess(
    supabase,
    session.tenantId,
    session.userId,
    session.profile.role,
    input.courseId,
  );
  if (!access.isModerator) {
    return { ok: false, error: "الإشراف متاح لمدرس الكورس أو الإدارة فقط" };
  }

  const { error } = await supabase
    .from("lesson_discussions")
    .update({ [input.field]: Boolean(input.value), updated_at: new Date().toISOString() })
    .eq("id", input.discussionId)
    .eq("tenant_id", session.tenantId)
    .eq("course_id", input.courseId);

  if (error) return { ok: false, error: "تعذر تحديث حالة السؤال" };
  return { ok: true };
}

export async function deleteDiscussionAction(
  courseId: string,
  discussionId: string,
): Promise<SimpleResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "الحذف متاح بعد ربط قاعدة البيانات." };
  }

  const supabase = await createClient();
  const access = await verifyCourseAccess(
    supabase,
    session.tenantId,
    session.userId,
    session.profile.role,
    courseId,
  );
  let query = supabase
    .from("lesson_discussions")
    .delete()
    .eq("id", discussionId)
    .eq("tenant_id", session.tenantId)
    .eq("course_id", courseId);
  if (!access.isModerator) {
    query = query.eq("author_id", session.userId);
  }
  const { error } = await query;
  if (error) return { ok: false, error: "تعذر حذف المشاركة" };
  return { ok: true };
}
