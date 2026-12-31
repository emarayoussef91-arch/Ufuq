import { createClient } from "../supabase/server.ts";
import { isSupabaseConfigured } from "../supabase/config.ts";
import type { AppNotification } from "../types/index.ts";

function isMissingSchema(error: { message?: string } | null | undefined): boolean {
  const msg = (error?.message ?? "").toLowerCase();
  return (
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("could not find the table") ||
    msg.includes("relation")
  );
}

export async function getNotifications(userId: string, limit = 50): Promise<AppNotification[]> {
  if (!isSupabaseConfigured() || !userId) return [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("notifications")
      .select("id, user_id, type, title, body, link, dedupe_key, read_at, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(Math.max(1, Math.min(200, limit)));
    if (error || !data) return [];
    return data as AppNotification[];
  } catch {
    return [];
  }
}

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  if (!isSupabaseConfigured() || !userId) return 0;
  try {
    const supabase = await createClient();
    const { count, error } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("read_at", null);
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export async function getNotificationSummary(
  userId: string,
  limit = 8,
): Promise<{ items: AppNotification[]; unread: number }> {
  const [items, unread] = await Promise.all([
    getNotifications(userId, limit),
    getUnreadNotificationCount(userId),
  ]);
  return { items, unread };
}

export { isMissingSchema as isNotificationSchemaMissing };
