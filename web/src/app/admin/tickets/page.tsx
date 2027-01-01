import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatCairoDateTime } from "@/lib/utils/format";
import { TICKET_STATUS_LABELS } from "@/lib/utils/admin-enhancements";

export default async function AdminTicketsPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/admin/tickets");
  if (session.profile.role !== "admin") redirect("/dashboard");

  type TicketRow = {
    id: string;
    subject: string;
    category: string;
    priority: string;
    status: string;
    created_at: string;
  };

  let tickets: TicketRow[] = [];
  let unavailable = false;

  if (isSupabaseConfigured() && !session.isDemo) {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("support_tickets")
      .select("id, subject, category, priority, status, created_at")
      .eq("tenant_id", session.tenantId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) unavailable = true;
    else tickets = (data as TicketRow[] | null) ?? [];
  } else {
    unavailable = true;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-black text-uf-ink">تذاكر الدعم الفني</h1>
        <p className="mt-1 text-xs font-medium text-uf-ink-3">
          متابعة طلبات الدعم والشكاوى الخاصة بمؤسستك فقط.
        </p>
      </div>

      {unavailable ? (
        <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-6 text-sm text-uf-ink-3">
          نظام التذاكر يتفعل بعد ربط Supabase وتطبيق ملف الترحيل patch_ai_and_zoom_admin.sql.
        </div>
      ) : tickets.length === 0 ? (
        <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-6 text-center text-sm text-uf-ink-3">
          لا توجد تذاكر دعم حاليًا.
        </div>
      ) : (
        <div className="space-y-2.5">
          {tickets.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-uf-xl border border-uf-border bg-uf-surface p-4"
            >
              <div>
                <div className="text-sm font-extrabold text-uf-ink">{t.subject}</div>
                <div className="mt-1 text-[11px] font-semibold text-uf-ink-3">
                  {t.category} • أولوية: {t.priority} • {formatCairoDateTime(t.created_at)}
                </div>
              </div>
              <span className="rounded-full bg-uf-brand-soft px-3 py-1 text-[11px] font-extrabold text-uf-brand-ink">
                {TICKET_STATUS_LABELS[t.status] ?? t.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
