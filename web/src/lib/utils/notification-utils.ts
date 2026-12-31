import { formatCairoDateTime } from "./format.ts";

export function notificationIcon(type: string | null | undefined): string {
  switch (type) {
    case "new_lesson":
      return "🎬";
    case "new_quiz":
      return "📝";
    case "exam_result":
      return "📊";
    case "certificate":
      return "🎓";
    case "order_paid":
      return "🧾";
    case "new_enrollment":
      return "👨‍🎓";
    case "payout_paid":
      return "💸";
    case "admin_announcement":
      return "📢";
    case "new_assignment":
      return "📋";
    case "assignment_submission":
      return "📥";
    case "assignment_grade":
      return "✅";
    default:
      return "🔔";
  }
}

/** يسمح فقط بالمسارات الداخلية الآمنة (تبدأ بـ / ومش //) */
export function isSafeInternalLink(link: string | null | undefined): link is string {
  if (!link) return false;
  const trimmed = link.trim();
  if (!trimmed.startsWith("/")) return false;
  if (trimmed.startsWith("//")) return false;
  if (trimmed.includes("\\")) return false;
  return true;
}

/** وقت نسبي مختصر بالعربي للإشعارات */
export function formatNotificationTime(
  iso: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (diffSec < 60) return "الآن";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `منذ ${mins} دقيقة`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `منذ ${days} يوم`;
  return formatCairoDateTime(iso);
}

export function notificationAudienceLabel(audience: string): string {
  if (audience === "students") return "الطلبة";
  if (audience === "teachers") return "المدرسون";
  return "الجميع";
}
