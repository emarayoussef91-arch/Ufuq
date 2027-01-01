import { createAdminClient } from "../supabase/admin.ts";
import { XP_RULES, canAwardDailyXp, type GamificationEventType } from "../utils/gamification.ts";

/**
 * Shared server-side XP award helper (anti-abuse):
 * - Always requires a server-derived tenantId and studentId.
 * - Uses service-role-only RPC with unique event key (idempotent).
 * - Enforces daily caps on user-generated events.
 */
export async function awardStudentXpServer(params: {
  tenantId: string;
  studentId: string;
  eventType: GamificationEventType;
  sourceId: string;
}): Promise<boolean> {
  try {
    const adminCtx = createAdminClient(params.tenantId);
    if (!adminCtx) return false;
    const { client: admin } = adminCtx;

    if (params.eventType === "note_created" || params.eventType === "discussion_post") {
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);
      const { count } = await admin
        .from("gamification_events")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", adminCtx.tenantId)
        .eq("student_id", params.studentId)
        .eq("event_type", params.eventType)
        .gte("created_at", startOfDay.toISOString());
      if (!canAwardDailyXp(params.eventType, count ?? 0)) return false;
    }

    const { error } = await admin.rpc("award_student_xp", {
      p_tenant_id: adminCtx.tenantId,
      p_student_id: params.studentId,
      p_event_type: params.eventType,
      p_source_id: params.sourceId,
      p_xp: XP_RULES[params.eventType],
    });
    return !error;
  } catch {
    return false;
  }
}
