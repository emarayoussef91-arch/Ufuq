import type { Course, CourseDetail, LessonOutline } from "../types/index.ts";

const arNumberFormatter = new Intl.NumberFormat("ar-EG");
const arPluralRules = new Intl.PluralRules("ar-EG");

export function formatNumber(value: number): string {
  return arNumberFormatter.format(value);
}

/**
 * Egyptian Arabic plural helper using Intl.PluralRules.
 */
function arabicCount(
  count: number,
  forms: {
    zero: string;
    one: string;
    two: string;
    few: (n: string) => string;
    many: (n: string) => string;
  },
): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  if (safe === 0) return forms.zero;
  if (safe === 1) return forms.one;
  if (safe === 2) return forms.two;
  const formatted = formatNumber(safe);
  const cat = arPluralRules.select(safe);
  if (cat === "few") return forms.few(formatted);
  return forms.many(formatted);
}

export function formatLessonsCount(count: number, emptyLabel = "لا توجد دروس متاحة"): string {
  return arabicCount(count, {
    zero: emptyLabel,
    one: "درس واحد",
    two: "درسان",
    few: (n) => `${n} دروس`,
    many: (n) => `${n} درسًا`,
  });
}

export function formatSectionsCount(count: number, emptyLabel = "لا توجد أقسام"): string {
  return arabicCount(count, {
    zero: emptyLabel,
    one: "قسم واحد",
    two: "قسمان",
    few: (n) => `${n} أقسام`,
    many: (n) => `${n} قسمًا`,
  });
}

export function formatCoursesCount(count: number, emptyLabel = "لا توجد كورسات"): string {
  return arabicCount(count, {
    zero: emptyLabel,
    one: "كورس واحد",
    two: "كورسان",
    few: (n) => `${n} كورسات`,
    many: (n) => `${n} كورسًا`,
  });
}

export function formatSubjectsCount(count: number, emptyLabel = "لا توجد مواد"): string {
  return arabicCount(count, {
    zero: emptyLabel,
    one: "مادة واحدة",
    two: "مادتان",
    few: (n) => `${n} مواد`,
    many: (n) => `${n} مادة`,
  });
}

export function formatYearsCount(count: number): string {
  return arabicCount(count, {
    zero: "حديث الخبرة",
    one: "سنة خبرة واحدة",
    two: "سنتا خبرة",
    few: (n) => `${n} سنوات خبرة`,
    many: (n) => `${n} سنة خبرة`,
  });
}

export function formatStudentsCount(count: number): string {
  return arabicCount(count, {
    zero: "لا يوجد طلبة بعد",
    one: "طالب واحد",
    two: "طالبان",
    few: (n) => `${n} طلاب`,
    many: (n) => `${n} طالبًا`,
  });
}

export function formatQuizzesCount(count: number): string {
  return arabicCount(count, {
    zero: "لا توجد امتحانات",
    one: "امتحان واحد",
    two: "امتحانان",
    few: (n) => `${n} امتحانات`,
    many: (n) => `${n} امتحانًا`,
  });
}

export function formatQuestionsCount(count: number): string {
  return arabicCount(count, {
    zero: "لا توجد أسئلة",
    one: "سؤال واحد",
    two: "سؤالان",
    few: (n) => `${n} أسئلة`,
    many: (n) => `${n} سؤالًا`,
  });
}

export function formatPendingOrdersCount(count: number): string {
  return arabicCount(count, {
    zero: "لا توجد طلبات قيد المراجعة",
    one: "طلب واحد قيد المراجعة",
    two: "طلبان قيد المراجعة",
    few: (n) => `${n} طلبات قيد المراجعة`,
    many: (n) => `${n} طلبًا قيد المراجعة`,
  });
}

export function formatPrice(value: number): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return "مجاني";
  return `${formatNumber(numeric)} ج.م`;
}

function formatHoursUnit(h: number): string {
  return arabicCount(h, {
    zero: "",
    one: "ساعة واحدة",
    two: "ساعتان",
    few: (n) => `${n} ساعات`,
    many: (n) => `${n} ساعة`,
  });
}

function formatMinutesUnit(m: number): string {
  return arabicCount(m, {
    zero: "",
    one: "دقيقة واحدة",
    two: "دقيقتان",
    few: (n) => `${n} دقائق`,
    many: (n) => `${n} دقيقة`,
  });
}

export function formatMinutes(
  totalMinutes: number | null | undefined,
  emptyLabel = "غير محددة",
): string {
  const m = Math.round(totalMinutes ?? 0);
  if (m <= 0) return emptyLabel;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return formatMinutesUnit(rest);
  if (rest === 0) return formatHoursUnit(h);
  return `${formatHoursUnit(h)} و${formatMinutesUnit(rest)}`;
}

export function formatDuration(
  seconds: number | null | undefined,
  emptyLabel = "غير محددة",
): string {
  if (!seconds || seconds <= 0) return emptyLabel;
  const m = Math.max(1, Math.round(seconds / 60));
  return formatMinutes(m, emptyLabel);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "غير متاح";
  try {
    return new Date(value).toLocaleDateString("ar-EG", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return value;
  }
}

/** تنسيق تاريخ ووقت بتوقيت القاهرة — ثابت على السيرفر والمتصفح */
const CAIRO_TIME_ZONE = "Africa/Cairo";

export function formatCairoDateTime(value: string | null | undefined): string {
  if (!value) return "غير متاح";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  try {
    return d.toLocaleString("ar-EG", {
      timeZone: CAIRO_TIME_ZONE,
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
}

export function formatCairoTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleTimeString("ar-EG", {
      timeZone: CAIRO_TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function cairoWallParts(instantMs: number): Record<string, string> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CAIRO_TIME_ZONE,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instantMs));
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return map;
}

function cairoOffsetMs(instantMs: number): number {
  const p = cairoWallParts(instantMs);
  const hour = Number(p.hour) === 24 ? 0 : Number(p.hour);
  const asUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    hour,
    Number(p.minute),
    Number(p.second),
  );
  return asUtc - instantMs;
}

/** تحويل قيمة input datetime-local (بتوقيت القاهرة) إلى ISO UTC */
export function cairoLocalInputToIso(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  const wall = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi));
  if (!Number.isFinite(wall)) return null;
  let guess = wall - cairoOffsetMs(wall);
  guess = wall - cairoOffsetMs(guess);
  const date = new Date(guess);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** عرض وقت ISO كقيمة input datetime-local بتوقيت القاهرة */
export function toCairoLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const p = cairoWallParts(date.getTime());
  const hour = p.hour === "24" ? "00" : p.hour;
  return `${p.year}-${p.month}-${p.day}T${hour}:${p.minute}`;
}

/** عدّاد تنازلي: HH:MM:SS (أو أيام + ساعات:دقائق:ثواني) */
export function formatCountdown(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "00:00";
  const total = Math.floor(ms / 1000);
  const days = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  const clock = `${pad(h)}:${pad(m)}:${pad(s)}`;
  return days > 0 ? `${days} يوم ${clock}` : clock;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "غير متاح";
  try {
    return new Date(value).toLocaleString("ar-EG", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
}

/**
 * Checks whether an instructor display name looks like an email address or raw handle.
 */
export function looksLikeEmailHandle(name: string | null | undefined): boolean {
  const trimmed = name?.trim() ?? "";
  if (!trimmed) return true;
  if (trimmed.includes("@")) return true;
  // Latin-only single token containing digits, "+", or underscores (e.g., "yousef_1234", "emarayoussef91+teacher")
  if (!trimmed.includes(" ") && /^[a-z0-9._+-]+$/i.test(trimmed) && /[+\d_]/.test(trimmed))
    return true;
  return false;
}

/**
 * Safe public display name for an instructor without fabricating fake identities.
 */
export function formatInstructorName(name: string | null | undefined): string {
  const trimmed = name?.trim() ?? "";
  if (!trimmed) return "مدرس معتمد في أُفُق";
  if (looksLikeEmailHandle(trimmed)) return "مدرس معتمد في أُفُق";
  return trimmed;
}

export type CoursePurchaseEligibility = {
  eligible: boolean;
  reason: "available" | "empty_course" | "unpublished";
  shortLabel: string;
  message: string;
  lessonsCount: number;
  nonEmptySectionsCount: number;
  videoCount: number;
  pdfCount: number;
  textCount: number;
  previewCount: number;
  hasKnownDuration: boolean;
};

export function getCoursePurchaseEligibility(
  course: Pick<Course, "status" | "price"> & {
    lessons_count: number;
    total_minutes?: number;
    sections?: Array<{ lessons: LessonOutline[] }>;
  },
): CoursePurchaseEligibility {
  const lessons = course.sections ? course.sections.flatMap((s) => s.lessons) : [];
  const lessonsCount = course.sections ? lessons.length : course.lessons_count;
  const nonEmptySectionsCount = course.sections
    ? course.sections.filter((s) => s.lessons.length > 0).length
    : lessonsCount > 0
      ? 1
      : 0;
  const videoCount = lessons.filter((l) => l.type === "video").length;
  const pdfCount = lessons.filter((l) => l.type === "pdf").length;
  const textCount = lessons.filter((l) => l.type === "text").length;
  const previewCount = lessons.filter((l) => l.is_free_preview).length;
  const hasKnownDuration =
    (course.total_minutes ?? 0) > 0 || lessons.some((l) => (l.duration_seconds ?? 0) > 0);

  if (course.status !== "published") {
    return {
      eligible: false,
      reason: "unpublished",
      shortLabel: "غير متاح حاليًا",
      message: "هذا الكورس غير متاح للشراء حاليًا.",
      lessonsCount,
      nonEmptySectionsCount,
      videoCount,
      pdfCount,
      textCount,
      previewCount,
      hasKnownDuration,
    };
  }

  if (lessonsCount <= 0) {
    return {
      eligible: false,
      reason: "empty_course",
      shortLabel: "قريبًا",
      message:
        Number(course.price) > 0
          ? "هذا الكورس قيد التجهيز حاليًا ولا توجد به دروس منشورة بعد، لذلك لا يمكن شراؤه الآن."
          : "هذا الكورس قيد التجهيز حاليًا ولا توجد به دروس منشورة بعد.",
      lessonsCount: 0,
      nonEmptySectionsCount: 0,
      videoCount: 0,
      pdfCount: 0,
      textCount: 0,
      previewCount: 0,
      hasKnownDuration: false,
    };
  }

  return {
    eligible: true,
    reason: "available",
    shortLabel: "متاح الآن",
    message: "",
    lessonsCount,
    nonEmptySectionsCount,
    videoCount,
    pdfCount,
    textCount,
    previewCount,
    hasKnownDuration,
  };
}

export type CourseQualityIssue = {
  code:
    | "no_lessons"
    | "empty_sections"
    | "short_description"
    | "missing_thumbnail"
    | "missing_duration"
    | "suspicious_instructor_name";
  severity: "blocker" | "warning";
  message: string;
};

/**
 * Flags quality & completeness issues before publishing or during admin review.
 * Never mutates course data automatically.
 */
export function getCourseQualityIssues(params: {
  description?: string | null;
  thumbnail_url?: string | null;
  price?: number;
  sections: Array<{
    title: string;
    lessons: Array<{ duration_seconds?: number | null; type?: string }>;
  }>;
  teacherName?: string | null;
}): CourseQualityIssue[] {
  const issues: CourseQualityIssue[] = [];
  const allLessons = params.sections.flatMap((s) => s.lessons);
  const emptySections = params.sections.filter((s) => s.lessons.length === 0);

  if (allLessons.length === 0) {
    issues.push({
      code: "no_lessons",
      severity: "blocker",
      message: "لا يمكن نشر أو إرسال كورس بدون أي دروس مضافة.",
    });
  }

  if (emptySections.length > 0) {
    issues.push({
      code: "empty_sections",
      severity: "warning",
      message: `يوجد ${formatSectionsCount(emptySections.length)} بدون دروس — لن تظهر للزوار في صفحة الكورس.`,
    });
  }

  if ((params.description ?? "").trim().length < 30) {
    issues.push({
      code: "short_description",
      severity: "warning",
      message: "وصف الكورس قصير جدًا (أقل من 30 حرفًا). يُفضّل إضافة تفاصيل أوضح لمحتوى الكورس.",
    });
  }

  if (!params.thumbnail_url?.trim()) {
    issues.push({
      code: "missing_thumbnail",
      severity: "warning",
      message: "الكورس بدون صورة غلاف مخصصة — سيظهر بغلاف أُفُق الافتراضي.",
    });
  }

  const videosWithoutDuration = allLessons.filter(
    (l) => l.type === "video" && !(l.duration_seconds && l.duration_seconds > 0),
  );
  if (videosWithoutDuration.length > 0) {
    issues.push({
      code: "missing_duration",
      severity: "warning",
      message: `يوجد ${formatLessonsCount(videosWithoutDuration.length)} فيديو بدون مدة زمنية مسجّلة.`,
    });
  }

  if (params.teacherName !== undefined && looksLikeEmailHandle(params.teacherName)) {
    issues.push({
      code: "suspicious_instructor_name",
      severity: "warning",
      message:
        "اسم المدرس يبدو كعنوان بريد إلكتروني أو اسم مستخدم — يُفضّل تحديث الاسم الظاهر في ملف المدرس.",
    });
  }

  return issues;
}

export function getCourseBenefitItems(
  course: Pick<CourseDetail, "sections" | "total_minutes">,
): string[] {
  const lessons = course.sections.flatMap((s) => s.lessons);
  const videoCount = lessons.filter((l) => l.type === "video").length;
  const pdfCount = lessons.filter((l) => l.type === "pdf").length;
  const textCount = lessons.filter((l) => l.type === "text").length;
  const previewCount = lessons.filter((l) => l.is_free_preview).length;
  const items: string[] = [];

  if (videoCount > 0) items.push(`${formatLessonsCount(videoCount)} فيديو مسجّلة`);
  if (pdfCount > 0)
    items.push(
      `${formatNumber(pdfCount)} ${pdfCount === 1 ? "ملف PDF" : pdfCount === 2 ? "ملفا PDF" : pdfCount <= 10 ? "ملفات PDF" : "ملف PDF"}`,
    );
  if (textCount > 0)
    items.push(
      `${formatNumber(textCount)} ${textCount === 1 ? "درس نصي" : textCount === 2 ? "درسان نصيان" : textCount <= 10 ? "دروس نصية" : "درسًا نصيًا"}`,
    );
  if (previewCount > 0)
    items.push(
      `${formatNumber(previewCount)} ${previewCount === 1 ? "درس معاينة مجانية" : "دروس معاينة مجانية"}`,
    );
  if (course.total_minutes > 0)
    items.push(`إجمالي مدة المحتوى: ${formatMinutes(course.total_minutes)}`);

  if (lessons.length > 0) {
    items.push("وصول دائم بعد تفعيل الاشتراك");
    items.push("مشاهدة من الموبايل والكمبيوتر");
  }

  return items;
}

const gradients = [
  "from-indigo-600 to-violet-700",
  "from-sky-600 to-cyan-700",
  "from-emerald-600 to-teal-700",
  "from-rose-600 to-pink-700",
  "from-amber-600 to-orange-700",
  "from-fuchsia-600 to-purple-700",
];

export function gradientFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return gradients[hash % gradients.length];
}

export const courseStatusLabels: Record<string, { label: string; cls: string }> = {
  draft: { label: "مسودة", cls: "bg-slate-100 text-slate-700" },
  pending_review: { label: "قيد المراجعة", cls: "bg-amber-100 text-amber-800" },
  published: { label: "منشور", cls: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "مرفوض", cls: "bg-rose-100 text-rose-800" },
  archived: { label: "مؤرشف", cls: "bg-slate-200 text-slate-700" },
};

export const orderStatusLabels: Record<string, { label: string; cls: string }> = {
  pending: { label: "قيد المراجعة", cls: "bg-amber-100 text-amber-800" },
  paid: { label: "مدفوع ومؤكد", cls: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "مرفوض", cls: "bg-rose-100 text-rose-800" },
  refunded: { label: "مسترد", cls: "bg-slate-100 text-slate-700" },
};

export const paymentMethodLabels: Record<string, string> = {
  vodafone_cash: "فودافون كاش",
  instapay: "إنستاباي",
  bank_transfer: "تحويل بنكي",
  paymob: "بطاقة (Paymob)",
  manual: "يدوي",
};

export const lessonTypeLabels: Record<string, string> = {
  video: "فيديو",
  pdf: "ملف PDF",
  text: "نص",
};

export function slugify(input: string): string {
  const base = input
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return base || "course";
}

export function toEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return `https://www.youtube.com/embed/${v}`;
      if (u.pathname.startsWith("/embed/")) return url;
    }
    if (u.hostname === "youtu.be") return `https://www.youtube.com/embed${u.pathname}`;
    if (u.hostname.includes("vimeo.com")) {
      const id = u.pathname.split("/").filter(Boolean)[0];
      if (id) return `https://player.vimeo.com/video/${id}`;
    }
  } catch {
    // مش رابط صالح
  }
  return null;
}
