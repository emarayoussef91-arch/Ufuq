/**
 * مفتاح تشغيل التسجيل بالموبايل وكود التفعيل على واتساب.
 *
 * مقفول مؤقتًا: كود التفعيل حاليًا بيتبعت على البريد الإلكتروني فقط
 * (Supabase Email OTP) لحد ما مزوّد الواتساب يتظبط ويتدفع اشتراكه.
 *
 * لما تحب ترجّعه:
 *   1) خلّي القيمة true
 *   2) ضيف مفاتيح المزوّد + SUPABASE_SERVICE_ROLE_KEY في Vercel (أو .env.local)
 *   3) اعمل نشر جديد (Redeploy / npm run dev)
 */
export const WHATSAPP_OTP_ENABLED = false;
