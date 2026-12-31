import type { CertificateEligibility, CertificateRecord } from "../types/index.ts";

export function eligibilityReasonLabel(reason: string | null | undefined): string {
  switch (reason) {
    case "disabled":
      return "الشهادة غير مفعّلة للكورس ده";
    case "not_enrolled":
      return "لازم تكون مشترك في الكورس";
    case "no_lessons":
      return "الكورس لسه مفيهوش دروس";
    case "progress_incomplete":
      return "لسه مكمّلتش نسبة الدروس المطلوبة";
    case "exams_incomplete":
      return "لسه محتاج تنجح في كل الامتحانات المطلوبة";
    case "course_not_found":
      return "الكورس غير موجود";
    default:
      return "لسه مش مستوفي شروط الشهادة";
  }
}

export function eligibilityProgressText(elig: CertificateEligibility | null | undefined): string {
  if (!elig) return "";
  const parts: string[] = [];
  if (typeof elig.completed_lessons === "number" && typeof elig.total_lessons === "number") {
    parts.push(`الدروس: ${elig.completed_lessons} من ${elig.total_lessons}`);
  }
  if (elig.exams_required) {
    parts.push(`الامتحانات: ${elig.passed_exams ?? 0} من ${elig.published_exams ?? 0}`);
  }
  return parts.join(" • ");
}

export function buildVerifyPath(code: string): string {
  return `/verify/${encodeURIComponent(code)}`;
}

export function certificateStatus(
  cert: Pick<CertificateRecord, "revoked_at"> | null | undefined,
): "none" | "valid" | "revoked" {
  if (!cert) return "none";
  return cert.revoked_at ? "revoked" : "valid";
}

export function certificateStatusLabel(
  cert: Pick<CertificateRecord, "revoked_at"> | null | undefined,
): string {
  const st = certificateStatus(cert);
  if (st === "valid") return "شهادة سارية ✅";
  if (st === "revoked") return "شهادة ملغاة";
  return "لم تصدر بعد";
}

export function formatCertificateDate(
  iso: string | null | undefined,
  lang: "ar" | "en" = "ar",
): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleDateString(lang === "en" ? "en-GB" : "ar-EG", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function certificateNumberIsValid(num: string | null | undefined): boolean {
  return typeof num === "string" && /^UFQ-\d{4}-[A-Z0-9]{6,}$/.test(num.trim());
}
