import { connection } from "next/server";
import { getSession } from "@/lib/services/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatCairoDateTime } from "@/lib/utils/format";
import { sendAnnouncementAction } from "@/app/admin/actions";

type Search = Promise<{ msg?: string; err?: string }>;

type RecentAnnouncement = {
  title: string;
  body: string | null;
  created_at: string;
  recipients: number;
};

export default async function AdminAnnouncementsPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const { msg, err } = await searchParams;
  const session = await getSession();
  const realMode = isSupabaseConfigured() && Boolean(session) && !session?.isDemo;

  let recent: RecentAnnouncement[] = [];
  if (realMode) {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("notifications")
      .select("title, body, created_at")
      .eq("type", "admin_announcement")
      .order("created_at", { ascending: false })
      .limit(300);
    if (!error && Array.isArray(data)) {
      const map = new Map<string, RecentAnnouncement>();
      for (const row of data as Array<{ title: string; body: string | null; created_at: string }>) {
        const key = `${row.title}|${row.body ?? ""}`;
        const cur = map.get(key);
        if (cur) {
          cur.recipients += 1;
          if (new Date(row.created_at).getTime() > new Date(cur.created_at).getTime())
            cur.created_at = row.created_at;
        } else {
          map.set(key, {
            title: row.title,
            body: row.body,
            created_at: row.created_at,
            recipients: 1,
          });
        }
      }
      recent = Array.from(map.values())
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 15);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-uf-ink">📢 إعلانات الإدارة</h2>
        <p className="mt-1 text-sm leading-6 text-uf-ink-3">
          ابعت إعلان يظهر في مركز إشعارات كل الطلبة أو المدرسين أو الجميع. الإعلان بيوصل مرة واحدة
          لكل مستخدم ومش بيتكرر.
        </p>
      </div>

      {msg && (
        <p className="rounded-xl bg-uf-teal-soft px-4 py-3 text-sm font-semibold text-uf-teal-ink">
          {msg}
        </p>
      )}
      {err && (
        <p className="rounded-xl bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger">
          {err}
        </p>
      )}

      <form
        action={sendAnnouncementAction}
        className="space-y-4 rounded-uf-xl border border-uf-border bg-uf-surface p-6"
      >
        <div>
          <label className="mb-1 block text-xs font-bold text-uf-ink-2">عنوان الإعلان *</label>
          <input
            name="title"
            required
            maxLength={200}
            placeholder="مثال: صيانة مؤقتة للمنصة / كورسات جديدة / خصم خاص"
            className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3.5 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-uf-ink-2">نص الإعلان (اختياري)</label>
          <textarea
            name="body"
            rows={3}
            maxLength={1000}
            placeholder="اكتب تفاصيل الإعلان هنا..."
            className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3.5 py-2.5 text-sm leading-7 outline-none focus:border-uf-brand focus:bg-uf-surface"
          />
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-uf-ink-2">الجمهور المستهدف</label>
            <select
              name="audience"
              defaultValue="all"
              className="rounded-xl border border-uf-border bg-uf-surface-muted px-3.5 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
            >
              <option value="all">الجميع (طلبة + مدرسين + إدارة)</option>
              <option value="students">الطلبة فقط</option>
              <option value="teachers">المدرسون فقط</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-uf-brand px-6 py-2.5 text-sm font-extrabold text-white shadow-uf-xs transition hover:bg-uf-brand-hover"
          >
            إرسال الإعلان 📨
          </button>
        </div>
        {!realMode && (
          <p className="rounded-xl bg-uf-warning-soft px-4 py-3 text-xs font-semibold text-uf-warning">
            🧪 وضع تجريبي — الإرسال الفعلي بيتفعّل بعد ربط Supabase.
          </p>
        )}
      </form>

      <div>
        <h3 className="mb-3 text-base font-black text-uf-ink">آخر الإعلانات المرسلة</h3>
        {!realMode ? (
          <div className="rounded-uf-xl border border-dashed border-uf-border bg-uf-surface p-6 text-center text-sm text-uf-ink-3">
            مفيش إعلانات معروضة في الوضع التجريبي.
          </div>
        ) : recent.length === 0 ? (
          <div className="rounded-uf-xl border border-dashed border-uf-border bg-uf-surface p-6 text-center text-sm text-uf-ink-3">
            لسه مفيش إعلانات مرسلة — أول إعلان هيظهر هنا.
          </div>
        ) : (
          <ul className="space-y-3">
            {recent.map((a) => (
              <li
                key={`${a.title}|${a.body ?? ""}`}
                className="rounded-uf-xl border border-uf-border bg-uf-surface p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-black text-uf-ink">
                    <span>📢</span> {a.title}
                  </div>
                  <span className="rounded-lg bg-uf-surface-muted px-2 py-0.5 text-[11px] font-extrabold text-uf-ink-3">
                    {a.recipients} مستلم
                  </span>
                </div>
                {a.body && (
                  <p className="mt-1.5 whitespace-pre-wrap text-sm font-semibold leading-7 text-uf-ink-2">
                    {a.body}
                  </p>
                )}
                <div className="mt-1.5 text-[11px] font-semibold text-uf-ink-3">
                  {formatCairoDateTime(a.created_at)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
