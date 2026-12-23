/**
 * تطبيع أرقام الموبايل المصرية.
 * بيقبل: 01012345678 / +201012345678 / 201012345678 / 1012345678
 * وبيرجّع الصيغة المحلية (01xxxxxxxxx) أو null لو الرقم مش صحيح.
 */
export function normalizeEgyptPhone(raw: string | null | undefined): string | null {
  const digits = String(raw ?? "").replace(/[^\d]/g, "");
  if (/^01[0125]\d{8}$/.test(digits)) return digits;
  if (/^201[0125]\d{8}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^1[0125]\d{8}$/.test(digits)) return `0${digits}`;
  return null;
}

/** من الصيغة المحلية 01xxxxxxxxx للصيغة الدولية +201xxxxxxxxx */
export function toE164(local: string): string {
  const digits = local.replace(/[^\d]/g, "");
  if (digits.startsWith("20")) return `+${digits}`;
  if (digits.startsWith("0")) return `+20${digits.slice(1)}`;
  return `+20${digits}`;
}

/** للعرض: 01012345678 → 0101 234 5678 (اختياري) */
export function prettyPhone(raw: string | null | undefined): string {
  const local = normalizeEgyptPhone(raw);
  if (!local) return String(raw ?? "—");
  return local;
}
