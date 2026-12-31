import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "../supabase/server.ts";
import { isSupabaseConfigured } from "../supabase/config.ts";
import { DEMO_COOKIE, DEMO_USERS, isDemoRole } from "../demo/demo-auth.ts";
import { DEFAULT_TENANT_ID, resolveSessionTenantId } from "../utils/tenant.ts";
import type { Profile } from "../types/index.ts";

export type SessionInfo = {
  userId: string;
  tenantId: string;
  email: string | null;
  profile: Profile;
  isDemo: boolean;
};

async function loadSession(): Promise<SessionInfo | null> {
  // وضع تجريبي بدون Supabase: الجلسة بتتقرأ من كوكي الدور
  if (!isSupabaseConfigured()) {
    const store = await cookies();
    const role = store.get(DEMO_COOKIE)?.value;
    if (!isDemoRole(role)) return null;
    const u = DEMO_USERS[role];
    return {
      userId: u.userId,
      tenantId: DEFAULT_TENANT_ID,
      email: u.email,
      profile: u.profile,
      isDemo: true,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  const typedProfile = (profile as Profile | null) ?? {
    id: user.id,
    tenant_id: DEFAULT_TENANT_ID,
    full_name: (user.user_metadata?.full_name as string | undefined) ?? user.email ?? "مستخدم",
    email: user.email ?? null,
    phone: null,
    role: "student",
    avatar_url: null,
  };
  return {
    userId: user.id,
    tenantId: resolveSessionTenantId(typedProfile.tenant_id),
    email: user.email ?? null,
    isDemo: false,
    profile: typedProfile,
  };
}

/**
 * الجلسة مقروءة في الهيدر + اللوكال ليّاوت + الصفحة في نفس الريندر،
 * فبنلفّها بـ cache() عشان استعلام Supabase والكوكيز يتنفذوا مرة واحدة بس لكل طلب.
 */
export const getSession = cache(loadSession);

export async function requireSession(): Promise<SessionInfo> {
  const session = await getSession();
  if (!session) throw new Error("UNAUTHENTICATED");
  return session;
}

export async function requireRole(roles: string[]): Promise<SessionInfo> {
  const session = await requireSession();
  if (!roles.includes(session.profile.role)) throw new Error("FORBIDDEN");
  return session;
}

/** يستخدم في Server Actions: يرجّع رسالة خطأ عربية واضحة */
export function actionError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg === "UNAUTHENTICATED") return "لازم تسجّل الدخول الأول";
  if (msg === "FORBIDDEN") return "مش مسموح لك بالإجراء ده";
  return msg;
}
