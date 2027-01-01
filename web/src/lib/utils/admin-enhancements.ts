// Pure, zero-I/O Admin, Support Ticket, Audit Log & Tenant Branding validators.

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function validateTenantBrandingInput(input: {
  platformName: string;
  logoUrl?: string | null;
  primaryColor: string;
  accentColor: string;
}):
  | {
      ok: true;
      platformName: string;
      logoUrl: string | null;
      primaryColor: string;
      accentColor: string;
    }
  | { ok: false; error: string } {
  const platformName = (input.platformName ?? "").trim();
  if (platformName.length < 2 || platformName.length > 80) {
    return { ok: false, error: "اسم المنصة يجب أن يكون بين حرفين و80 حرفًا" };
  }

  const rawLogo = (input.logoUrl ?? "").trim();
  let logoUrl: string | null = null;
  if (rawLogo) {
    const isSafeRelative = rawLogo.startsWith("/") && !rawLogo.startsWith("//");
    const isSafeHttps = /^https:\/\//i.test(rawLogo);
    if (!isSafeRelative && !isSafeHttps) {
      return { ok: false, error: "رابط الشعار يجب أن يبدأ بـ https:// أو مسار محلي يبدأ بـ /" };
    }
    logoUrl = rawLogo.slice(0, 500);
  }

  const primaryColor = (input.primaryColor ?? "").trim();
  const accentColor = (input.accentColor ?? "").trim();
  if (!HEX_COLOR_RE.test(primaryColor) || !HEX_COLOR_RE.test(accentColor)) {
    return { ok: false, error: "صيغة اللون غير صحيحة — استخدم Hex مثل #246afd" };
  }

  return { ok: true, platformName, logoUrl, primaryColor, accentColor };
}

export function validateSupportTicketInput(input: {
  subject: string;
  body: string;
  category?: string;
  priority?: string;
}):
  | {
      ok: true;
      subject: string;
      body: string;
      category: "general" | "billing" | "technical" | "course";
      priority: "low" | "normal" | "high";
    }
  | { ok: false; error: string } {
  const subject = (input.subject ?? "").trim();
  const body = (input.body ?? "").trim();
  if (subject.length < 3 || subject.length > 160) {
    return { ok: false, error: "عنوان التذكرة يجب أن يكون بين 3 و160 حرفًا" };
  }
  if (body.length < 5 || body.length > 3000) {
    return { ok: false, error: "تفاصيل المشكلة يجب أن تكون بين 5 و3000 حرف" };
  }
  const category = ["general", "billing", "technical", "course"].includes(input.category ?? "")
    ? (input.category as "general" | "billing" | "technical" | "course")
    : "general";
  const priority = ["low", "normal", "high"].includes(input.priority ?? "")
    ? (input.priority as "low" | "normal" | "high")
    : "normal";
  return { ok: true, subject, body, category, priority };
}

export const TICKET_STATUS_LABELS: Record<string, string> = {
  open: "مفتوحة",
  in_progress: "قيد المعالجة",
  resolved: "تم الحل",
  closed: "مغلقة",
};
