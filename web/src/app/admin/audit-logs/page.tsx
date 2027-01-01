import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatCairoDateTime } from "@/lib/utils/format";

export default async function AdminAuditLogsPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/admin/audit-logs");
  if (session.profile.role !== "admin") redirect("/dashboard");

  type LogRow = {
    id: string;
    actor_id: string | null;
    action: string;
    entity_type: string;
    entity_id: string | null;
    created_at: string;
  };

  let logs: LogRow[] = [];
  let unavailable = false;

  if (isSupabaseConfigured() && !session.isDemo) {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("audit_logs")
      .select("id, actor_id, action, entity_type, entity_id, created_at")
      .eq("tenant_id", session.tenantId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) unavailable = true;
    else logs = (data as LogRow[] | null) ?? [];
  } else {
    unavailable = true;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-black text-uf-ink">سجل التدقيق (Audit Logs)</h1>
        <p className="mt-1 text-xs font-medium text-uf-ink-3">
          آخر العمليات الحساسة داخل مؤسستك (معزول بالكامل حسب المستأجر).
        </p>
      </div>

      {unavailable ? (
        <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-6 text-sm text-uf-ink-3">
          سجل التدقيق يتفعل بعد ربط Supabase وتطبيق ملف الترحيل patch_ai_and_zoom_admin.sql.
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-6 text-center text-sm text-uf-ink-3">
          لا توجد سجلات بعد.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-uf-xl border border-uf-border bg-uf-surface">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-uf-border bg-uf-surface-muted text-uf-ink-2">
              <tr>
                <th className="px-4 py-3 text-start font-extrabold">الإجراء</th>
                <th className="px-4 py-3 text-start font-extrabold">الكيان</th>
                <th className="px-4 py-3 text-start font-extrabold">المعرّف</th>
                <th className="px-4 py-3 text-start font-extrabold">التاريخ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-uf-border">
              {logs.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-2.5 font-bold text-uf-ink">{row.action}</td>
                  <td className="px-4 py-2.5 text-uf-ink-2">{row.entity_type}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-uf-ink-3">
                    {row.entity_id ?? "—"}
                  </td>
                  <td className="px-4 py-2.5 text-uf-ink-3">
                    {formatCairoDateTime(row.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
