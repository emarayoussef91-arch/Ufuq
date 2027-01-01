"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSession } from "@/lib/services/auth";
import {
  validateSupportTicketInput,
  validateTenantBrandingInput,
} from "@/lib/utils/admin-enhancements";

/**
 * Best-effort tenant-scoped audit logger (server/service-role only).
 */
export async function logAuditEvent(params: {
  tenantId: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const adminCtx = createAdminClient(params.tenantId);
    if (!adminCtx) return;
    await adminCtx.client.from("audit_logs").insert({
      tenant_id: adminCtx.tenantId,
      actor_id: params.actorId,
      action: params.action.slice(0, 120),
      entity_type: params.entityType.slice(0, 80),
      entity_id: params.entityId ?? null,
      metadata: params.metadata ?? {},
    });
  } catch {
    // Non-fatal
  }
}

export async function updateTenantBrandingAction(input: {
  platformName: string;
  logoUrl?: string | null;
  primaryColor: string;
  accentColor: string;
}): Promise<{ ok: boolean; error?: string }> {
  const session = await getSession();
  if (!session || session.profile.role !== "admin") {
    return { ok: false, error: "تخصيص الهوية متاح للإدارة فقط" };
  }
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "تخصيص الهوية متاح بعد ربط Supabase." };
  }

  const valid = validateTenantBrandingInput(input);
  if (!valid.ok) return { ok: false, error: valid.error };

  const supabase = await createClient();
  const { error } = await supabase.from("tenant_branding").upsert({
    tenant_id: session.tenantId,
    platform_name: valid.platformName,
    logo_url: valid.logoUrl,
    primary_color: valid.primaryColor,
    accent_color: valid.accentColor,
    updated_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: "تعذر حفظ إعدادات الهوية (تأكد من تطبيق الترحيل)." };

  await logAuditEvent({
    tenantId: session.tenantId,
    actorId: session.userId,
    action: "tenant_branding.updated",
    entityType: "tenant_branding",
    entityId: session.tenantId,
    metadata: { platform_name: valid.platformName },
  });

  revalidatePath("/admin/branding");
  return { ok: true };
}

export async function createSupportTicketAction(input: {
  subject: string;
  body: string;
  category?: string;
  priority?: string;
}): Promise<{ ok: boolean; error?: string; ticketId?: string }> {
  const session = await getSession();
  if (!session) return { ok: false, error: "لازم تسجّل الدخول الأول" };
  if (!isSupabaseConfigured() || session.isDemo) {
    return { ok: false, error: "تذاكر الدعم متاحة بعد ربط Supabase." };
  }

  const valid = validateSupportTicketInput(input);
  if (!valid.ok) return { ok: false, error: valid.error };

  const supabase = await createClient();
  const { data: ticket, error } = await supabase
    .from("support_tickets")
    .insert({
      tenant_id: session.tenantId,
      user_id: session.userId,
      subject: valid.subject,
      category: valid.category,
      priority: valid.priority,
      status: "open",
    })
    .select("id")
    .single();
  if (error || !ticket) return { ok: false, error: "تعذر إنشاء التذكرة" };

  await supabase.from("support_ticket_messages").insert({
    tenant_id: session.tenantId,
    ticket_id: ticket.id,
    sender_id: session.userId,
    body: valid.body,
  });

  await logAuditEvent({
    tenantId: session.tenantId,
    actorId: session.userId,
    action: "support_ticket.created",
    entityType: "support_ticket",
    entityId: String(ticket.id),
  });

  revalidatePath("/admin/tickets");
  return { ok: true, ticketId: String(ticket.id) };
}

export async function updateSupportTicketStatusAction(
  ticketId: string,
  status: "open" | "in_progress" | "resolved" | "closed",
): Promise<{ ok: boolean; error?: string }> {
  const session = await getSession();
  if (!session || session.profile.role !== "admin") {
    return { ok: false, error: "تحديث التذاكر متاح للإدارة فقط" };
  }
  if (!["open", "in_progress", "resolved", "closed"].includes(status)) {
    return { ok: false, error: "حالة غير صالحة" };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("support_tickets")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", ticketId)
    .eq("tenant_id", session.tenantId);
  if (error) return { ok: false, error: "تعذر تحديث حالة التذكرة" };

  await logAuditEvent({
    tenantId: session.tenantId,
    actorId: session.userId,
    action: "support_ticket.status_changed",
    entityType: "support_ticket",
    entityId: ticketId,
    metadata: { status },
  });

  revalidatePath("/admin/tickets");
  return { ok: true };
}
