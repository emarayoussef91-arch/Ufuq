"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/services/auth";
import { slugify } from "@/lib/utils/format";
import { resolvePublicTenantId } from "@/lib/utils/tenant";
import {
  ASSIGN_PATCH_MSG,
  BOTH_ATTACH_MSG,
  MAX_GRADE_BELOW_GRADES_MSG,
  assignmentSchemaMissing,
  hasGradeAboveMax,
  parseAssignmentFields,
  parseAttachmentLink,
  validateAssignmentGrade,
} from "@/lib/utils/assignment-rules";
import {
  cleanupAssignmentStorage,
  removeStorageObjects,
  uploadAssignmentAttachment,
} from "@/lib/services/assignment-storage";
import { deleteCourseWithCleanup } from "@/lib/services/course-delete";
import {
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_QUESTIONS,
  importFileExtension,
  parseImportRows,
  parseQuestionsFromText,
  validateImportDrafts,
  type ImportDraft,
  type ImportFileParseResult,
  type ImportQuestionsResult,
} from "@/lib/utils/quiz-import";

const DEMO_MSG = "ده وضع تجريبي — اربط Supabase عشان تعدّل البيانات وتتحفظ.";
const LESSON_TYPES = ["video", "pdf", "text"] as const;

type TeacherCtx =
  | {
      session: NonNullable<Awaited<ReturnType<typeof getSession>>>;
      supabase: Awaited<ReturnType<typeof createClient>>;
    }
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

function revalidatePublicCatalog() {
  const tenantId = resolvePublicTenantId();
  revalidatePath("/");
  revalidatePath("/courses");
  revalidatePath("/teachers");
  revalidateTag(`public-courses-${tenantId}`, { expire: 0 });
  revalidateTag(`public-teachers-${tenantId}`, { expire: 0 });
}

function isMissingTeacherAvatarColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  return (error.message ?? "").toLowerCase().includes("teacher_avatar_url");
}

export async function createCourseAction(formData: FormData): Promise<CourseFormResult> {
  const ctx = await teacherClient();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const { session, supabase } = ctx;

  // Enforce server-side approval check: unapproved or suspended teachers cannot create courses.
  const { data: teacherProfile } = await supabase
    .from("teacher_profiles")
    .select("is_approved")
    .eq("id", session.userId)
    .maybeSingle();
  if (!teacherProfile?.is_approved) {
    return {
      ok: false,
      error:
        "حساب المدرس غير معتمد أو موقوف حاليًا — تواصل مع الإدارة لتفعيل حسابك قبل إنشاء الكورسات.",
    };
  }

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const price = Number(formData.get("price") ?? 0);
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const thumbnailUrl = String(formData.get("thumbnailUrl") ?? "").trim();
  const teacherAvatarUrl = String(formData.get("teacherAvatarUrl") ?? "").trim();

  if (!title) return { ok: false, error: "اكتب عنوان الكورس" };
  if (!Number.isFinite(price) || price < 0) return { ok: false, error: "السعر غير صحيح" };

  const slug = `${slugify(title)}-${Math.random().toString(36).slice(2, 6)}`;
  const basePayload = {
    teacher_id: session.userId,
    title,
    slug,
    description: description || null,
    price,
    category_id: categoryId ? Number(categoryId) : null,
    thumbnail_url: thumbnailUrl || null,
  };

  let { data, error } = await supabase
    .from("courses")
    .insert({ ...basePayload, teacher_avatar_url: teacherAvatarUrl || null })
    .select("id")
    .single();

  // Backward-compatible fallback if patch_public_courses_and_teachers.sql has not been run yet
  if (isMissingTeacherAvatarColumn(error)) {
    const retry = await supabase.from("courses").insert(basePayload).select("id").single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    const msg = (error?.message ?? "").toLowerCase();
    if (msg.includes("row-level security") || msg.includes("row level security")) {
      return {
        ok: false,
        error: "حساب المدرس غير معتمد أو موقوف حاليًا — لازم موافقة الإدارة قبل إنشاء الكورسات.",
      };
    }
    return { ok: false, error: "تعذر إنشاء الكورس، حاول تاني" };
  }

  if (teacherAvatarUrl && !session.profile.avatar_url) {
    await supabase
      .from("profiles")
      .update({ avatar_url: teacherAvatarUrl })
      .eq("id", session.userId);
  }

  revalidatePath("/teacher");
  revalidatePublicCatalog();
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
  const teacherAvatarUrl = String(formData.get("teacherAvatarUrl") ?? "").trim();

  if (!courseId) return { ok: false, error: "الكورس غير محدد" };
  if (!title) return { ok: false, error: "اكتب عنوان الكورس" };
  if (!Number.isFinite(price) || price < 0) return { ok: false, error: "السعر غير صحيح" };

  const baseUpdate = {
    title,
    description: description || null,
    price,
    category_id: categoryId ? Number(categoryId) : null,
    thumbnail_url: thumbnailUrl || null,
  };

  let { error } = await supabase
    .from("courses")
    .update({ ...baseUpdate, teacher_avatar_url: teacherAvatarUrl || null })
    .eq("id", courseId)
    .eq("teacher_id", session.userId);

  if (isMissingTeacherAvatarColumn(error)) {
    const retry = await supabase
      .from("courses")
      .update(baseUpdate)
      .eq("id", courseId)
      .eq("teacher_id", session.userId);
    error = retry.error;
  }

  if (error) return { ok: false, error: "تعذر حفظ التعديلات" };

  if (teacherAvatarUrl) {
    await supabase
      .from("profiles")
      .update({ avatar_url: teacherAvatarUrl })
      .eq("id", session.userId);
  }

  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  revalidatePath("/teacher");
  revalidatePublicCatalog();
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
    fail(
      courseId,
      "لا يمكن إرسال الكورس للمراجعة بدون أي دروس. أضف درسًا واحدًا على الأقل ثم أعد المحاولة.",
    );
  }

  const { error } = await supabase.rpc("submit_course_for_review", { p_course_id: courseId });
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("at least one lesson")) {
      fail(
        courseId,
        "لا يمكن إرسال الكورس للمراجعة بدون أي دروس. أضف درسًا واحدًا على الأقل ثم أعد المحاولة.",
      );
    }
    fail(courseId, "تعذر إرسال الكورس للمراجعة — تأكد إنه مسودة أو مرفوض.");
  }
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath("/teacher");
  back(courseId, "تم إرسال الكورس للمراجعة ✅");
}

export async function deleteCourseAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "").trim();
  if (!courseId) redirect(`/teacher?err=${encodeURIComponent("الكورس غير محدد")}`);
  const ctx = await teacherClient();
  if ("error" in ctx) redirect(`/teacher?err=${encodeURIComponent(ctx.error)}`);
  const { supabase } = ctx;

  const res = await deleteCourseWithCleanup(supabase, courseId);
  if (!res.ok) redirect(`/teacher/courses/${courseId}?err=${encodeURIComponent(res.error)}`);

  revalidatePath("/teacher");
  revalidatePublicCatalog();
  revalidatePath("/dashboard");
  revalidatePath("/admin/courses");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/assignments");
  const msg =
    res.deleted_orders > 0
      ? `تم حذف الكورس "${res.course_title}" و${res.deleted_orders} طلب شراء مرتبط بيه`
      : `تم حذف الكورس "${res.course_title}"`;
  redirect("/teacher?msg=" + encodeURIComponent(msg));
}

export async function addSectionAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  if (!title) fail(courseId, "اكتب عنوان القسم");
  const { supabase } = await checkOwnCourse(courseId);

  const { count } = await supabase
    .from("sections")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId);
  const { error } = await supabase
    .from("sections")
    .insert({ course_id: courseId, title, position: count ?? 0 });
  if (error) fail(courseId, "تعذر إضافة القسم");
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  back(courseId, "تمت إضافة القسم ✅");
}

export async function deleteSectionAction(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const sectionId = String(formData.get("sectionId") ?? "");
  const { supabase } = await checkOwnCourse(courseId);
  const { error } = await supabase
    .from("sections")
    .delete()
    .eq("id", sectionId)
    .eq("course_id", courseId);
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
  const isFreePreview =
    formData.get("isFreePreview") === "on" || formData.get("isFreePreview") === "1";

  if (!title) fail(courseId, "اكتب عنوان الدرس");
  const { supabase } = await checkOwnCourse(courseId);

  const { data: sec } = await supabase
    .from("sections")
    .select("id")
    .eq("id", sectionId)
    .eq("course_id", courseId)
    .maybeSingle();
  if (!sec) fail(courseId, "القسم غير موجود");

  // رفع ملف PDF من جهاز المدرس إلى bucket خاص (course-files)
  const pdfFile = formData.get("pdfFile");
  if (type === "pdf" && pdfFile instanceof File && pdfFile.size > 0) {
    if (pdfFile.size > 20 * 1024 * 1024) fail(courseId, "حجم ملف PDF أكبر من 20 ميجا");
    const isPdf = pdfFile.type === "application/pdf" || pdfFile.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) fail(courseId, "الملف المرفوع لازم يكون PDF");
    const safeName = (pdfFile.name || "file.pdf").replace(/[^\w.\-]+/g, "_");
    const path = `${courseId}/${Date.now()}-${safeName}`;
    const { error: uploadError } = await supabase.storage
      .from("course-files")
      .upload(path, pdfFile, {
        cacheControl: "3600",
        upsert: false,
        contentType: "application/pdf",
      });
    if (uploadError) fail(courseId, "تعذر رفع ملف PDF — جرّب تاني أو استخدم ملف أصغر");
    contentUrl = path;
  }

  const { count } = await supabase
    .from("lessons")
    .select("id", { count: "exact", head: true })
    .eq("section_id", sectionId);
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
  const { error } = await supabase
    .from("lessons")
    .delete()
    .eq("id", lessonId)
    .eq("course_id", courseId);
  if (error) fail(courseId, "تعذر حذف الدرس");
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  back(courseId, "تم حذف الدرس");
}

export type UploadResult = { ok: boolean; url?: string; error?: string };

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp"]);
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

function validateImageFile(
  file: FormDataEntryValue | null,
  label: string,
): { ok: true; file: File; ext: string } | { ok: false; error: string } {
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: `اختار ${label} الأول` };
  }
  const ext = (file.name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!ALLOWED_IMAGE_TYPES.has(file.type) || (ext && !ALLOWED_IMAGE_EXTS.has(ext))) {
    return { ok: false, error: "الملف لازم يكون صورة فقط (JPG / PNG / WebP)" };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: `حجم ${label} أكبر من 3 ميجا` };
  }
  const safeExt =
    ext && ALLOWED_IMAGE_EXTS.has(ext)
      ? ext
      : file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
          ? "webp"
          : "jpg";
  return { ok: true, file, ext: safeExt };
}

export async function uploadThumbnailAction(formData: FormData): Promise<UploadResult> {
  const ctx = await teacherClient();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const { session, supabase } = ctx;

  const validated = validateImageFile(formData.get("file"), "صورة الكورس");
  if (!validated.ok) return { ok: false, error: validated.error };

  const path = `${session.userId}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${validated.ext}`;

  const { error } = await supabase.storage.from("thumbnails").upload(path, validated.file, {
    cacheControl: "3600",
    upsert: false,
    contentType: validated.file.type,
  });
  if (error) return { ok: false, error: "تعذر رفع صورة الكورس — جرّب صورة أصغر أو حاول تاني" };

  const { data } = supabase.storage.from("thumbnails").getPublicUrl(path);
  return { ok: true, url: data.publicUrl };
}

export async function uploadTeacherPhotoAction(formData: FormData): Promise<UploadResult> {
  const ctx = await teacherClient();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const { session, supabase } = ctx;

  const validated = validateImageFile(formData.get("file"), "صورة المدرس");
  if (!validated.ok) return { ok: false, error: validated.error };

  const path = `${session.userId}/teacher-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${validated.ext}`;

  const { error } = await supabase.storage.from("thumbnails").upload(path, validated.file, {
    cacheControl: "3600",
    upsert: false,
    contentType: validated.file.type,
  });
  if (error) return { ok: false, error: "تعذر رفع صورة المدرس — جرّب صورة أصغر أو حاول تاني" };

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
  const { data: quiz } = await supabase
    .from("quizzes")
    .select("id, course_id, title")
    .eq("id", quizId)
    .maybeSingle();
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
  const maxAttemptsRaw = Number(formData.get("maxAttempts") ?? 1);
  const maxAttempts = Number.isFinite(maxAttemptsRaw) ? Math.round(maxAttemptsRaw) : 1;
  const showAnswers = formData.get("showAnswers") === "on" || formData.get("showAnswers") === "1";
  const lessonId = String(formData.get("lessonId") ?? "").trim();
  const isPublished = formData.get("isPublished") === "on" || formData.get("isPublished") === "1";

  if (!title) fail(courseId, "اكتب عنوان الامتحان");
  if (!Number.isFinite(passPercent) || passPercent < 0 || passPercent > 100) {
    fail(courseId, "نسبة النجاح لازم تكون بين 0 و 100");
  }
  if (!Number.isFinite(maxAttemptsRaw) || maxAttempts < 1 || maxAttempts > 20) {
    fail(courseId, "عدد المحاولات لازم يكون من 1 لـ 20");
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

  const { count } = await supabase
    .from("quizzes")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId);
  const { data, error } = await supabase
    .from("quizzes")
    .insert({
      course_id: courseId,
      title,
      description: description || null,
      pass_percent: Math.round(passPercent),
      time_limit_minutes:
        Number.isFinite(timeLimit) && timeLimit > 0 ? Math.round(timeLimit) : null,
      max_attempts: maxAttempts,
      show_answers: showAnswers,
      lesson_id: lessonId || null,
      is_published: isPublished,
      position: count ?? 0,
    })
    .select("id")
    .single();

  if (error || !data) {
    const msg = (error?.message ?? "").toLowerCase();
    if (msg.includes("max_attempts") || msg.includes("show_answers")) {
      fail(
        courseId,
        "إعدادات المحاولات والإجابات لسه مش متفعّلة — شغّل ملف patch_full_platform.sql في Supabase الأول",
      );
    }
    if (msg.includes("does not exist") || msg.includes("schema cache")) {
      fail(
        courseId,
        "جداول الامتحانات لسه مش متفعّلة — شغّل ملف patch_exams_payments.sql في Supabase الأول",
      );
    }
    fail(courseId, "تعذر إنشاء الامتحان، حاول تاني");
  }

  revalidatePath(`/teacher/courses/${courseId}`);
  redirect(
    `/teacher/quizzes/${data.id}?msg=${encodeURIComponent("تم إنشاء الامتحان ✅ — ضيف الأسئلة دلوقتي")}`,
  );
}

export async function updateQuizAction(formData: FormData): Promise<void> {
  const quizId = String(formData.get("quizId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const passPercent = Number(formData.get("passPercent") ?? 60);
  const timeLimit = Number(formData.get("timeLimit") ?? 0);
  const maxAttemptsRaw = Number(formData.get("maxAttempts") ?? 1);
  const maxAttempts = Number.isFinite(maxAttemptsRaw) ? Math.round(maxAttemptsRaw) : 1;
  const showAnswers = formData.get("showAnswers") === "on" || formData.get("showAnswers") === "1";
  const lessonId = String(formData.get("lessonId") ?? "").trim();
  const isPublished = formData.get("isPublished") === "on" || formData.get("isPublished") === "1";

  if (!title) quizFail(quizId, "اكتب عنوان الامتحان");
  if (!Number.isFinite(passPercent) || passPercent < 0 || passPercent > 100) {
    quizFail(quizId, "نسبة النجاح لازم تكون بين 0 و 100");
  }
  if (!Number.isFinite(maxAttemptsRaw) || maxAttempts < 1 || maxAttempts > 20) {
    quizFail(quizId, "عدد المحاولات لازم يكون من 1 لـ 20");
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
      time_limit_minutes:
        Number.isFinite(timeLimit) && timeLimit > 0 ? Math.round(timeLimit) : null,
      max_attempts: maxAttempts,
      show_answers: showAnswers,
      lesson_id: lessonId || null,
      is_published: isPublished,
    })
    .eq("id", quizId)
    .eq("course_id", courseId);
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (msg.includes("max_attempts") || msg.includes("show_answers")) {
      quizFail(
        quizId,
        "إعدادات المحاولات والإجابات لسه مش متفعّلة — شغّل ملف patch_full_platform.sql في Supabase الأول",
      );
    }
    quizFail(quizId, "تعذر حفظ التعديلات");
  }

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
  const rawType = String(formData.get("questionType") ?? "mcq");
  const questionType: "mcq" | "essay" | "true_false" =
    rawType === "essay" ? "essay" : rawType === "true_false" ? "true_false" : "mcq";
  const rawOptions = [0, 1, 2, 3].map((i) => String(formData.get(`option${i}`) ?? "").trim());
  const correctOption = Number(formData.get("correctOption") ?? -1);
  const pointsRaw = Number(formData.get("points") ?? 1);

  if (!questionText) quizFail(quizId, "اكتب نص السؤال");

  const options: string[] = [];
  let correct = 0;

  if (questionType === "true_false") {
    if (correctOption !== 0 && correctOption !== 1) {
      quizFail(quizId, "حدد الإجابة الصحيحة: صح أو خطأ");
    }
    options.push("صح", "خطأ");
    correct = correctOption;
  } else if (questionType === "mcq") {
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

  const points =
    Number.isFinite(pointsRaw) && pointsRaw > 0 ? Math.round(pointsRaw * 100) / 100 : 1;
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
    if (questionType === "true_false" && msg.includes("question_type")) {
      quizFail(
        quizId,
        "إضافة أسئلة صح/خطأ لسه مش متفعّلة — شغّل ملف patch_full_platform.sql في Supabase الأول",
      );
    }
    if (
      msg.includes("question_type") ||
      msg.includes("schema cache") ||
      msg.includes("does not exist")
    ) {
      quizFail(
        quizId,
        "إضافة الأسئلة المقالية لسه مش متفعّلة — شغّل ملف patch_quiz_review.sql في Supabase الأول",
      );
    }
    quizFail(quizId, "تعذر إضافة السؤال، حاول تاني");
  }

  revalidatePath(`/teacher/quizzes/${quizId}`);
  revalidatePath(`/teacher/courses/${quiz.course_id}`);
  const successMsg =
    questionType === "essay"
      ? "تمت إضافة السؤال المقالي ✅"
      : questionType === "true_false"
        ? "تمت إضافة سؤال صح/خطأ ✅"
        : "تمت إضافة السؤال ✅";
  quizBack(quizId, successMsg);
}

/**
 * قراءة ملف أسئلة (Word / Excel / PDF / نص) وتحويله لمسودات قابلة للتعديل في المتصفح.
 * مش بتحفظ حاجة في قاعدة البيانات — الحفظ بيتم من importQuestionsAction بعد مراجعة المدرس.
 */
export async function parseImportFileAction(formData: FormData): Promise<ImportFileParseResult> {
  const quizId = String(formData.get("quizId") ?? "");
  const file = formData.get("file");

  await checkOwnQuiz(quizId);

  if (!(file instanceof File)) return { ok: false, error: "اختار ملف الأسئلة الأول" };
  if (file.size === 0) return { ok: false, error: "الملف فاضي — اختار ملف فيه أسئلة" };
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return {
      ok: false,
      error: `حجم الملف أكبر من ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} ميجا — قسّمه على أكتر من ملف.`,
    };
  }

  const ext = importFileExtension(file.name);
  if (!ext) {
    return {
      ok: false,
      error:
        "نوع الملف مش مدعوم — استخدم Word (.docx) أو Excel (.xlsx/.xls/.csv) أو PDF أو نص (.txt).",
    };
  }

  const buffer = await file.arrayBuffer();

  try {
    if (ext === "xlsx" || ext === "xls" || ext === "csv") {
      const XLSX = await import("xlsx");
      const source =
        ext === "csv"
          ? new TextDecoder("utf-8").decode(new Uint8Array(buffer)).replace(/^\uFEFF/, "")
          : buffer;
      const workbook = XLSX.read(source, { type: ext === "csv" ? "string" : "array" });
      const firstSheetName = workbook.SheetNames[0];
      const sheet = firstSheetName ? workbook.Sheets[firstSheetName] : null;
      if (!sheet) return { ok: false, error: "ملف Excel مفيهوش أي شيت فيه بيانات." };
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: false,
        defval: "",
        blankrows: false,
      });
      const res = parseImportRows(rows);
      return { ok: true, ...res, fileName: file.name, fileKind: "excel" };
    }

    if (ext === "docx") {
      const mammoth = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(buffer) });
      const res = parseQuestionsFromText(value ?? "");
      return { ok: true, ...res, fileName: file.name, fileKind: "word" };
    }

    if (ext === "pdf") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const extracted = await extractText(pdf, { mergePages: true });
      const text = Array.isArray(extracted.text) ? extracted.text.join("\n") : extracted.text;
      if (!text || !text.trim()) {
        return {
          ok: false,
          error:
            "ملف PDF مفيهوش نص قابل للقراءة (غالبًا صور ممسوحة ضوئيًا) — حوّله لـ Word/Excel أو الصق الأسئلة يدويًا.",
        };
      }
      const res = parseQuestionsFromText(text);
      return { ok: true, ...res, fileName: file.name, fileKind: "pdf" };
    }

    const text = new TextDecoder("utf-8").decode(new Uint8Array(buffer)).replace(/^\uFEFF/, "");
    const res = parseQuestionsFromText(text);
    return { ok: true, ...res, fileName: file.name, fileKind: "text" };
  } catch (err) {
    console.error("parseImportFileAction error:", err);
    return {
      ok: false,
      error:
        ext === "pdf"
          ? "تعذر قراءة ملف PDF — اتأكد إنه مش محمي بكلمة سر ومش تالف، أو حوّله لـ Word/Excel."
          : "تعذر قراءة الملف — اتأكد إنه مش تالف ومش محمي بكلمة سر، وجرّب تاني.",
    };
  }
}

/** حفظ كل الأسئلة المستوردة مرة واحدة بعد التحقق من الملكية ومن بيانات كل سؤال */
export async function importQuestionsAction(input: {
  quizId: string;
  drafts: ImportDraft[];
}): Promise<ImportQuestionsResult> {
  const quizId = typeof input?.quizId === "string" ? input.quizId : "";
  const rawDrafts = Array.isArray(input?.drafts) ? input.drafts : [];

  const { supabase, quiz } = await checkOwnQuiz(quizId);

  if (rawDrafts.length === 0) return { ok: false, error: "مفيش أسئلة جاهزة للحفظ" };
  if (rawDrafts.length > MAX_IMPORT_QUESTIONS) {
    return { ok: false, error: `أقصى عدد أسئلة في المرة الواحدة ${MAX_IMPORT_QUESTIONS} سؤال` };
  }

  const { values, errors } = validateImportDrafts(rawDrafts);
  if (errors.length > 0) {
    const first = errors[0];
    return {
      ok: false,
      error: `فيه ${errors.length} سؤال محتاج تعديل — أول مشكلة في سؤال رقم ${first.index + 1}: ${first.error}`,
    };
  }

  const { count } = await supabase
    .from("quiz_questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", quizId);
  const startPosition = count ?? 0;

  const payload = values.map((q, i) => ({
    quiz_id: quizId,
    question_text: q.question_text,
    question_type: q.question_type,
    options: q.options,
    correct_option: q.correct_option,
    points: q.points,
    position: startPosition + i,
  }));

  const { error } = await supabase.from("quiz_questions").insert(payload);
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (
      msg.includes("question_type") ||
      msg.includes("schema cache") ||
      msg.includes("does not exist")
    ) {
      return {
        ok: false,
        error:
          "أنواع الأسئلة (صح/خطأ والمقالي) لسه مش متفعّلة في قاعدة البيانات — شغّل ملف patch_full_platform.sql و patch_quiz_review.sql في Supabase الأول.",
      };
    }
    return { ok: false, error: "تعذر حفظ الأسئلة، حاول تاني" };
  }

  revalidatePath(`/teacher/quizzes/${quizId}`);
  revalidatePath(`/teacher/courses/${quiz.course_id}`);
  return { ok: true, inserted: values.length };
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

  const { data: quizRow } = await supabase
    .from("quizzes")
    .select("pass_percent")
    .eq("id", quizId)
    .maybeSingle();
  const passPercent = Number((quizRow as { pass_percent?: number } | null)?.pass_percent ?? 60);

  const { data: attemptRow, error: attemptError } = await supabase
    .from("quiz_attempts")
    .select("*")
    .eq("id", attemptId)
    .eq("quiz_id", quizId)
    .maybeSingle();

  if (attemptError || !attemptRow) {
    const msg = (attemptError?.message ?? "").toLowerCase();
    if (
      msg.includes("results_released") ||
      msg.includes("schema cache") ||
      msg.includes("does not exist")
    ) {
      quizFail(
        quizId,
        "أعمدة المراجعة لسه مش متفعّلة — شغّل ملف patch_quiz_review.sql في Supabase الأول",
      );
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
    type:
      q.question_type === "essay"
        ? ("essay" as const)
        : q.question_type === "true_false"
          ? ("true_false" as const)
          : ("mcq" as const),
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
      const val = Number.isFinite(raw)
        ? Math.round(Math.min(q.points, Math.max(0, raw)) * 100) / 100
        : 0;
      essayScores[q.id] = val;
      score += val;
    } else {
      const sel = answers[q.id];
      const selected =
        typeof sel === "number"
          ? sel
          : typeof sel === "string" && /^[0-9]+$/.test(sel)
            ? Number(sel)
            : null;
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

  const { error } = await supabase
    .from("quiz_attempts")
    .update(update)
    .eq("id", attemptId)
    .eq("quiz_id", quizId);
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (
      msg.includes("results_released") ||
      msg.includes("essay_scores") ||
      msg.includes("schema cache") ||
      msg.includes("does not exist")
    ) {
      quizFail(
        quizId,
        "أعمدة المراجعة لسه مش متفعّلة — شغّل ملف patch_quiz_review.sql في Supabase الأول",
      );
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
  const { error } = await supabase
    .from("quiz_questions")
    .delete()
    .eq("id", questionId)
    .eq("quiz_id", quizId);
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

function assignmentBack(assignmentId: string, msg: string): never {
  redirect(`/teacher/assignments/${assignmentId}?msg=${encodeURIComponent(msg)}`);
}

function assignmentFail(assignmentId: string, err: string): never {
  redirect(`/teacher/assignments/${assignmentId}?err=${encodeURIComponent(err)}`);
}

function assignmentEntryFail(err: string): never {
  redirect(`/teacher?err=${encodeURIComponent(err)}`);
}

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

  const { count } = await supabase
    .from("assignments")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId);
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
    if (attachmentUrl && !/^https?:\/\//i.test(attachmentUrl)) {
      await removeStorageObjects(supabase, "course-files", [attachmentUrl]);
    }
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

  // منع تقليل الدرجة العظمى عن أي درجة متصححة بالفعل
  if (v.maxGrade !== Number(assignment.max_grade ?? 100)) {
    const { data: gradedRows, error: gradedErr } = await supabase
      .from("assignment_submissions")
      .select("grade")
      .eq("assignment_id", assignmentId)
      .not("grade", "is", null);
    if (gradedErr) {
      if (assignmentSchemaMissing(gradedErr)) assignmentFail(assignmentId, ASSIGN_PATCH_MSG);
      assignmentFail(assignmentId, "تعذر التحقق من الدرجات الموجودة، حاول تاني");
    }
    const grades = ((gradedRows ?? []) as Array<{ grade: number | string | null }>).map(
      (r) => r.grade,
    );
    if (hasGradeAboveMax(grades, v.maxGrade))
      assignmentFail(assignmentId, MAX_GRADE_BELOW_GRADES_MSG);
  }

  const oldAttachment = assignment.attachment_url ?? null;
  let attachmentUrl: string | null = oldAttachment;
  const removeAttachment =
    formData.get("removeAttachment") === "on" || formData.get("removeAttachment") === "1";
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
    if (attachmentUrl && attachmentUrl !== oldAttachment && !/^https?:\/\//i.test(attachmentUrl)) {
      await removeStorageObjects(supabase, "course-files", [attachmentUrl]);
    }
    if (assignmentSchemaMissing(error)) assignmentFail(assignmentId, ASSIGN_PATCH_MSG);
    assignmentFail(assignmentId, "تعذر حفظ تعديلات الواجب، حاول تاني");
  }

  // لو المرفق القديم اتشال/اتستبدل، نمسح الملف القديم من التخزين (أفضل جهد)
  if (oldAttachment && oldAttachment !== attachmentUrl && !/^https?:\/\//i.test(oldAttachment)) {
    await removeStorageObjects(supabase, "course-files", [oldAttachment]);
  }

  revalidatePath(`/teacher/assignments/${assignmentId}`);
  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  revalidatePath("/admin/assignments");
  assignmentBack(assignmentId, "تم حفظ تعديلات الواجب ✅");
}

export async function deleteAssignmentAction(formData: FormData): Promise<void> {
  const assignmentId = String(formData.get("assignmentId") ?? "");
  if (!assignmentId) assignmentEntryFail("الواجب غير محدد");

  const { supabase, courseId, assignment } = await checkOwnAssignment(assignmentId);

  // نجمع ملفات تسليمات الطلبة قبل الحذف لتنظيفها من التخزين بعد نجاح الحذف
  const { data: subRows } = await supabase
    .from("assignment_submissions")
    .select("file_url")
    .eq("assignment_id", assignmentId);
  const submissionPaths = ((subRows ?? []) as Array<{ file_url: string | null }>)
    .map((s) => s.file_url ?? "")
    .filter(Boolean);

  const { error } = await supabase.from("assignments").delete().eq("id", assignmentId);
  if (error) {
    if (assignmentSchemaMissing(error)) assignmentFail(assignmentId, ASSIGN_PATCH_MSG);
    assignmentFail(assignmentId, "تعذر حذف الواجب، حاول تاني");
  }

  await cleanupAssignmentStorage(supabase, {
    assignmentId,
    attachmentUrl: assignment.attachment_url ?? null,
    submissionPaths,
  });

  revalidatePath(`/teacher/courses/${courseId}`);
  revalidatePath(`/learn/${courseId}`);
  revalidatePath("/admin/assignments");
  revalidatePath("/admin/assignments/" + assignmentId);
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
  const gradeParsed = validateAssignmentGrade(gradeRaw, maxGrade);
  if (!gradeParsed.ok) assignmentFail(assignmentId, gradeParsed.error);
  const grade = gradeParsed.grade;
  if (feedback.length > 2000) assignmentFail(assignmentId, "التقييم طويل جدًا (2000 حرف كحد أقصى)");

  const { data: updated, error } = await supabase
    .from("assignment_submissions")
    .update({
      grade,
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
  if (!updated || updated.length === 0)
    assignmentFail(assignmentId, "التسليم مش موجود أو مش تابع للواجب ده");

  revalidatePath(`/teacher/assignments/${assignmentId}`);
  revalidatePath(`/learn/${courseId}`);
  revalidatePath(`/learn/${courseId}/assignments/${assignmentId}`);
  assignmentBack(assignmentId, "تم حفظ الدرجة والتقييم ✅ — الطالب هيشوفهم على طول");
}

// ============================================================
//  طلب تحويل الأرباح (رصيد المدرس)
// ============================================================

export async function requestPayoutAction(formData: FormData): Promise<void> {
  const path = "/teacher/earnings";
  const fail = (text: string): never => redirect(`${path}?err=${encodeURIComponent(text)}`);

  const amount = Number(formData.get("amount") ?? 0);
  const method = String(formData.get("method") ?? "").trim();
  const details = String(formData.get("details") ?? "").trim();

  const ctx = await teacherClient();
  if ("error" in ctx) redirect(`${path}?err=${encodeURIComponent(ctx.error)}`);
  const { supabase } = ctx;

  if (!Number.isFinite(amount) || amount < 1) fail("أقل مبلغ للتحويل 1 جنيه");
  if (amount > 1000000) fail("مبلغ التحويل كبير جدًا — راجع الإدارة");
  if (!method) fail("اختار طريقة استلام الأرباح");
  if (details.length > 500) fail("بيانات الاستلام طويلة جدًا (500 حرف كحد أقصى)");

  const { error } = await supabase.rpc("request_payout", {
    p_amount: Math.round(amount * 100) / 100,
    p_method: method,
    p_details: details || null,
  });

  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (
      msg.includes("could not find") ||
      msg.includes("schema cache") ||
      msg.includes("does not exist")
    ) {
      fail(
        "طلبات التحويل لسه مش متفعّلة — الإدارة لازم تشغّل ملف patch_full_platform.sql في Supabase الأول",
      );
    }
    if (msg.includes("exceeds available"))
      fail("المبلغ أكبر من رصيدك المتاح حاليًا (بعد خصم الطلبات المعلقة)");
    if (msg.includes("not an approved teacher"))
      fail("حساب المدرس لسه مش معتمد — تواصل مع الإدارة");
    if (msg.includes("invalid amount")) fail("مبلغ التحويل غير صحيح");
    if (msg.includes("logged in")) fail("لازم تسجّل الدخول الأول");
    fail("تعذر إرسال طلب التحويل، حاول تاني");
  }

  revalidatePath(path);
  revalidatePath("/admin/payouts");
  redirect(
    `${path}?msg=${encodeURIComponent(
      "تم إرسال طلب التحويل ✅ — هيظهر في سجل التحويلات «قيد المراجعة» لحد ما الإدارة تأكده وتحوّل المبلغ.",
    )}`,
  );
}
