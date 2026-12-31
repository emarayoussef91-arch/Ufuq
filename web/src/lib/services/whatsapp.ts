/**
 * إرسال رسائل واتساب — بيدعم مزوّدين، بيتختار تلقائيًا أول واحد متظبط في .env.local:
 *
 * 1) UltraMsg (الأسهل — امسح QR من واتساب على موبايلك):
 *      ULTRAMSG_INSTANCE_ID = Instance ID من لوحة UltraMsg
 *      ULTRAMSG_TOKEN       = Token من لوحة UltraMsg
 *
 * 2) Meta WhatsApp Cloud API (رسمي):
 *      WHATSAPP_TOKEN           = توكن Meta access token
 *      WHATSAPP_PHONE_NUMBER_ID = معرّف رقم واتساب بيزنس
 *      WHATSAPP_TEMPLATE_NAME   = (اختياري) اسم قالب معتمد للكود
 *      WHATSAPP_TEMPLATE_LANG   = (اختياري) لغة القالب، الافتراضي ar
 */

import { WHATSAPP_OTP_ENABLED } from "../utils/whatsapp-config.ts";

export type WhatsAppProvider = "ultramsg" | "meta" | null;

export function getWhatsAppProvider(): WhatsAppProvider {
  if (process.env.ULTRAMSG_INSTANCE_ID && process.env.ULTRAMSG_TOKEN) return "ultramsg";
  if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) return "meta";
  return null;
}

export function isWhatsAppConfigured(): boolean {
  return WHATSAPP_OTP_ENABLED && getWhatsAppProvider() !== null;
}

function codeMessage(code: string): string {
  return `كود التفعيل بتاعك في منصة أُفُق: ${code}\nالكود صالح لمدة 15 دقيقة — متشاركوش مع حد.`;
}

export async function sendWhatsAppCode(toE164: string, code: string): Promise<boolean> {
  if (!WHATSAPP_OTP_ENABLED) return false;
  const provider = getWhatsAppProvider();
  if (!provider) return false;
  const to = toE164.replace(/[^\d]/g, "");
  if (!to) return false;
  if (provider === "ultramsg") return sendViaUltraMsg(to, code);
  return sendViaMeta(to, code);
}

// ------------------------------------------------------------
//  UltraMsg — https://ultramsg.com
// ------------------------------------------------------------
async function sendViaUltraMsg(toDigits: string, code: string): Promise<boolean> {
  const instanceId = String(process.env.ULTRAMSG_INSTANCE_ID ?? "").trim();
  const token = String(process.env.ULTRAMSG_TOKEN ?? "").trim();
  if (!instanceId || !token) return false;

  try {
    const payload = new URLSearchParams({
      token,
      to: `+${toDigits}`,
      body: codeMessage(code),
    });
    const res = await fetch(
      `https://api.ultramsg.com/${encodeURIComponent(instanceId)}/messages/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: payload.toString(),
      },
    );
    const text = await res.text();
    let json: { sent?: boolean | string; error?: unknown } | null = null;
    try {
      json = JSON.parse(text) as { sent?: boolean | string; error?: unknown };
    } catch {
      json = null;
    }
    const sentOk = res.ok && Boolean(json) && (json?.sent === true || json?.sent === "true");
    if (!sentOk) {
      console.error("sendViaUltraMsg failed:", res.status, text.slice(0, 300));
    }
    return sentOk;
  } catch (err) {
    console.error("sendViaUltraMsg error:", err);
    return false;
  }
}

// ------------------------------------------------------------
//  Meta WhatsApp Cloud API — https://developers.facebook.com/docs/whatsapp/cloud-api
// ------------------------------------------------------------
async function sendViaMeta(toDigits: string, code: string): Promise<boolean> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) return false;

  const templateName = process.env.WHATSAPP_TEMPLATE_NAME;
  const templateLang = process.env.WHATSAPP_TEMPLATE_LANG ?? "ar";

  const payload = templateName
    ? {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toDigits,
        type: "template",
        template: {
          name: templateName,
          language: { code: templateLang },
          components: [
            {
              type: "body",
              parameters: [{ type: "text", text: code }],
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toDigits,
        type: "text",
        text: {
          preview_url: false,
          body: codeMessage(code),
        },
      };

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.error("sendViaMeta failed:", res.status, (await res.text()).slice(0, 300));
    }
    return res.ok;
  } catch (err) {
    console.error("sendViaMeta error:", err);
    return false;
  }
}
