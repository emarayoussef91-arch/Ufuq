import { cairoLocalInputToIso } from "./format.ts";

export const ASSIGN_PATCH_MSG =
  "جداول الواجبات لسه مش متفعّلة — شغّل ملف patch_assignments.sql في Supabase الأول";

export const BOTH_ATTACH_MSG = "اختار ترفع ملف مرفق أو تحط رابط — مش الاتنين مع بعض";

export const ASSIGNMENT_FILE_TYPES = ["pdf", "jpg", "png", "webp"] as const;

export function assignmentSchemaMissing(error: { message?: string } | null | undefined): boolean {
  const msg = (error?.message ?? "").toLowerCase();
  return (
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("could not find the table")
  );
}

export function assignmentFileExt(file: Pick<File, "name" | "type">): string {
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

export function assignmentContentType(ext: string): string {
  if (ext === "pdf") return "application/pdf";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
}

export type ParsedAssignment = {
  title: string;
  description: string | null;
  dueAt: string | null;
  maxGrade: number;
  isPublished: boolean;
};

export function parseAssignmentFields(
  formData: FormData,
): { ok: true; value: ParsedAssignment } | { ok: false; error: string } {
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const dueRaw = String(formData.get("dueAt") ?? "").trim();
  const maxGradeRaw = Number(formData.get("maxGrade") ?? 100);
  const isPublished = formData.get("isPublished") === "on" || formData.get("isPublished") === "1";

  if (!title) return { ok: false, error: "اكتب عنوان الواجب" };
  if (title.length > 200) return { ok: false, error: "عنوان الواجب طويل جدًا (200 حرف كحد أقصى)" };
  if (description.length > 5000)
    return { ok: false, error: "تعليمات الواجب طويلة جدًا (5000 حرف كحد أقصى)" };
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

export function parseAttachmentLink(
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

export function validateAssignmentGrade(
  gradeRaw: string,
  maxGrade: number,
): { ok: true; grade: number } | { ok: false; error: string } {
  const trimmed = String(gradeRaw ?? "").trim();
  const grade = Number(trimmed);
  if (trimmed === "" || !Number.isFinite(grade))
    return { ok: false, error: "اكتب درجة الطالب (رقم)" };
  if (grade < 0) return { ok: false, error: "الدرجة لازم تكون صفر أو أكبر" };
  if (grade > maxGrade) return { ok: false, error: `الدرجة أكبر من الدرجة العظمى (${maxGrade})` };
  return { ok: true, grade: Math.round(grade * 100) / 100 };
}

/** هل فيه تسليم متصحح بدرجة أكبر من الدرجة العظمى الجديدة؟ */
export function hasGradeAboveMax(
  grades: Array<number | string | null | undefined>,
  newMaxGrade: number,
): boolean {
  for (const g of grades) {
    if (g === null || g === undefined || g === "") continue;
    const n = Number(g);
    if (Number.isFinite(n) && n > newMaxGrade) return true;
  }
  return false;
}

export const MAX_GRADE_BELOW_GRADES_MSG =
  "مش مسموح تقلّل الدرجة العظمى عن درجة تسليم متصحح بالفعل — عدّل الدرجة أو كبّر الدرجة العظمى";
