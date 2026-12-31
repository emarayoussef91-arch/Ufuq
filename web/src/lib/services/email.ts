import { OWNER_EMAIL, getSiteUrl } from "../utils/site-url.ts";

type SendEmailInput = {
  to: string | string[] | null | undefined;
  subject: string;
  html: string;
};

/**
 * Canonical public origin used in emails and payment redirect URLs.
 * Comes ONLY from trusted server configuration (NEXT_PUBLIC_SITE_URL / platform env),
 * never from request headers (origin / forwarded host) which a client can spoof
 * to poison password-reset links or redirect payment callbacks to an attacker domain.
 */
export async function getSiteOrigin(): Promise<string> {
  return getSiteUrl();
}

export { escapeHtml } from "../utils/html-escape.ts";

export function adminEmails(): string[] {
  const configured = (process.env.ADMIN_EMAIL ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.includes("@"));
  return configured.length > 0 ? configured : [OWNER_EMAIL];
}

/** يبعت إيميل عبر Resend لو RESEND_API_KEY متظبط — غير كده بيتجاهل بهدوء */
export async function sendEmail({ to, subject, html }: SendEmailInput): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  const from = process.env.EMAIL_FROM ?? "Ufuq <onboarding@resend.dev>";
  const list = (Array.isArray(to) ? to : [to]).filter(
    (x): x is string => typeof x === "string" && x.includes("@"),
  );
  if (list.length === 0) return false;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: list, subject, html }),
    });
    if (!res.ok) {
      console.error("sendEmail failed:", res.status, (await res.text()).slice(0, 300));
    }
    return res.ok;
  } catch (err) {
    console.error("sendEmail error:", err);
    return false;
  }
}

export function emailHtml(opts: {
  title: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footer?: string;
}): string {
  const cta =
    opts.ctaLabel && opts.ctaUrl
      ? `<div style="margin:24px 0 8px"><a href="${opts.ctaUrl}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:800;padding:12px 26px;border-radius:12px">${opts.ctaLabel}</a></div>`
      : "";
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:Tahoma,Arial,sans-serif;color:#0f172a">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden">
    <div style="background:linear-gradient(135deg,#4f46e5,#7c3aed);padding:22px 26px;color:#ffffff">
      <div style="font-size:22px;font-weight:900">أُفُق</div>
      <div style="font-size:12px;opacity:.85;margin-top:2px">منصة تعليمية</div>
    </div>
    <div style="padding:26px">
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:900;color:#0f172a">${opts.title}</h1>
      <div style="font-size:14px;line-height:1.9;color:#334155">${opts.body}</div>
      ${cta}
    </div>
    <div style="padding:16px 26px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8;line-height:1.8">
      ${opts.footer ?? "وصلتك الرسالة دي لأنك مستخدم في منصة أُفُق."}
    </div>
  </div>
</body>
</html>`;
}
