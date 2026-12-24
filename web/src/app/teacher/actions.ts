"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { cairoLocalInputToIso, slugify } from "@/lib/format";

const DEMO_MSG = "ده وضع تجريبي — اربط Supabase عشان تعدّل البيانات وتتحفظ.";
const LESSON_TYPES = ["video", "pdf", "text"] as const;

type TeacherCtx =
  | { session: NonNullable<Awaited<ReturnType<typeof getSession>>>; supabase: Awaited<ReturnType<typeof createClient>> }
  | { error: string };

async function teacherClient(): Promise<TeacherCtx> {
  const session = await getSession();
  if (!session) return { error: "لازم تسجّل الدخول الأول" };
  if (session.profile.role !== "teacher") return { error: "الصفحة دي للمدرسين فقط" };
  if (session.isDemo) return { error: DEMO_MSG };
  const supabase = await createClient();
  return { session, supabase };
}

export type CourseFormResult = { ok: boolean; error?: string; id?: string };

export async function createCourseAction(formData: FormData): Promise<CourseFormResult> {
  const ctx = await teacherClient();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const { session, supabase } = ctx;

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const price = Number(formData.get("price") ?? 0);
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const thumbnailUrl = String(formData.get("thumbnailUrl") ?? "").trim();

  if (!title) return { ok: false, error: "اكتب عنوان الكورس" };
  if (!Number.isFinite(price) || price < 0) return { ok: false, error: "السعر غير صحيح" };

  const slug = `${slugify(title)}-${Math.random().toString(36).slice(2, 6)}`;
  const { data, error } = await supabase
    .from("courses")
    .insert({
      teacher_id: session.userId,
      title,
      slug,
      description: description || null,
      price,
      category_id: categoryId ? Number(categoryId) : null,
      thumbnail_url: thumbnailUrl || null,
    })
    .select("id")
    .single();

  if (error || !data) {
    const msg = (error?.message ?? "").toLowerCase();
    if (msg.includes("row-level security") || msg.includes("row level security")) {
      return { ok: false, error: "حساب المدرس لسه محتاج موافقة الإدارة قبل إنشاء كورسات" };
    }
    return { ok: false, error: "تعذر إنشاء الكورس، حاول تاني" };
  }

  revalidatePath("/teacher");
  return { ok: true, id: data.id as string };
}

export async function updateCourseAction(formData: FormData): Promise<CourseFormResult> {
  const ctx = await teacherClient();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const { session, supabase } = ctx;

  const courseId = String(formData.get("courseId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const price = Number(formData.get("price") ?? 0);
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const thumbnailUrl = String(formData.get("thumbnailUrl") ?? "").trim();

  if (!courseId) return { ok: false, error: "الكورس غير محدد" };
  if (!title) return { ok: false, error: "اكتب عنوان الكورس" };
  if (!Number.isFinite(price) || price < 0) return { ok: false, error: "السعر غير صحيح" };

  const { error } = await supabase
    .from("courses")
    .update({
      title,
      description: description || null,
      price,
      category_id: categoryId ? Number(categoryId) : null,
      thumbnail_url: thumbnailUrl || null,
    })
    .eq("id", courseId)
    .eq("teacher_id", session.userId);

  if (error) return { ok: false, error: "تعذر حفظ التعديلات" };
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  revalidatePath("/teacher");
  return { ok: true, id: courseId };
}

function back(courseId: string, msg: string): never {
  redirect(`/teacher/courses/${courseId}?msg=${encodeURIComponent(msg)}`);
}

function fail(courseId: string, err: string): never {
  redirect(`/teacher/courses/${courseId}?err=${encodeURIComponent(err)}`);
}

async function checkOwnCourse(courseId: string) {
  const ctx = await teacherClient();
  if ("error" in ctx) fail(courseId, ctx.error);
  const { session, supabase } = ctx;
  const { data: course } = await supabase
    .from("courses")
    .select("id, teacher_id, status")
    .eq("id", courseId)
    .eq("teacher_id", session.userId)
    .maybeSingle();
  if (!course) fail(courseId, "الكورس غير موجود أو مش بتاعك");
  return { supabase, course };
}

export async function submitCourseAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const { supabase } = await checkOwnCourse(courseId);

  const { count: lessonCount } = await supabase
    .from("lessons")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId);
  if ((lessonCount ?? 0) <= 0) {
    fail(courseId, "لا يمكن إرسال الكورس للمراجعة بدون أي دروس. أضف درسًا واحدًا على الأقل ثم أعد المحاولة.");
  }

  const { error } = await supabase.rpc("submit_course_for_review", { p_course_id: courseId });
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("at least one lesson")) {
      fail(courseId, "لا يمكن إرسال الكورس للمراجعة بدون أي دروس. أضف درسًا واحدًا على الأقل ثم أعد المحاولة.");
    }
    fail(courseId, "تعذر إرسال الكورس للمراجعة — تأكد إنه مسودة أو مرفوض.");
  }
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath("/teacher");
  back(courseId, "تم إرسال الكورس للمراجعة ✅");
}

export async function deleteCourseAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const ctx = await teacherClient();
  if ("error" in ctx) redirect(`/teacher?err=${encodeURIComponent(ctx.error)}`);
  const { session, supabase } = ctx;
  const { error } = await supabase
    .from("courses")
    .delete()
    .eq("id", courseId)
    .eq("teacher_id", session.userId)
    .in("status", ["draft", "rejected"]);
  if (error) redirect(`/teacher/courses/${courseId}?err=${encodeURIComponent("تعذر حذف الكورس")}`);
  revalidatePath("/teacher");
  redirect("/teacher?msg=" + encodeURIComponent("تم حذف الكورس"));
}

export async function addSectionAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  if (!title) fail(courseId, "اكتب عنوان القسم");
  const { supabase } = await checkOwnCourse(courseId);

  const { count } = await supabase.from("sections").select("id", { count: "exact", head: true }).eq("course_id", courseId);
  const { error } = await supabase.from("sections").insert({ course_id: courseId, title, position: count ?? 0 });
  if (error) fail(courseId, "تعذر إضافة القسم");
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  back(courseId, "تمت إضافة القسم ✅");
}

export async function deleteSectionAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const sectionId = String(formData.get("sectionId") ?? "");
  const { supabase } = await checkOwnCourse(courseId);
  const { error } = await supabase.from("sections").delete().eq("id", sectionId).eq("course_id", courseId);
  if (error) fail(courseId, "تعذر حذف القسم");
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  back(courseId, "تم حذف القسم");
}

export async function addLessonAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const sectionId = String(formData.get("sectionId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const rawType = String(formData.get("type") ?? "video");
  const type = (LESSON_TYPES as readonly string[]).includes(rawType) ? rawType : "video";
  const videoUrl = String(formData.get("videoUrl") ?? "").trim();
  let contentUrl = String(formData.get("contentUrl") ?? "").trim();
  const textContent = String(formData.get("textContent") ?? "").trim();
  const minutes = Number(formData.get("durationMinutes") ?? 0) || 0;
  const isFreePreview = formData.get("isFreePreview") === "on" || formData.get("isFreePreview") === "1";

  if (!title) fail(courseId, "اكتب عنوان الدرس");
  const { supabase } = await checkOwnCourse(courseId);

  const { data: sec } = await supabase.from("sections").select("id").eq("id", sectionId).eq("course_id", courseId).maybeSingle();
  if (!sec) fail(courseId, "القسم غير موجود");

  // رفع ملف PDF من جهاز المدرس إلى bucket خاص (course-files)
  const pdfFile = formData.get("pdfFile");
  if (type === "pdf" && pdfFile instanceof File && pdfFile.size > 0) {
    if (pdfFile.size > 20 * 1024 * 1024) fail(courseId, "حجم ملف PDF أكبر من 20 ميجا");
    const isPdf = pdfFile.type === "application/pdf" || pdfFile.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) fail(courseId, "الملف المرفوع لازم يكون PDF");
    const safeName = (pdfFile.name || "file.pdf").replace(/[^\w.\-]+/g, "_");
    const path = `${courseId}/${Date.now()}-${safeName}`;
    const { error: uploadError } = await supabase.storage.from("course-files").upload(path, pdfFile, {
      cacheControl: "3600",
      upsert: false,
      contentType: "application/pdf",
    });
    if (uploadError) fail(courseId, "تعذر رفع ملف PDF — جرّب تاني أو استخدم ملف أصغر");
    contentUrl = path;
  }

  const { count } = await supabase.from("lessons").select("id", { count: "exact", head: true }).eq("section_id", sectionId);
  const { error } = await supabase.from("lessons").insert({
    course_id: courseId,
    section_id: sectionId,
    title,
    type,
    video_url: type === "video" ? videoUrl || null : null,
    content_url: type === "pdf" ? contentUrl || null : null,
    text_content: type === "text" ? textContent || null : null,
    duration_seconds: minutes > 0 ? Math.round(minutes * 60) : null,
    is_free_preview: isFreePreview,
    position: count ?? 0,
  });
  if (error) fail(courseId, "تعذر إضافة الدرس");
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  back(courseId, "تمت إضافة الدرس ✅");
}

export async function deleteLessonAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const lessonId = String(formData.get("lessonId") ?? "");
  const { supabase } = await checkOwnCourse(courseId);
  const { error } = await supabase.from("lessons").delete().eq("id", lessonId).eq("course_id", courseId);
  if (error) fail(courseId, "تعذر حذف الدرس");
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  back(courseId, "تم حذف الدرس");
}

export type UploadResult = { ok: boolean; url?: string; error?: string };

export async function uploadThumbnailAction(formData: FormData): Promise<UploadResult> {
  const ctx = await teacherClient();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const { session, supabase } = ctx;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "اختار صورة الكورس الأول" };
  if (!file.type.startsWith("image/")) return { ok: false, error: "الملف لازم يكون صورة (JPG / PNG / WebP)" };
  if (file.size > 3 * 1024 * 1024) return { ok: false, error: "حجم صورة الكورس أكبر من 3 ميجا" };

  const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${session.userId}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;

  const { error } = await supabase.storage.from("thumbnails").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type || "image/jpeg",
  });
  if (error) return { ok: false, error: "تعذر رفع صورة الكورس — جرّب صورة أصغر أو حاول تاني" };

  const { data } = supabase.storage.from("thumbnails").getPublicUrl(path);
  return { ok: true, url: data.publicUrl };
}

// ============================================================
//  الامتحانات والكويزات
// ============================================================

function quizBack(quizId: string, msg: string): never {
  redirect(`/teacher/quizzes/${quizId}?msg=${encodeURIComponent(msg)}`);
}

function quizFail(quizId: string, err: string): never {
  redirect(`/teacher/quizzes/${quizId}?err=${encodeURIComponent(err)}`);
}

function quizEntryFail(err: string): never {
  redirect(`/teacher?err=${encodeURIComponent(err)}`);
}

async function checkOwnQuiz(quizId: string) {
  const ctx = await teacherClient();
  if ("error" in ctx) quizEntryFail(ctx.error);
  const { session, supabase } = ctx;
  const { data: quiz } = await supabase.from("quizzes").select("id, course_id, title").eq("id", quizId).maybeSingle();
  if (!quiz) quizEntryFail("الامتحان غير موجود");
  const { data: course } = await supabase
    .from("courses")
    .select("id")
    .eq("id", quiz.course_id as string)
    .eq("teacher_id", session.userId)
    .maybeSingle();
  if (!course) quizEntryFail("الامتحان ده مش بتاعك");
  return { supabase, quiz };
}

export async function createQuizAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const passPercent = Number(formData.get("passPercent") ?? 60);
  const timeLimit = Number(formData.get("timeLimit") ?? 0);
  const lessonId = String(formData.get("lessonId") ?? "").trim();
  const isPublished = formData.get("isPublished") === "on" || formData.get("isPublished") === "1";

  if (!title) fail(courseId, "اكتب عنوان الامتحان");
  if (!Number.isFinite(passPercent) || passPercent < 0 || passPercent > 100) {
    fail(courseId, "نسبة النجاح لازم تكون بين 0 و 100");
  }
  const { supabase } = await checkOwnCourse(courseId);

  if (lessonId) {
    const { data: lesson } = await supabase
      .from("lessons")
      .select("id")
      .eq("id", lessonId)
      .eq("course_id", courseId)
      .maybeSingle();
    if (!lesson) fail(courseId, "الدرس المختار مش تابع للكورس");
  }

  const { count } = await supabase.from("quizzes").select("id", { count: "exact", head: true }).eq("course_id", courseId);
  const { data, error } = await supabase
    .from("quizzes")
    .insert({
      course_id: courseId,
      title,
      description: description || null,
      pass_percent: Math.round(passPercent),
      time_limit_minutes: Number.isFinite(timeLimit) && timeLimit > 0 ? Math.round(timeLimit) : null,
      lesson_id: lessonId || null,
      is_published: isPublished,
      position: count ?? 0,
    })
    .select("id")
    .single();

  if (error || !data) {
    const msg = (error?.message ?? "").toLowerCase();
    if (msg.includes("does not exist") || msg.includes("schema cache")) {
      fail(courseId, "جداول الامتحانات لسه مش متفعّلة — شغّل ملف patch_exams_payments.sql في Supabase الأول");
    }
    fail(courseId, "تعذر إنشاء الامتحان، حاول تاني");
  }

  revalidatePath(`/teacher/courses/${courseId}`);
  redirect(`/teacher/quizzes/${data.id}?msg=${encodeURIComponent("تم إنشاء الامتحان ✅ — ضيف الأسئلة دلوقتي")}`);
}

export async function updateQuizAction(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quizId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const passPercent = Number(formData.get("passPercent") ?? 60);
  const timeLimit = Number(formData.get("timeLimit") ?? 0);
  const lessonId = String(formData.get("lessonId") ?? "").trim();
  const isPublished = formData.get("isPublished") === "on" || formData.get("isPublished") === "1";

  if (!title) quizFail(quizId, "اكتب عنوان الامتحان");
  if (!Number.isFinite(passPercent) || passPercent < 0 || passPercent > 100) {
    quizFail(quizId, "نسبة النجاح لازم تكون بين 0 و 100");
  }

  const { supabase, quiz } = await checkOwnQuiz(quizId);
  const courseId = String(quiz.course_id ?? "");

  if (lessonId) {
    const { data: lesson } = await supabase
      .from("lessons")
      .select("id")
      .eq("id", lessonId)
      .eq("course_id", courseId)
      .maybeSingle();
    if (!lesson) quizFail(quizId, "الدرس المختار مش تابع للكورس");
  }

  const { error } = await supabase
    .from("quizzes")
    .update({
      title,
      description: description || null,
      pass_percent: Math.round(passPercent),
      time_limit_minutes: Number.isFinite(timeLimit) && timeLimit > 0 ? Math.round(timeLimit) : null,
      lesson_id: lessonId || null,
      is_published: isPublished,
    })
    .eq("id", quizId)
    .eq("course_id", courseId);
  if (error) quizFail(quizId, "تعذر حفظ التعديلات");

  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/teacher/quizzes/${quizId}`);
  quizBack(quizId, "تم حفظ التعديلات ✅");
}

export async function deleteQuizAction(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quizId") ?? "");
  const { supabase, quiz } = await checkOwnQuiz(quizId);
  const courseId = String(quiz.course_id ?? "");
  const { error } = await supabase.from("quizzes").delete().eq("id", quizId);
  if (error) quizFail(quizId, "تعذر حذف الامتحان");
  revalidatePath(`/teacher/courses/${courseId}`);
  redirect(`/teacher/courses/${courseId}?msg=${encodeURIComponent("تم حذف الامتحان")}`);
}

export async function addQuestionAction(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quizId") ?? "");
  const questionText = String(formData.get("questionText") ?? "").trim();
  const questionType = String(formData.get("questionType") ?? "mcq") === "essay" ? "essay" : "mcq";
  const rawOptions = [0, 1, 2, 3].map((i) => String(formData.get(`option${i}`) ?? "").trim());
  const correctOption = Number(formData.get("correctOption") ?? -1);
  const pointsRaw = Number(formData.get("points") ?? 1);

  if (!questionText) quizFail(quizId, "اكتب نص السؤال");

  const options: string[] = [];
  let correct = 0;

  if (questionType === "mcq") {
    // الاختيارات لازم تكون متسلسلة من غير فراغ في النص
    let gap = false;
    for (const o of rawOptions) {
      if (o) {
        if (gap) quizFail(quizId, "املأ الاختيارات بالترتيب من غير ما تسيب اختيار فاضي في النص");
        options.push(o);
      } else {
        gap = true;
      }
    }
    if (options.length < 2) quizFail(quizId, "لازم اختيارين على الأقل");
    if (!Number.isInteger(correctOption) || correctOption < 0 || correctOption >= options.length) {
      quizFail(quizId, "حدد الإجابة الصحيحة من الاختيارات المكتوبة");
    }
    correct = correctOption;
  }

  const points = Number.isFinite(pointsRaw) && pointsRaw > 0 ? Math.round(pointsRaw * 100) / 100 : 1;
  if (points > 100) quizFail(quizId, "درجة السؤال كبيرة جدًا");

  const { supabase, quiz } = await checkOwnQuiz(quizId);
  const { count } = await supabase
    .from("quiz_questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", quizId);
  const { error } = await supabase.from("quiz_questions").insert({
    quiz_id: quizId,
    question_text: questionText,
    question_type: questionType,
    options,
    correct_option: correct,
    points,
    position: count ?? 0,
  });
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("question_type") || msg.includes("schema cache") || msg.includes("does not exist")) {
      quizFail(quizId, "إضافة الأسئلة المقالية لسه مش متفعّلة — شغّل ملف patch_quiz_review.sql في Supabase الأول");
    }
    quizFail(quizId, "تعذر إضافة السؤال، حاول تاني");
  }

  revalidatePath(`/teacher/quizzes/${quizId}`);
  revalidatePath(`/teacher/courses/${quiz.course_id}`);
  const successMsg = questionType === "essay" ? "تمت إضافة السؤال المقالي ✅" : "تمت إضافة السؤال ✅";
  quizBack(quizId, successMsg);
}

/**
 * مراجعة محاولة طالب: حفظ درجات الأسئلة المقالية (اختياري)
 * + إظهار النتيجة للطالب أو إخفاؤها.
 * action: "save" (حفظ الدرجات بس) | "release" (إظهار النتيجة) | "hide" (إخفاء النتيجة)
 */
export async function reviewQuizAttemptAction(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quizId") ?? "");
  const attemptId = String(formData.get("attemptId") ?? "");
  const action = String(formData.get("action") ?? "save");

  const { supabase } = await checkOwnQuiz(quizId);

  const { data: quizRow } = await supabase.from("quizzes").select("pass_percent").eq("id", quizId).maybeSingle();
  const passPercent = Number((quizRow as { pass_percent?: number } | null)?.pass_percent ?? 60);

  const { data: attemptRow, error: attemptError } = await supabase
    .from("quiz_attempts")
    .select("*")
    .eq("id", attemptId)
    .eq("quiz_id", quizId)
    .maybeSingle();

  if (attemptError || !attemptRow) {
    const msg = (attemptError?.message ?? "").toLowerCase();
    if (msg.includes("results_released") || msg.includes("schema cache") || msg.includes("does not exist")) {
      quizFail(quizId, "أعمدة المراجعة لسه مش متفعّلة — شغّل ملف patch_quiz_review.sql في Supabase الأول");
    }
    quizFail(quizId, "المحاولة مش موجودة");
  }

  const { data: qRows } = await supabase
    .from("quiz_questions")
    .select("id, question_type, correct_option, points")
    .eq("quiz_id", quizId);

  type QRow = { id: string; question_type?: string | null; correct_option: number; points: number };
  const questions = ((qRows as QRow[] | null) ?? []).map((q) => ({
    id: q.id,
    type: q.question_type === "essay" ? ("essay" as const) : ("mcq" as const),
    correct: Number(q.correct_option ?? 0),
    points: Number(q.points ?? 0),
  }));

  const attempt = attemptRow as { answers?: Record<string, unknown> | null };
  const answers = attempt.answers && typeof attempt.answers === "object" ? attempt.answers : {};

  let score = 0;
  let maxScore = 0;
  const essayScores: Record<string, number> = {};

  for (const q of questions) {
    maxScore += q.points;
    if (q.type === "essay") {
      const raw = Number(formData.get(`essay_${q.id}`) ?? 0);
      const val = Number.isFinite(raw) ? Math.round(Math.min(q.points, Math.max(0, raw)) * 100) / 100 : 0;
      essayScores[q.id] = val;
      score += val;
    } else {
      const sel = answers[q.id];
      const selected = typeof sel === "number" ? sel : typeof sel === "string" && /^[0-9]+$/.test(sel) ? Number(sel) : null;
      if (selected !== null && selected === q.correct) score += q.points;
    }
  }

  maxScore = Math.round(maxScore * 100) / 100;
  score = Math.round(score * 100) / 100;
  const percent = maxScore > 0 ? Math.round((score / maxScore) * 10000) / 100 : 0;
  const passed = percent >= passPercent;

  const update: Record<string, unknown> = {
    essay_scores: essayScores,
    score,
    max_score: maxScore,
    percent,
    passed,
  };
  if (action === "release") {
    update.results_released = true;
    update.released_at = new Date().toISOString();
  } else if (action === "hide") {
    update.results_released = false;
    update.released_at = null;
  }

  const { error } = await supabase.from("quiz_attempts").update(update).eq("id", attemptId).eq("quiz_id", quizId);
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("results_released") || msg.includes("essay_scores") || msg.includes("schema cache") || msg.includes("does not exist")) {
      quizFail(quizId, "أعمدة المراجعة لسه مش متفعّلة — شغّل ملف patch_quiz_review.sql في Supabase الأول");
    }
    quizFail(quizId, "تعذر حفظ مراجعة المحاولة، حاول تاني");
  }

  revalidatePath(`/teacher/quizzes/${quizId}`);
  revalidatePath(`/teacher/courses/${quizId}`);
  const doneMsg =
    action === "release"
      ? "تم حفظ الدرجات وإظهار النتيجة للطالب ✅"
      : action === "hide"
        ? "تم حفظ الدرجات وإخفاء النتيجة عن الطالب"
        : "تم حفظ الدرجات ✅ (لسه مش ظاهرة للطالب لحد ما تدوس «إظهار النتيجة»)";
  quizBack(quizId, doneMsg);
}

export async function deleteQuestionAction(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quizId") ?? "");
  const questionId = String(formData.get("questionId") ?? "");
  const { supabase, quiz } = await checkOwnQuiz(quizId);
  const { error } = await supabase.from("quiz_questions").delete().eq("id", questionId).eq("quiz_id", quizId);
  if (error) quizFail(quizId, "تعذر حذف السؤال");
  revalidatePath(`/teacher/quizzes/${quizId}`);
  revalidatePath(`/teacher/courses/${quiz.course_id}`);
  quizBack(quizId, "تم حذف السؤال");
}

export async function updateTeacherProfileAction(formData: FormData): Promise<CourseFormResult> {
  const ctx = await teacherClient();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const { session, supabase } = ctx;

  const subject = String(formData.get("subject") ?? "").trim();
  const bio = String(formData.get("bio") ?? "").trim();
  const experience = Number(formData.get("experienceYears") ?? 0) || 0;
  const payoutMethod = String(formData.get("payoutMethod") ?? "").trim();
  const payoutDetails = String(formData.get("payoutDetails") ?? "").trim();

  const { error } = await supabase
    .from("teacher_profiles")
    .update({
      subject: subject || null,
      bio: bio || null,
      experience_years: Math.max(0, Math.round(experience)),
      payout_method: payoutMethod || null,
      payout_details: payoutDetails || null,
    })
    .eq("id", session.userId);
  if (error) return { ok: false, error: "تعذر حفظ البيانات" };
  revalidatePath("/teacher/profile");
  return { ok: true };
}

// ============================================================
//  البث المباشر (جلسات Zoom)
// ============================================================

export type LiveSessionResult = { ok: boolean; error?: string; id?: string };

export type LiveSessionInput = {
  title: string;
  zoomLink: string;
  passcode?: string;
  startAt: string;
  endAt: string;
};

const LIVE_PATCH_MSG =
  "جداول البث المباشر لسه مش متفعّلة — شغّل ملف patch_live_sessions.sql في Supabase الأول";

function liveSchemaMissing(error: { message?: string } | null | undefined): boolean {
  const msg = (error?.message ?? "").toLowerCase();
  return (
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("could not find the table")
  );
}

function parseLiveSessionInput(input: LiveSessionInput) {
  const title = String(input?.title ?? "").trim();
  const zoomLink = String(input?.zoomLink ?? "").trim();
  const passcode = String(input?.passcode ?? "").trim();
  const start = new Date(String(input?.startAt ?? ""));
  const end = new Date(String(input?.endAt ?? ""));

  if (!title) return { error: "اكتب عنوان الجلسة" } as const;
  if (title.length > 200) return { error: "عنوان الجلسة طويل جدًا (200 حرف كحد أقصى)" } as const;

  if (!zoomLink) return { error: "حط رابط الزوم" } as const;
  if (zoomLink.length > 1000) return { error: "رابط الزوم طويل جدًا" } as const;
  try {
    const url = new URL(zoomLink);
    if (url.protocol !== "https:") return { error: "رابط الزوم لازم يبدأ بـ https://" } as const;
  } catch {
    return { error: "رابط الزوم غير صحيح — لازم يبدأ بـ https://" } as const;
  }
  if (passcode.length > 100) return { error: "كلمة السر طويلة جدًا" } as const;

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { error: "حدد وقت البداية ووقت النهاية" } as const;
  }
  if (end.getTime() <= start.getTime()) {
    return { error: "وقت النهاية لازم يكون بعد وقت البداية" } as const;
  }

  return {
    title,
    zoomLink,
    passcode: passcode || null,
    startAt: start.toISOString(),
    endAt: end.toISOString(),
  } as const;
}

async function ownCourseClient(courseId: string) {
  const ctx = await teacherClient();
  if ("error" in ctx) return { error: ctx.error } as const;
  const { session, supabase } = ctx;
  const { data: course } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("teacher_id", session.userId)
    .maybeSingle();
  if (!course) return { error: "الكورس غير موجود أو مش بتاعك" } as const;
  return { supabase, userId: session.userId } as const;
}

async function ownLiveSessionClient(sessionId: string) {
  const ctx = await teacherClient();
  if ("error" in ctx) return { error: ctx.error } as const;
  const { session, supabase } = ctx;
  const { data: row } = await supabase
    .from("live_sessions")
    .select("id, course_id")
    .eq("id", sessionId)
    .maybeSingle();
  if (!row) return { error: "الجلسة غير موجودة" } as const;
  const courseId = row.course_id as string;
  const { data: course } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("teacher_id", session.userId)
    .maybeSingle();
  if (!course) return { error: "الجلسة دي مش تابعة لكورس من كورساتك" } as const;
  return { supabase, courseId } as const;
}

export async function createLiveSessionAction(
  input: LiveSessionInput & { courseId: string },
): Promise<LiveSessionResult> {
  const courseId = String(input?.courseId ?? "");
  if (!courseId) return { ok: false, error: "الكورس غير محدد" };
  const ctx = await ownCourseClient(courseId);
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const parsed = parseLiveSessionInput(input);
  if ("error" in parsed) return { ok: false, error: parsed.error };

  const { data, error } = await ctx.supabase
    .from("live_sessions")
    .insert({
      course_id: courseId,
      title: parsed.title,
      start_at: parsed.startAt,
      end_at: parsed.endAt,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error || !data) {
    if (liveSchemaMissing(error)) return { ok: false, error: LIVE_PATCH_MSG };
    const msg = (error?.message ?? "").toLowerCase();
    if (msg.includes("row-level security") || msg.includes("row level security")) {
      return { ok: false, error: "مش مسموح لك تضيف جلسات في الكورس ده" };
    }
    return { ok: false, error: "تعذر حفظ الجلسة، حاول تاني" };
  }

  const { error: linkError } = await ctx.supabase.from("live_session_links").insert({
    session_id: data.id,
    zoom_link: parsed.zoomLink,
    passcode: parsed.passcode,
  });

  if (linkError) {
    // نحذف الجلسة عشان ما تفضلش جلسة من غير رابط زوم
    await ctx.supabase.from("live_sessions").delete().eq("id", data.id);
    if (liveSchemaMissing(linkError)) return { ok: false, error: LIVE_PATCH_MSG };
    return { ok: false, error: "تعذر حفظ رابط الزوم، حاول تاني" };
  }

  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  return { ok: true, id: data.id as string };
}

export async function updateLiveSessionAction(
  input: LiveSessionInput & { sessionId: string },
): Promise<LiveSessionResult> {
  const sessionId = String(input?.sessionId ?? "");
  if (!sessionId) return { ok: false, error: "الجلسة غير محددة" };
  const ctx = await ownLiveSessionClient(sessionId);
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const parsed = parseLiveSessionInput(input);
  if ("error" in parsed) return { ok: false, error: parsed.error };

  const { error } = await ctx.supabase
    .from("live_sessions")
    .update({ title: parsed.title, start_at: parsed.startAt, end_at: parsed.endAt })
    .eq("id", sessionId);
  if (error) {
    if (liveSchemaMissing(error)) return { ok: false, error: LIVE_PATCH_MSG };
    return { ok: false, error: "تعذر حفظ التعديلات، حاول تاني" };
  }

  const { error: linkError } = await ctx.supabase
    .from("live_session_links")
    .upsert(
      { session_id: sessionId, zoom_link: parsed.zoomLink, passcode: parsed.passcode },
      { onConflict: "session_id" },
    );
  if (linkError) {
    if (liveSchemaMissing(linkError)) return { ok: false, error: LIVE_PATCH_MSG };
    return { ok: false, error: "تعذر حفظ رابط الزوم، حاول تاني" };
  }

  revalidatePath(`/teacher/courses/${ctx.courseId}`);
  revalidatePath(`/learn/${ctx.courseId}`);
  return { ok: true, id: sessionId };
}

export async function deleteLiveSessionAction(sessionId: string): Promise<LiveSessionResult> {
  const id = String(sessionId ?? "");
  if (!id) return { ok: false, error: "الجلسة غير محددة" };
  const ctx = await ownLiveSessionClient(id);
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const { error } = await ctx.supabase.from("live_sessions").delete().eq("id", id);
  if (error) {
    if (liveSchemaMissing(error)) return { ok: false, error: LIVE_PATCH_MSG };
    return { ok: false, error: "تعذر حذف الجلسة، حاول تاني" };
  }

  revalidatePath(`/teacher/courses/${ctx.courseId}`);
  revalidatePath(`/learn/${ctx.courseId}`);
  return { ok: true };
}

// ============================================================
//  الواجبات والتاسكات
// ============================================================

const ASSIGN_PATCH_MSG =
  "جداول الواجبات لسه مش متفعّلة — شغّل ملف patch_assignments.sql في Supabase الأول";

function assignmentSchemaMissing(error: { message?: string } | null | undefined): boolean {
  const msg = (error?.message ?? "").toLowerCase();
  return msg.includes("does not exist") || msg.includes("schema cache") || msg.includes("could not find the table");
}

const ASSIGNMENT_FILE_TYPES = ["pdf", "jpg", "png", "webp"] as const;

function assignmentFileExt(file: File): string {
  const m = /\.([a-zA-Z0-9]+)$/.exec(file.name || "");
  const fromName = (m ? m[1] : "").toLowerCase();
  if (fromName === "jpeg") return "jpg";
  if ((ASSIGNMENT_FILE_TYPES as readonly string[]).includes(fromName)) return fromName;
  const type = (file.type || "").toLowerCase();
  if (type === "application/pdf") return "pdf";
  if (type === "image/jpeg") return "jpg";
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  return "";
}

function assignmentContentType(ext: string): string {
  if (ext === "pdf") return "application/pdf";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
}

function assignmentBack(assignmentId: string, msg: string): never {
  redirect(`/teacher/assignments/${assignmentId}?msg=${encodeURIComponent(msg)}`);
}

function assignmentFail(assignmentId: string, err: string): never {
  redirect(`/teacher/assignments/${assignmentId}?err=${encodeURIComponent(err)}`);
}

function assignmentEntryFail(err: string): never {
  redirect(`/teacher?err=${encodeURIComponent(err)}`);
}

type ParsedAssignment = {
  title: string;
  description: string | null;
  dueAt: string | null;
  maxGrade: number;
  isPublished: boolean;
};

function parseAssignmentFields(
  formData: FormData,
): { ok: true; value: ParsedAssignment } | { ok: false; error: string } {
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const dueRaw = String(formData.get("dueAt") ?? "").trim();
  const maxGradeRaw = Number(formData.get("maxGrade") ?? 100);
  const isPublished = formData.get("isPublished") === "on" || formData.get("isPublished") === "1";

  if (!title) return { ok: false, error: "اكتب عنوان الواجب" };
  if (title.length > 200) return { ok: false, error: "عنوان الواجب طويل جدًا (200 حرف كحد أقصى)" };
  if (description.length > 5000) return { ok: false, error: "تعليمات الواجب طويلة جدًا (5000 حرف كحد أقصى)" };
  if (!Number.isFinite(maxGradeRaw) || maxGradeRaw <= 0) {
    return { ok: false, error: "الدرجة العظمى لازم تكون أكبر من صفر" };
  }
  if (maxGradeRaw > 1000) return { ok: false, error: "الدرجة العظمى كبيرة جدًا (1000 كحد أقصى)" };

  let dueAt: string | null = null;
  if (dueRaw) {
    // قيمة input datetime-local بتبقى بتوقيت القاهرة — بنحوّلها لـ ISO UTC
    const iso = cairoLocalInputToIso(dueRaw);
    if (!iso) return { ok: false, error: "موعد التسليم غير صحيح" };
    dueAt = iso;
  }

  return {
    ok: true,
    value: {
      title,
      description: description || null,
      dueAt,
      maxGrade: Math.round(maxGradeRaw * 100) / 100,
      isPublished,
    },
  };
}

async function uploadAssignmentAttachment(
  supabase: Awaited<ReturnType<typeof createClient>>,
  courseId: string,
  file: File,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  if (file.size > 10 * 1024 * 1024) return { ok: false, error: "حجم الملف المرفق أكبر من 10 ميجا" };
  const ext = assignmentFileExt(file);
  if (!ext) return { ok: false, error: "الملف المرفق لازم يكون PDF أو صورة (JPG / PNG / WEBP)" };
  const safeName = (file.name || `file.${ext}`).replace(/[^\w.\-]+/g, "_");
  // بنرفع على bucket الكورسات (course-files) تحت مسار الكورس عشان سياسات الصلاحيات الحالية
  const path = `${courseId}/assignments/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from("course-files").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type || assignmentContentType(ext),
  });
  if (error) return { ok: false, error: "تعذر رفع الملف المرفق — جرّب تاني أو ارفع ملف أصغر" };
  return { ok: true, path };
}

function parseAttachmentLink(
  formData: FormData,
): { ok: true; value: string | null } | { ok: false; error: string } {
  const raw = String(formData.get("attachmentLink") ?? "").trim();
  if (!raw) return { ok: true, value: null };
  if (raw.length > 1000) return { ok: false, error: "رابط المرفق طويل جدًا (1000 حرف كحد أقصى)" };
  if (!/^https?:\/\//i.test(raw)) {
    return { ok: false, error: "رابط المرفق لازم يبدأ بـ http:// أو https://" };
  }
  return { ok: true, value: raw };
}

const BOTH_ATTACH_MSG = "اختار ترفع ملف مرفق أو تحط رابط — مش الاتنين مع بعض";

async function checkOwnAssignment(assignmentId: string) {
  const ctx = await teacherClient();
  if ("error" in ctx) assignmentEntryFail(ctx.error);
  const { session, supabase } = ctx;

  const { data: assignment, error } = await supabase
    .from("assignments")
    .select("id, course_id, title, max_grade, attachment_url")
    .eq("id", assignmentId)
    .maybeSingle();
  if (error) {
    if (assignmentSchemaMissing(error)) assignmentEntryFail(ASSIGN_PATCH_MSG);
    assignmentEntryFail("تعذر تحميل الواجب، حاول تاني");
  }
  if (!assignment) assignmentEntryFail("الواجب غير موجود");

  const courseId = String(assignment.course_id ?? "");
  const { data: course } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("teacher_id", session.userId)
    .maybeSingle();
  if (!course) assignmentEntryFail("الواجب ده مش بتاعك");

  return { supabase, userId: session.userId, assignment, courseId };
}

export async function createAssignmentAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  if (!courseId) assignmentEntryFail("الكورس غير محدد");

  const { supabase } = await checkOwnCourse(courseId);
  const parsed = parseAssignmentFields(formData);
  if (!parsed.ok) fail(courseId, parsed.error);
  const v = parsed.value;

  const linkParsed = parseAttachmentLink(formData);
  if (!linkParsed.ok) fail(courseId, linkParsed.error);
  const attachmentLink = linkParsed.value;
  const file = formData.get("attachmentFile");
  const hasFile = file instanceof File && file.size > 0;
  if (hasFile && attachmentLink) fail(courseId, BOTH_ATTACH_MSG);

  let attachmentUrl: string | null = attachmentLink;
  if (hasFile && file instanceof File) {
    const up = await uploadAssignmentAttachment(supabase, courseId, file);
    if (!up.ok) fail(courseId, up.error);
    attachmentUrl = up.path;
  }

  const { count } = await supabase.from("assignments").select("id", { count: "exact", head: true }).eq("course_id", courseId);
  const { data, error } = await supabase
    .from("assignments")
    .insert({
      course_id: courseId,
      title: v.title,
      description: v.description,
      attachment_url: attachmentUrl,
      due_at: v.dueAt,
      max_grade: v.maxGrade,
      is_published: v.isPublished,
      position: count ?? 0,
    })
    .select("id")
    .single();

  if (error || !data) {
    if (assignmentSchemaMissing(error)) fail(courseId, ASSIGN_PATCH_MSG);
    const msg = (error?.message ?? "").toLowerCase();
    if (msg.includes("row-level security") || msg.includes("row level security")) {
      fail(courseId, "مش مسموح لك تضيف واجبات في الكورس ده");
    }
    fail(courseId, "تعذر إنشاء الواجب، حاول تاني");
  }

  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  redirect(
    `/teacher/assignments/${data.id}?msg=${encodeURIComponent("تم إنشاء الواجب ✅ — تقدر تعدّل بياناته وتصحح تسليمات الطلبة من هنا")}`,
  );
}

export async function updateAssignmentAction(formData: FormData): Promise<void> {
  const assignmentId = String(formData.get("assignmentId") ?? "");
  if (!assignmentId) assignmentEntryFail("الواجب غير محدد");

  const { supabase, assignment, courseId } = await checkOwnAssignment(assignmentId);
  const parsed = parseAssignmentFields(formData);
  if (!parsed.ok) assignmentFail(assignmentId, parsed.error);
  const v = parsed.value;

  const linkParsed = parseAttachmentLink(formData);
  if (!linkParsed.ok) assignmentFail(assignmentId, linkParsed.error);
  const attachmentLink = linkParsed.value;
  const file = formData.get("attachmentFile");
  const hasFile = file instanceof File && file.size > 0;
  if (hasFile && attachmentLink) assignmentFail(assignmentId, BOTH_ATTACH_MSG);

  let attachmentUrl: string | null = assignment.attachment_url ?? null;
  const removeAttachment = formData.get("removeAttachment") === "on" || formData.get("removeAttachment") === "1";
  if (removeAttachment) attachmentUrl = null;
  // رابط جديد يستبدل المرفق الحالي؛ وملف جديد يستبدل الاتنين
  if (attachmentLink) attachmentUrl = attachmentLink;

  if (hasFile && file instanceof File) {
    const up = await uploadAssignmentAttachment(supabase, courseId, file);
    if (!up.ok) assignmentFail(assignmentId, up.error);
    attachmentUrl = up.path;
  }

  const { error } = await supabase
    .from("assignments")
    .update({
      title: v.title,
      description: v.description,
      attachment_url: attachmentUrl,
      due_at: v.dueAt,
      max_grade: v.maxGrade,
      is_published: v.isPublished,
    })
    .eq("id", assignmentId);

  if (error) {
    if (assignmentSchemaMissing(error)) assignmentFail(assignmentId, ASSIGN_PATCH_MSG);
    assignmentFail(assignmentId, "تعذر حفظ تعديلات الواجب، حاول تاني");
  }

  revalidatePath(`/teacher/assignments/${assignmentId}`);
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  assignmentBack(assignmentId, "تم حفظ تعديلات الواجب ✅");
}

export async function deleteAssignmentAction(formData: FormData): Promise<void> {
  const assignmentId = String(formData.get("assignmentId") ?? "");
  if (!assignmentId) assignmentEntryFail("الواجب غير محدد");

  const { supabase, courseId } = await checkOwnAssignment(assignmentId);
  const { error } = await supabase.from("assignments").delete().eq("id", assignmentId);
  if (error) {
    if (assignmentSchemaMissing(error)) assignmentFail(assignmentId, ASSIGN_PATCH_MSG);
    assignmentFail(assignmentId, "تعذر حذف الواجب، حاول تاني");
  }

  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  redirect(`/teacher/courses/${courseId}?msg=${encodeURIComponent("تم حذف الواجب")}`);
}

export async function gradeAssignmentSubmissionAction(formData: FormData): Promise<void> {
  const assignmentId = String(formData.get("assignmentId") ?? "");
  const submissionId = String(formData.get("submissionId") ?? "");
  const gradeRaw = String(formData.get("grade") ?? "").trim();
  const feedback = String(formData.get("feedback") ?? "").trim();

  if (!assignmentId) assignmentEntryFail("الواجب غير محدد");
  const { supabase, userId, assignment, courseId } = await checkOwnAssignment(assignmentId);
  if (!submissionId) assignmentFail(assignmentId, "التسليم غير محدد");

  const maxGrade = Number(assignment.max_grade ?? 100);
  const grade = Number(gradeRaw);
  if (gradeRaw === "" || !Number.isFinite(grade)) assignmentFail(assignmentId, "اكتب درجة الطالب (رقم)");
  if (grade < 0) assignmentFail(assignmentId, "الدرجة لازم تكون صفر أو أكبر");
  if (grade > maxGrade) assignmentFail(assignmentId, `الدرجة أكبر من الدرجة العظمى (${maxGrade})`);
  if (feedback.length > 2000) assignmentFail(assignmentId, "التقييم طويل جدًا (2000 حرف كحد أقصى)");

  const { data: updated, error } = await supabase
    .from("assignment_submissions")
    .update({
      grade: Math.round(grade * 100) / 100,
      feedback: feedback || null,
      reviewed_at: new Date().toISOString(),
      reviewed_by: userId,
    })
    .eq("id", submissionId)
    .eq("assignment_id", assignmentId)
    .select("id");

  if (error) {
    if (assignmentSchemaMissing(error)) assignmentFail(assignmentId, ASSIGN_PATCH_MSG);
    assignmentFail(assignmentId, "تعذر حفظ الدرجة والتقييم، حاول تاني");
  }
  if (!updated || updated.length === 0) assignmentFail(assignmentId, "التسليم مش موجود أو مش تابع للواجب ده");

  revalidatePath(`/teacher/assignments/${assignmentId}`);
  revalidatePath(`/learn/${courseId}`);
  revalidatePath(`/learn/${courseId}/assignments/${assignmentId}`);
  assignmentBack(assignmentId, "تم حفظ الدرجة والتقييم ✅ — الطالب هيشوفهم على طول");
}
