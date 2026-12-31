import type { createClient } from "../supabase/server.ts";
import { removeStorageObjects, removeStoragePrefix } from "./assignment-storage.ts";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type DeleteCourseResult =
  { ok: true; deleted_orders: number; course_title: string } | { ok: false; error: string };

/**
 * حذف كورس بأي حالة (للأدمن أو المدرس صاحب الكورس) عبر RPC delete_course:
 * - بيمسح طلبات الكورس (orders) الأول ثم الكورس نفسه (cascade للدروس/الامتحانات/الواجبات/الشهادات...).
 * - التحويلات (payouts) القديمة بتفضل زي ما هي.
 * - تنظيف أفضل جهد لملفات التخزين المرتبطة (course-files / receipts / assignment-files / quiz-answers).
 */
export async function deleteCourseWithCleanup(
  supabase: Supabase,
  courseId: string,
): Promise<DeleteCourseResult> {
  // 1) نجمع مسارات الملفات قبل الحذف لأن الـ RPC بيمسح الصفوف
  let receiptPaths: string[] = [];
  let assignmentIds: string[] = [];
  let quizIds: string[] = [];
  let submissionPaths: string[] = [];
  try {
    const [ordersRes, assignRes, quizRes] = await Promise.all([
      supabase.from("orders").select("receipt_url").eq("course_id", courseId),
      supabase.from("assignments").select("id").eq("course_id", courseId),
      supabase.from("quizzes").select("id").eq("course_id", courseId),
    ]);
    receiptPaths = ((ordersRes.data ?? []) as Array<{ receipt_url: string | null }>)
      .map((o) => o.receipt_url ?? "")
      .filter(Boolean);
    assignmentIds = ((assignRes.data ?? []) as Array<{ id: string }>).map((a) => a.id);
    quizIds = ((quizRes.data ?? []) as Array<{ id: string }>).map((q) => q.id);
    if (assignmentIds.length > 0) {
      const { data: subs } = await supabase
        .from("assignment_submissions")
        .select("file_url")
        .in("assignment_id", assignmentIds);
      submissionPaths = ((subs ?? []) as Array<{ file_url: string | null }>)
        .map((s) => s.file_url ?? "")
        .filter(Boolean);
    }
  } catch {
    // تنظيف اختياري
  }

  // 2) الحذف الذري في قاعدة البيانات
  const { data, error } = await supabase.rpc("delete_course", { p_course_id: courseId });
  if (error) {
    const msg = (error.message ?? "").toLowerCase();
    if (
      msg.includes("could not find") ||
      msg.includes("schema cache") ||
      msg.includes("does not exist")
    ) {
      return {
        ok: false,
        error:
          "حذف الكورس مع طلباته لسه مش متفعّل — لازم يتشغّل ملف patch_full_platform.sql في Supabase الأول",
      };
    }
    if (msg.includes("not allowed")) return { ok: false, error: "مش مسموح لك تحذف الكورس ده" };
    if (msg.includes("course not found"))
      return { ok: false, error: "الكورس غير موجود أو اتحذف بالفعل" };
    if (msg.includes("logged in")) return { ok: false, error: "لازم تسجّل الدخول الأول" };
    return { ok: false, error: "تعذر حذف الكورس، حاول تاني" };
  }

  // 3) تنظيف ملفات التخزين (أفضل جهد — الأخطاء مش بتأثر على نتيجة الحذف)
  try {
    await removeStorageObjects(supabase, "receipts", receiptPaths);
    await removeStorageObjects(supabase, "assignment-files", submissionPaths);
    await removeStoragePrefix(supabase, "course-files", courseId);
    for (const qid of quizIds) await removeStoragePrefix(supabase, "quiz-answers", qid);
    for (const aid of assignmentIds) await removeStoragePrefix(supabase, "assignment-files", aid);
  } catch {
    // تنظيف اختياري
  }

  const row = (data ?? {}) as { deleted_orders?: number; course_title?: string };
  return {
    ok: true,
    deleted_orders: Number(row.deleted_orders ?? 0),
    course_title: String(row.course_title ?? ""),
  };
}
