"use server";

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSession } from "@/lib/services/auth";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type JoinFailReason =
  | "auth"
  | "not_found"
  | "forbidden"
  | "not_started"
  | "ended"
  | "no_link"
  | "not_configured"
  | "error";

export type LiveJoinResult =
  | { ok: true; zoomLink: string; passcode: string | null }
  | { ok: false; reason: JoinFailReason; error: string };

const JOIN_ERRORS: Record<JoinFailReason, string> = {
  auth: "لازم تسجّل الدخول الأول",
  not_found: "الجلسة غير موجودة",
  forbidden: "البث ده متاح للطلبة المشتركين في الكورس بس",
  not_started: "البث لسه ما بدأش — انتظر الميعاد",
  ended: "البث خلص",
  no_link: "المدرس لسه مضافش رابط الزوم",
  not_configured:
    "ميزة البث المباشر لسه مش متفعّلة — شغّل ملف patch_live_sessions.sql في Supabase الأول",
  error: "تعذر جلب رابط البث، حاول تاني",
};

/**
 * جلب رابط الزوم لجلسة بث — السيرفر (دالة get_live_join_link) هو اللي بيتأكد إن:
 *  - المستخدم طالب مشترك في الكورس (أو صاحب الكورس / الإدارة)
 *  - الوقت الحالي بين بداية الجلسة ونهايتها (للطلبة)
 * قبل الميعاد أو بعد النهاية مفيش أي رابط بيرجع للمتصفح.
 */
export async function getLiveJoinLinkAction(sessionId: string): Promise<LiveJoinResult> {
  const session = await getSession();
  if (!session) return { ok: false, reason: "auth", error: JOIN_ERRORS.auth };

  if (!isSupabaseConfigured() || session.isDemo) {
    return {
      ok: false,
      reason: "not_configured",
      error: "البث المباشر متاح بعد ربط المنصة بـ Supabase",
    };
  }

  if (typeof sessionId !== "string" || !UUID_RE.test(sessionId)) {
    return { ok: false, reason: "not_found", error: JOIN_ERRORS.not_found };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_live_join_link", { p_session_id: sessionId });

  if (error || !data || typeof data !== "object") {
    const msg = (error?.message ?? "").toLowerCase();
    if (
      msg.includes("does not exist") ||
      msg.includes("schema cache") ||
      msg.includes("could not find the function")
    ) {
      return { ok: false, reason: "not_configured", error: JOIN_ERRORS.not_configured };
    }
    return { ok: false, reason: "error", error: JOIN_ERRORS.error };
  }

  const res = data as {
    ok?: boolean;
    reason?: string;
    zoom_link?: string;
    passcode?: string | null;
  };
  if (!res.ok || typeof res.zoom_link !== "string" || !/^https:\/\//i.test(res.zoom_link)) {
    const known: JoinFailReason[] = [
      "auth",
      "not_found",
      "forbidden",
      "not_started",
      "ended",
      "no_link",
    ];
    const reason: JoinFailReason = known.includes(res.reason as JoinFailReason)
      ? (res.reason as JoinFailReason)
      : "error";
    return { ok: false, reason, error: JOIN_ERRORS[reason] };
  }

  return { ok: true, zoomLink: res.zoom_link, passcode: res.passcode ?? null };
}
