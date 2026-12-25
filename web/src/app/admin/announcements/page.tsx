import { connection } from "next/server";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatCairoDateTime } from "@/lib/format";
import { sendAnnouncementAction } from "@/app/admin/actions";

type Search = Promise<{ msg?: string; err?: string }>;

type RecentAnnouncement = { title: string; body: string | null; created_at: string; recipients: number };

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
          if (new Date(row.created_at).getTime() > new Date(cur.created_at).getTime()) cur.created_at = row.created_at;
        } else {
          map.set(key, { title: row.title, body: row.body, created_at: row.created_at, recipients: 1 });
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
        <h2 className="text-xl font-black text-slate-900">📢 إعلانات الإدارة</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          ابعت إعلان يظهر في مركز إشعارات كل الطلبة أو المدرسين أو الجميع. الإعلان بيوصل مرة واحدة لكل مستخدم ومش بيتكرر.
        </p>
      </div>

      {msg && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{err}</p>}

      <form action={sendAnnouncementAction} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-600">عنوان الإعلان *</label>
          <input
            name="title"
            required
            maxLength={200}
            placeholder="مثال: صيانة مؤقتة للمنصة / كورسات جديدة / خصم خاص"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-600">نص الإعلان (اختياري)</label>
          <textarea
            name="body"
            rows={3}
            maxLength={1000}
            placeholder="اكتب تفاصيل الإعلان هنا..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-7 outline-none focus:border-brand focus:bg-white"
          />
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">الجمهور المستهدف</label>
            <select
              name="audience"
              defaultValue="all"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
            >
              <option value="all">الجميع (طلبة + مدرسين + إدارة)</option>
              <option value="students">الطلبة فقط</option>
              <option value="teachers">المدرسون فقط</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-brand px-6 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-brand-dark"
          >
            إرسال الإعلان 📨
          </button>
        </div>
        {!realMode && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
            🧪 وضع تجريبي — الإرسال الفعلي بيتفعّل بعد ربط Supabase.
          </p>
        )}
      </form>

      <div>
        <h3 className="mb-3 text-base font-black text-slate-900">آخر الإعلانات المرسلة</h3>
        {!realMode ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            مفيش إعلانات معروضة في الوضع التجريبي.
          </div>
        ) : recent.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            لسه مفيش إعلانات مرسلة — أول إعلان هيظهر هنا.
          </div>
        ) : (
          <ul className="space-y-3">
            {recent.map((a) => (
              <li key={`${a.title}|${a.body ?? ""}`} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-black text-slate-900">
                    <span>📢</span> {a.title}
                  </div>
                  <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-500">
                    {a.recipients} مستلم
                  </span>
                </div>
                {a.body && <p className="mt-1.5 whitespace-pre-wrap text-sm font-semibold leading-7 text-slate-600">{a.body}</p>}
                <div className="mt-1.5 text-[11px] font-semibold text-slate-400">{formatCairoDateTime(a.created_at)}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
