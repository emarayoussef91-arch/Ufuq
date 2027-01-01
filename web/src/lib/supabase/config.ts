/**
 * وضع تجريبي صريح (للاختبارات المحلية وE2E): NEXT_PUBLIC_UFUQ_DEMO_MODE=1
 * يجبر التطبيق على العمل في Demo Mode حتى لو كان web/.env.local يحتوي متغيرات Supabase.
 * لا تستخدمه في الإنتاج.
 */
export function isDemoModeForced(): boolean {
  return process.env.NEXT_PUBLIC_UFUQ_DEMO_MODE === "1";
}

export function isSupabaseConfigured(): boolean {
  if (isDemoModeForced()) return false;
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
