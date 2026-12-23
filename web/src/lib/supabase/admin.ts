import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * عميل بصلاحيات كاملة (service_role) — يُستخدم في السيرفر فقط (webhooks / تأكيد الدفع).
 * بيرجع null لو المتغيرات مش متظبطة.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createSupabaseClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
