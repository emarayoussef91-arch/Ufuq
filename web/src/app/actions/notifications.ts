"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/services/auth";
import { isSafeInternalLink } from "@/lib/utils/notification-utils";

const DEMO_MSG = "ده وضع تجريبي — الإشعارات بتتفعّل بعد ربط Supabase.";
const PATH = "/notifications";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type NotifCtx =
  | {
      session: NonNullable<Awaited<ReturnType<typeof getSession>>>;
      supabase: Awaited<ReturnType<typeof createClient>>;
    }
  | { error: string };

async function notifClient(): Promise<NotifCtx> {
  const session = await getSession();
  if (!session) return { error: "لازم تسجّل الدخول الأول" };
  if (session.isDemo) return { error: DEMO_MSG };
  const supabase = await createClient();
  return { session, supabase };
}

function fail(text: string): never {
  redirect(`${PATH}?err=${encodeURIComponent(text)}`);
}

function rpcErrorText(raw: string): string {
  const msg = raw.toLowerCase();
  if (
    msg.includes("could not find") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist")
  ) {
    return "نظام الإشعارات لسه مش متفعّل — شغّل ملف patch_full_platform.sql في Supabase الأول";
  }
  if (msg.includes("logged in")) return "لازم تسجّل الدخول الأول";
  return "تعذر تحديث الإشعار، حاول تاني";
}

/** تحديد إشعار واحد كمقروء */
export async function markNotificationReadAction(formData: FormData): Promise<void> {
  const id = String(formData.get("notificationId") ?? "").trim();
  if (!UUID_RE.test(id)) fail("الإشعار غير محدد");

  const ctx = await notifClient();
  if ("error" in ctx) fail(ctx.error);
  const { supabase } = ctx;

  const { error } = await supabase.rpc("mark_notification_read", { p_notification_id: id });
  if (error) fail(rpcErrorText(error.message ?? ""));

  revalidatePath(PATH);
  revalidatePath("/dashboard");
  redirect(PATH);
}

/** تحديد كل الإشعارات كمقروءة */
export async function markAllNotificationsReadAction(): Promise<void> {
  const ctx = await notifClient();
  if ("error" in ctx) fail(ctx.error);
  const { supabase } = ctx;

  const { error } = await supabase.rpc("mark_all_notifications_read");
  if (error) fail(rpcErrorText(error.message ?? ""));

  revalidatePath(PATH);
  revalidatePath("/dashboard");
  redirect(`${PATH}?msg=${encodeURIComponent("تم تحديد كل الإشعارات كمقروءة ✅")}`);
}

/** فتح إشعار: يعلّمه كمقروء وينقل للرابط الآمن بتاعه */
export async function openNotificationAction(formData: FormData): Promise<void> {
  const id = String(formData.get("notificationId") ?? "").trim();
  if (!UUID_RE.test(id)) fail("الإشعار غير محدد");

  const ctx = await notifClient();
  if ("error" in ctx) fail(ctx.error);
  const { session, supabase } = ctx;

  const { data: row } = await supabase
    .from("notifications")
    .select("id, link, read_at")
    .eq("id", id)
    .eq("user_id", session.userId)
    .maybeSingle();
  const link = (row as { link?: string | null } | null)?.link ?? null;

  if (row && !(row as { read_at?: string | null }).read_at) {
    await supabase.rpc("mark_notification_read", { p_notification_id: id });
  }

  revalidatePath(PATH);
  revalidatePath("/dashboard");

  if (isSafeInternalLink(link)) redirect(link);
  redirect(PATH);
}
