import { NextResponse } from "next/server";
import { getSession } from "@/lib/services/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { exchangeZoomCode, getZoomConfig, isZoomConfigured } from "@/lib/services/zoom";
import { getSiteUrl } from "@/lib/utils/site-url";
import { verifyZoomOAuthState } from "@/lib/utils/zoom";

export async function GET(request: Request) {
  const origin = getSiteUrl();
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const fail = (reason: string) =>
    NextResponse.redirect(new URL(`/teacher?err=${encodeURIComponent(reason)}`, origin));

  if (!isZoomConfigured()) return fail("تكامل Zoom غير مفعّل حاليًا.");
  const session = await getSession();
  if (!session || (session.profile.role !== "teacher" && session.profile.role !== "admin")) {
    return fail("يجب تسجيل الدخول كمدرس لربط حساب Zoom.");
  }

  const verified = verifyZoomOAuthState(state, getZoomConfig().stateSecret);
  if (
    !verified ||
    verified.teacherId !== session.userId ||
    verified.tenantId !== session.tenantId
  ) {
    return fail("انتهت صلاحية رابط الربط أو أنه غير صالح.");
  }

  if (!code) return fail("لم يتم استلام رمز التحقق من Zoom.");
  const tokens = await exchangeZoomCode(code);
  if (!tokens) return fail("تعذر إتمام الربط مع Zoom، حاول مرة أخرى.");

  const adminCtx = createAdminClient(session.tenantId);
  if (!adminCtx) return fail("إعدادات السيرفر غير مكتملة.");

  const { error } = await adminCtx.client.from("zoom_connections").upsert(
    {
      tenant_id: adminCtx.tenantId,
      teacher_id: session.userId,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: tokens.expires_at,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "tenant_id,teacher_id" },
  );
  if (error) return fail("تعذر حفظ ربط Zoom.");

  return NextResponse.redirect(
    new URL(`/teacher?msg=${encodeURIComponent("تم ربط حساب Zoom بنجاح ✅")}`, origin),
  );
}
