import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createRawServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createSupabaseClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * عميل service_role مربوط بـ tenant_id مُستنتج من بيانات السيرفر الموثوقة فقط
 * (إعدادات السيرفر، جلسة المستخدم، أو سجل قاعدة بيانات اتقرأ على السيرفر).
 * ممنوع تمرير tenant_id من headers / query / form / cookies.
 *
 * ملاحظة: service_role بيتخطى RLS، فلازم كل استعلام على جدول فيه tenant_id
 * يفلتر بـ .eq("tenant_id", tenantId) والإدراج/التحديث يثبّت tenant_id.
 */
export function createAdminClient(tenantId: string) {
  const cleanTenant = typeof tenantId === "string" ? tenantId.trim().toLowerCase() : "";
  if (!cleanTenant || !UUID_RE.test(cleanTenant)) {
    throw new Error("TENANT_FORBIDDEN: admin client requires a trusted tenant id");
  }
  const client = createRawServiceRoleClient();
  if (!client) return null;
  return { client, tenantId: cleanTenant };
}

/**
 * عميل service_role خام — يُستخدم فقط لـ:
 * - Supabase Auth admin APIs (حسابات auth.users عالمية مش مربوطة بـ tenant)
 * - استدعاء RPCs محمية بـ service_role وبتستنتج tenant_id جوه SQL من السجل نفسه
 * - قراءة سجل واحد موثوق لاستنتاج tenant_id منه (bootstrap) قبل إنشاء عميل مربوط بالـ tenant
 * ممنوع استخدامه لعمل استعلامات جدول عادية بدون فلتر tenant.
 */
export function createServiceRoleClient() {
  return createRawServiceRoleClient();
}
