"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSession } from "@/lib/services/auth";
import { generateAiCompletion, isAiConfigured } from "@/lib/services/ai-provider";
import {
  buildAiCacheKey,
  checkDailyAiQuota,
  estimateAiCostUsd,
  redactPiiForAi,
  selectRelevantContext,
  validateAiExamRequest,
  type AiDraftQuestion,
  type AiFeature,
} from "@/lib/utils/ai-education";

export type AiActionResult<T> = { ok: boolean; error?: string; data?: T; cached?: boolean };

async function checkQuota(tenantId: string, userId: string, feature: AiFeature): Promise<boolean> {
  const adminCtx = createAdminClient(tenantId);
  if (!adminCtx) return true;
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const { count } = await adminCtx.client
    .from("ai_usage_logs")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", adminCtx.tenantId)
    .eq("user_id", userId)
    .eq("feature", feature)
    .eq("cache_hit", false)
    .gte("created_at", startOfDay.toISOString());
  return checkDailyAiQuota(feature, count ?? 0);
}

async function logUsage(params: {
  tenantId: string;
  userId: string;
  feature: AiFeature;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  cacheHit: boolean;
}): Promise<void> {
  try {
    const adminCtx = createAdminClient(params.tenantId);
    if (!adminCtx) return;
    await adminCtx.client.from("ai_usage_logs").insert({
      tenant_id: adminCtx.tenantId,
      user_id: params.userId,
      feature: params.feature,
      provider: params.provider,
      model: params.model,
      prompt_tokens: params.promptTokens,
      completion_tokens: params.completionTokens,
      estimated_cost_usd: params.cacheHit
        ? 0
        : estimateAiCostUsd(params.model, params.promptTokens, params.completionTokens),
      cache_hit: params.cacheHit,
    });
  } catch {
    // Non-fatal
  }
}

async function verifyAuthorizedCourse(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantId: string,
  userId: string,
  role: string,
  courseId: string,
): Promise<{ ok: boolean; isTeacherOrAdmin: boolean }> {
  const { data: course } = await supabase
    .from("courses")
    .select("id, teacher_id")
    .eq("id", courseId)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (!course) return { ok: false, isTeacherOrAdmin: false };
  if (course.teacher_id === userId || role === "admin") {
    return { ok: true, isTeacherOrAdmin: true };
  }
  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("course_id", courseId)
    .eq("student_id", userId)
    .maybeSingle();
  return { ok: Boolean(enrollment), isTeacherOrAdmin: false };
}

/**
 * 1) Ufuq AI Tutor — strictly scoped to authorized course materials in the caller's tenant.
 */
export async function askAiTutorAction(input: {
  courseId: string;
  question: string;
}): Promise<AiActionResult<{ answer: string }>> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "المساعد الذكي متاح بعد ربط Supabase ومفتاح الذكاء الاصطناعي." };
  }
  if (!isAiConfigured()) {
    return { ok: false, error: "المساعد الذكي غير مفعّل حاليًا — راجع إعدادات السيرفر." };
  }

  const question = redactPiiForAi((input.question ?? "").trim());
  if (question.length < 3 || question.length > 1000) {
    return { ok: false, error: "اكتب سؤالًا واضحًا (3 إلى 1000 حرف)" };
  }

  const supabase = await createClient();
  const authz = await verifyAuthorizedCourse(
    supabase,
    session.tenantId,
    session.userId,
    session.profile.role,
    input.courseId,
  );
  if (!authz.ok) return { ok: false, error: "غير مصرح لك بسؤال المساعد عن هذا الكورس" };

  const cacheKey = buildAiCacheKey(session.tenantId, "tutor", `${input.courseId}:${question}`);
  const adminCtx = createAdminClient(session.tenantId);
  if (adminCtx) {
    const { data: cached } = await adminCtx.client
      .from("ai_response_cache")
      .select("response_json")
      .eq("cache_key", cacheKey)
      .eq("tenant_id", adminCtx.tenantId)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (cached?.response_json) {
      await logUsage({
        tenantId: session.tenantId,
        userId: session.userId,
        feature: "tutor",
        provider: "cache",
        model: "cache",
        promptTokens: 0,
        completionTokens: 0,
        cacheHit: true,
      });
      return { ok: true, cached: true, data: cached.response_json as { answer: string } };
    }
  }

  const withinQuota = await checkQuota(session.tenantId, session.userId, "tutor");
  if (!withinQuota) return { ok: false, error: "وصلت للحد اليومي لاستخدام المساعد الذكي." };

  const { data: lessons } = await supabase
    .from("lessons")
    .select("title, text_content")
    .eq("course_id", input.courseId)
    .eq("tenant_id", session.tenantId)
    .limit(40);

  const context = selectRelevantContext(
    (lessons ?? []).map((l) => ({
      title: String(l.title ?? ""),
      content: String(l.text_content ?? ""),
    })),
    question,
  );

  const completion = await generateAiCompletion({
    systemPrompt:
      "أنت «مساعد أُفُق التعليمي». أجب باللغة العربية بأسلوب تعليمي مبسط ومباشر اعتمادًا فقط على محتوى الكورس المرفق. إذا لم تجد الإجابة في المحتوى المرفق فاذكر ذلك بوضوح ولا تخترع معلومات عن كورسات أخرى.",
    userPrompt: `محتوى الكورس المصرح به:\n${context || "لا يوجد نص تفصيلي متاح."}\n\nسؤال الطالب: ${question}`,
    maxTokens: 600,
  });

  if (!completion.ok) return { ok: false, error: completion.error };

  const payload = { answer: completion.text };
  await logUsage({
    tenantId: session.tenantId,
    userId: session.userId,
    feature: "tutor",
    provider: completion.provider,
    model: completion.model,
    promptTokens: completion.promptTokens,
    completionTokens: completion.completionTokens,
    cacheHit: false,
  });

  if (adminCtx) {
    await adminCtx.client.from("ai_response_cache").upsert({
      cache_key: cacheKey,
      tenant_id: adminCtx.tenantId,
      feature: "tutor",
      response_json: payload,
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    });
  }

  return { ok: true, data: payload };
}

/**
 * 2) AI Exam Generator — Teacher/Admin ONLY. ALWAYS returns draft questions for manual review.
 */
export async function generateAiExamDraftAction(input: {
  courseId: string;
  topic: string;
  difficulty: string;
  count: number;
  types: string[];
}): Promise<AiActionResult<{ questions: AiDraftQuestion[] }>> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (session.profile.role !== "teacher" && session.profile.role !== "admin") {
    return { ok: false, error: "توليد الامتحانات متاح للمدرس أو الإدارة فقط" };
  }
  if (!isSupabaseConfigured() || session.isDemo || !isAiConfigured()) {
    return { ok: false, error: "ميزة توليد الامتحانات بالذكاء الاصطناعي غير مفعلة حاليًا." };
  }

  const valid = validateAiExamRequest(input);
  if (!valid.ok) return { ok: false, error: valid.error };

  const supabase = await createClient();
  const authz = await verifyAuthorizedCourse(
    supabase,
    session.tenantId,
    session.userId,
    session.profile.role,
    input.courseId,
  );
  if (!authz.isTeacherOrAdmin) return { ok: false, error: "غير مصرح لك بهذا الكورس" };

  const withinQuota = await checkQuota(session.tenantId, session.userId, "exam_generator");
  if (!withinQuota) return { ok: false, error: "وصلت للحد اليومي لتوليد الامتحانات." };

  const completion = await generateAiCompletion({
    systemPrompt:
      'أنت مصمم امتحانات عربي. أرجع JSON فقط بالشكل {"questions":[{"question_type":"mcq|true_false|essay","question_text":"...","options":["..."],"correct_option":0,"points":1}]} بدون أي نص خارجي. لن يُنشر أي سؤال قبل مراجعة المدرس.',
    userPrompt: `أنشئ ${valid.count} أسئلة بمستوى صعوبة ${valid.difficulty} من الأنواع [${valid.types.join(", ")}] حول الموضوع: ${valid.topic}`,
    maxTokens: 1200,
    jsonMode: true,
  });

  if (!completion.ok) return { ok: false, error: completion.error };

  await logUsage({
    tenantId: session.tenantId,
    userId: session.userId,
    feature: "exam_generator",
    provider: completion.provider,
    model: completion.model,
    promptTokens: completion.promptTokens,
    completionTokens: completion.completionTokens,
    cacheHit: false,
  });

  try {
    const parsed = JSON.parse(completion.text) as { questions?: Array<Partial<AiDraftQuestion>> };
    const questions: AiDraftQuestion[] = (parsed.questions ?? [])
      .slice(0, valid.count)
      .filter((q) => typeof q.question_text === "string" && q.question_text.trim().length > 0)
      .map((q) => ({
        question_type:
          q.question_type === "true_false" || q.question_type === "essay" ? q.question_type : "mcq",
        question_text: String(q.question_text).trim(),
        options: Array.isArray(q.options) ? q.options.map(String).slice(0, 4) : [],
        correct_option: typeof q.correct_option === "number" ? q.correct_option : null,
        points: typeof q.points === "number" && q.points > 0 ? Math.min(20, q.points) : 1,
        status: "draft", // Always draft — teacher must review before publishing.
      }));
    return { ok: true, data: { questions } };
  } catch {
    return { ok: false, error: "تعذر قراءة الأسئلة المولدة، حاول مرة أخرى." };
  }
}

/**
 * 3) AI Lecture Summary — authorized students/teachers/admin. Supports saving summaries.
 */
export async function summarizeLectureAction(input: {
  courseId: string;
  lessonId: string;
  transcriptText: string;
}): Promise<
  AiActionResult<{ summary: string; key_concepts: string[]; revision_questions: string[] }>
> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo || !isAiConfigured()) {
    return { ok: false, error: "ملخصات المحاضرات الذكية غير مفعلة حاليًا." };
  }

  const cleanText = redactPiiForAi((input.transcriptText ?? "").trim()).slice(0, 8000);
  if (cleanText.length < 40) {
    return { ok: false, error: "أدخل نص الدرس أو التفريغ الصوتي (40 حرفًا على الأقل)." };
  }

  const supabase = await createClient();
  const authz = await verifyAuthorizedCourse(
    supabase,
    session.tenantId,
    session.userId,
    session.profile.role,
    input.courseId,
  );
  if (!authz.ok) return { ok: false, error: "غير مصرح لك بتلخيص هذا الدرس" };

  const withinQuota = await checkQuota(session.tenantId, session.userId, "lecture_summary");
  if (!withinQuota) return { ok: false, error: "وصلت للحد اليومي لتلخيص المحاضرات." };

  const completion = await generateAiCompletion({
    systemPrompt:
      'لخّص النص التعليمي باللغة العربية وأرجع JSON فقط بالشكل {"summary":"...","key_concepts":["..."],"revision_questions":["..."]}.',
    userPrompt: cleanText,
    maxTokens: 800,
    jsonMode: true,
  });
  if (!completion.ok) return { ok: false, error: completion.error };

  await logUsage({
    tenantId: session.tenantId,
    userId: session.userId,
    feature: "lecture_summary",
    provider: completion.provider,
    model: completion.model,
    promptTokens: completion.promptTokens,
    completionTokens: completion.completionTokens,
    cacheHit: false,
  });

  try {
    const parsed = JSON.parse(completion.text) as {
      summary?: string;
      key_concepts?: string[];
      revision_questions?: string[];
    };
    const payload = {
      summary: String(parsed.summary ?? "").trim(),
      key_concepts: Array.isArray(parsed.key_concepts)
        ? parsed.key_concepts.map(String).slice(0, 8)
        : [],
      revision_questions: Array.isArray(parsed.revision_questions)
        ? parsed.revision_questions.map(String).slice(0, 6)
        : [],
    };
    return { ok: true, data: payload };
  } catch {
    return { ok: false, error: "تعذر تنسيق الملخص، حاول مرة أخرى." };
  }
}

export async function saveLectureSummaryAction(input: {
  courseId: string;
  lessonId: string;
  summary: string;
  key_concepts: string[];
  revision_questions: string[];
}): Promise<{ ok: boolean; error?: string }> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "حفظ الملخصات متاح بعد ربط Supabase." };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("ai_saved_summaries").upsert({
    tenant_id: session.tenantId,
    student_id: session.userId,
    course_id: input.courseId,
    lesson_id: input.lessonId,
    summary: input.summary.slice(0, 5000),
    key_concepts: input.key_concepts.slice(0, 12),
    revision_questions: input.revision_questions.slice(0, 10),
  });
  if (error) return { ok: false, error: "تعذر حفظ الملخص" };
  return { ok: true };
}
