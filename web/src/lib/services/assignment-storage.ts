import type { createClient } from "../supabase/server.ts";
import { assignmentContentType, assignmentFileExt } from "../utils/assignment-rules.ts";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** رفع مرفق واجب (PDF / صورة) على bucket الكورسات تحت مسار الكورس */
export async function uploadAssignmentAttachment(
  supabase: Supabase,
  courseId: string,
  file: File,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  if (file.size > 10 * 1024 * 1024) return { ok: false, error: "حجم الملف المرفق أكبر من 10 ميجا" };
  const ext = assignmentFileExt(file);
  if (!ext) return { ok: false, error: "الملف المرفق لازم يكون PDF أو صورة (JPG / PNG / WEBP)" };
  const safeName = (file.name || `file.${ext}`).replace(/[^\w.\-]+/g, "_");
  const path = `${courseId}/assignments/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from("course-files").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type || assignmentContentType(ext),
  });
  if (error) return { ok: false, error: "تعذر رفع الملف المرفق — جرّب تاني أو ارفع ملف أصغر" };
  return { ok: true, path };
}

/** حذف مجموعة ملفات من bucket (best effort — الأخطاء مش بتوقف العملية) */
export async function removeStorageObjects(
  supabase: Supabase,
  bucket: string,
  paths: string[],
): Promise<void> {
  const clean = Array.from(
    new Set(
      paths.filter(
        (p): p is string =>
          typeof p === "string" && p.length > 0 && !/^https?:\/\//i.test(p) && !p.includes(".."),
      ),
    ),
  );
  if (clean.length === 0) return;
  try {
    await supabase.storage.from(bucket).remove(clean);
  } catch {
    // تنظيف اختياري
  }
}

/** حذف كل الملفات تحت مسار معيّن (بيمشي على المجلدات المتداخلة) */
export async function removeStoragePrefix(
  supabase: Supabase,
  bucket: string,
  prefix: string,
  depth = 0,
): Promise<void> {
  if (depth > 5 || !prefix) return;
  try {
    const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 1000 });
    if (error || !data || data.length === 0) return;
    const files: string[] = [];
    const folders: string[] = [];
    for (const entry of data as Array<{ name?: string | null; id?: string | null }>) {
      if (!entry.name || entry.name === ".emptyFolderPlaceholder") continue;
      const full = `${prefix}/${entry.name}`;
      if (entry.id) files.push(full);
      else folders.push(full);
    }
    if (files.length > 0) await supabase.storage.from(bucket).remove(files);
    for (const folder of folders) await removeStoragePrefix(supabase, bucket, folder, depth + 1);
  } catch {
    // تنظيف اختياري
  }
}

/** تنظيف ملفات واجب بعد الحذف: مرفق المدرس + ملفات تسليمات الطلبة */
export async function cleanupAssignmentStorage(
  supabase: Supabase,
  input: { assignmentId: string; attachmentUrl: string | null; submissionPaths: string[] },
): Promise<void> {
  try {
    if (input.attachmentUrl) {
      await removeStorageObjects(supabase, "course-files", [input.attachmentUrl]);
    }
    await removeStorageObjects(supabase, "assignment-files", input.submissionPaths);
    await removeStoragePrefix(supabase, "assignment-files", input.assignmentId);
  } catch {
    // تنظيف اختياري
  }
}
