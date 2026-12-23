export function formatPrice(value: number): string {
  if (value === 0) return "مجاني";
  return `${Number(value).toLocaleString("ar-EG")} ج.م`;
}

export function formatMinutes(totalMinutes: number | null | undefined): string {
  const m = totalMinutes ?? 0;
  if (m <= 0) return "—";
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${rest} دقيقة`;
  if (rest === 0) return `${h} ساعة`;
  return `${h} ساعة و${rest} دقيقة`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return "—";
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} دقيقة`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} س ${rest} د` : `${h} ساعة`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });
  } catch {
    return value;
  }
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("ar-EG", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return value;
  }
}

const gradients = [
  "from-indigo-500 to-violet-600",
  "from-sky-500 to-cyan-600",
  "from-emerald-500 to-teal-600",
  "from-rose-500 to-pink-600",
  "from-amber-500 to-orange-600",
  "from-fuchsia-500 to-purple-600",
];

export function gradientFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return gradients[hash % gradients.length];
}

export const courseStatusLabels: Record<string, { label: string; cls: string }> = {
  draft: { label: "مسودة", cls: "bg-slate-100 text-slate-600" },
  pending_review: { label: "قيد المراجعة", cls: "bg-amber-100 text-amber-700" },
  published: { label: "منشور", cls: "bg-emerald-100 text-emerald-700" },
  rejected: { label: "مرفوض", cls: "bg-rose-100 text-rose-700" },
  archived: { label: "مؤرشف", cls: "bg-slate-200 text-slate-600" },
};

export const orderStatusLabels: Record<string, { label: string; cls: string }> = {
  pending: { label: "قيد المراجعة", cls: "bg-amber-100 text-amber-700" },
  paid: { label: "مدفوع ومؤكد", cls: "bg-emerald-100 text-emerald-700" },
  rejected: { label: "مرفوض", cls: "bg-rose-100 text-rose-700" },
  refunded: { label: "مسترد", cls: "bg-slate-100 text-slate-600" },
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
