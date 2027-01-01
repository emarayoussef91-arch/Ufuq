"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSession } from "@/lib/services/auth";
import {
  buildZoomAuthorizeUrl,
  createZoomMeetingApi,
  getValidTeacherZoomToken,
  getZoomConfig,
  isZoomConfigured,
} from "@/lib/services/zoom";
import { isSafeRecordingUrl, signZoomOAuthState, validateZoomMeetingInput } from "@/lib/utils/zoom";

export async function getZoomConnectUrlAction(): Promise<{
  ok: boolean;
  url?: string;
  error?: string;
}> {
  const session = await getSession();
  if (!session || (session.profile.role !== "teacher" && session.profile.role !== "admin")) {
    return { ok: false, error: "الربط متاح للمدرسين فقط" };
  }
  if (!isZoomConfigured()) {
    return {
      ok: false,
      error: "تكامل Zoom يحتاج ضبط ZOOM_CLIENT_ID و ZOOM_CLIENT_SECRET في إعدادات السيرفر.",
    };
  }
  const state = signZoomOAuthState(
    {
      tenantId: session.tenantId,
      teacherId: session.userId,
      exp: Date.now() + 10 * 60 * 1000,
    },
    getZoomConfig().stateSecret,
  );
  return { ok: true, url: buildZoomAuthorizeUrl(state) };
}

export async function disconnectZoomAction(): Promise<{ ok: boolean; error?: string }> {
  const session = await getSession();
  if (!session || (session.profile.role !== "teacher" && session.profile.role !== "admin")) {
    return { ok: false, error: "غير مصرح" };
  }
  const adminCtx = createAdminClient(session.tenantId);
  if (!adminCtx) return { ok: false, error: "تعذر تنفيذ العملية" };
  await adminCtx.client
    .from("zoom_connections")
    .delete()
    .eq("tenant_id", adminCtx.tenantId)
    .eq("teacher_id", session.userId);
  revalidatePath("/teacher");
  return { ok: true };
}

export async function createZoomMeetingAction(input: {
  courseId: string;
  topic: string;
  startTimeIso: string;
  durationMinutes: number;
}): Promise<{ ok: boolean; error?: string; sessionId?: string }> {
  const session = await getSession();
  if (!session || (session.profile.role !== "teacher" && session.profile.role !== "admin")) {
    return { ok: false, error: "جدولة الجلسات متاحة للمدرسين فقط" };
  }
  if (!isSupabaseConfigured() || session.isDemo || !isZoomConfigured()) {
    return { ok: false, error: "تكامل Zoom غير مفعّل حاليًا." };
  }

  const valid = validateZoomMeetingInput(input);
  if (!valid.ok) return { ok: false, error: valid.error };

  const supabase = await createClient();
  const { data: course } = await supabase
    .from("courses")
    .select("id, teacher_id")
    .eq("id", input.courseId)
    .eq("tenant_id", session.tenantId)
    .maybeSingle();
  if (!course || (course.teacher_id !== session.userId && session.profile.role !== "admin")) {
    return { ok: false, error: "غير مصرح لك بإنشاء جلسة لهذا الكورس" };
  }

  const accessToken = await getValidTeacherZoomToken(session.tenantId, session.userId);
  if (!accessToken) {
    return { ok: false, error: "اربط حساب Zoom أولاً أو أعد الربط لانتهاء صلاحية الجلسة." };
  }

  const meeting = await createZoomMeetingApi({
    accessToken,
    topic: valid.topic,
    startTimeIso: valid.startTimeIso,
    durationMinutes: valid.durationMinutes,
  });
  if (!meeting) return { ok: false, error: "تعذر إنشاء اجتماع Zoom، حاول مرة أخرى." };

  const startsAt = new Date(valid.startTimeIso);
  const endsAt = new Date(startsAt.getTime() + valid.durationMinutes * 60 * 1000);

  const { data: created, error: insertErr } = await supabase
    .from("live_sessions")
    .insert({
      tenant_id: session.tenantId,
      course_id: input.courseId,
      title: valid.topic,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    })
    .select("id")
    .single();
  if (insertErr || !created) return { ok: false, error: "تعذر حفظ الجلسة في قاعدة البيانات." };

  const adminCtx = createAdminClient(session.tenantId);
  if (adminCtx) {
    await adminCtx.client.from("live_session_links").upsert({
      tenant_id: adminCtx.tenantId,
      session_id: created.id,
      zoom_link: meeting.join_url,
      passcode: meeting.password,
    });
  }

  revalidatePath(`/teacher/courses/${input.courseId}`);
  return { ok: true, sessionId: String(created.id) };
}

export async function recordLiveAttendanceAction(sessionId: string): Promise<{ ok: boolean }> {
  const session = await getSession();
  if (!session || !isSupabaseConfigured() || session.isDemo) return { ok: false };
  const adminCtx = createAdminClient(session.tenantId);
  if (!adminCtx) return { ok: false };
  const { error } = await adminCtx.client.from("live_session_attendance").upsert(
    {
      tenant_id: adminCtx.tenantId,
      session_id: sessionId,
      student_id: session.userId,
    },
    { onConflict: "tenant_id,session_id,student_id" },
  );
  return { ok: !error };
}

export async function saveSessionRecordingAction(input: {
  sessionId: string;
  courseId: string;
  title: string;
  recordingUrl: string;
  isPublished: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const session = await getSession();
  if (!session || (session.profile.role !== "teacher" && session.profile.role !== "admin")) {
    return { ok: false, error: "إدارة التسجيلات متاحة للمدرسين فقط" };
  }
  if (!isSafeRecordingUrl(input.recordingUrl)) {
    return { ok: false, error: "رابط التسجيل يجب أن يبدأ بـ https://" };
  }
  const supabase = await createClient();
  const { data: course } = await supabase
    .from("courses")
    .select("id, teacher_id")
    .eq("id", input.courseId)
    .eq("tenant_id", session.tenantId)
    .maybeSingle();
  if (!course || (course.teacher_id !== session.userId && session.profile.role !== "admin")) {
    return { ok: false, error: "غير مصرح لك بهذا الكورس" };
  }
  const adminCtx = createAdminClient(session.tenantId);
  if (!adminCtx) return { ok: false, error: "تعذر الحفظ" };
  const { error } = await adminCtx.client.from("live_session_recordings").insert({
    tenant_id: adminCtx.tenantId,
    session_id: input.sessionId,
    course_id: input.courseId,
    title: input.title.trim().slice(0, 200),
    recording_url: input.recordingUrl.trim(),
    is_published: Boolean(input.isPublished),
  });
  if (error) return { ok: false, error: "تعذر حفظ التسجيل" };
  return { ok: true };
}
