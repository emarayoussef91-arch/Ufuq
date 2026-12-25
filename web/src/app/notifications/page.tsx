import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getNotifications } from "@/lib/notifications";
import {
  formatNotificationTime,
  isSafeInternalLink,
  notificationIcon,
} from "@/lib/notification-utils";
import { formatCairoDateTime } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
  openNotificationAction,
} from "@/app/actions/notifications";

type Search = Promise<{ msg?: string; err?: string }>;

export default async function NotificationsPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login?next=/notifications");

  const realMode = isSupabaseConfigured() && !session.isDemo;
  const items = realMode ? await getNotifications(session.userId, 150) : [];
  const unread = items.filter((n) => !n.read_at).length;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-brand">أُفُق • مركز التنبيهات</p>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-black text-slate-900">
            🔔 الإشعارات
            {unread > 0 && (
              <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-xs font-extrabold text-white">
                {unread} غير مقروء
              </span>
            )}
          </h1>
          <p className="mt-1.5 text-sm font-semibold text-slate-500">
            كل جديد يخصك: الدروس والامتحانات والنتائج والشهادات والواجبات والمدفوعات وإعلانات الإدارة.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {realMode && unread > 0 && (
            <form action={markAllNotificationsReadAction}>
              <button
                type="submit"
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-slate-600 transition hover:border-brand hover:text-brand"
              >
                ✅ تحديد الكل كمقروء
              </button>
            </form>
          )}
          <Link
            href={session.profile.role === "admin" ? "/admin" : session.profile.role === "teacher" ? "/teacher/dashboard" : "/dashboard"}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-slate-600 hover:border-brand hover:text-brand"
          >
            ← رجوع
          </Link>
        </div>
      </div>

      {sp.msg && <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{sp.msg}</p>}
      {sp.err && <p className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{sp.err}</p>}

      {!realMode ? (
        <div className="mt-6 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-8 text-center">
          <div className="text-4xl">🔔</div>
          <h2 className="mt-2 text-lg font-black text-slate-900">الإشعارات جاهزة بعد ربط قاعدة البيانات</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm font-semibold leading-7 text-slate-600">
            {session.isDemo
              ? "أنت في الوضع التجريبي — سجّل الدخول بحساب حقيقي بعد ربط Supabase عشان توصلك الإشعارات الحقيقية."
              : "اربط مشروع Supabase وشغّل patch_full_platform.sql لتفعيل مركز الإشعارات."}
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <div className="text-4xl">📭</div>
          <h2 className="mt-2 text-lg font-black text-slate-900">مفيش إشعارات لسه</h2>
          <p className="mt-1 text-sm text-slate-500">
            أول ما يحصل جديد (درس جديد، نتيجة امتحان، شهادة، واجب...) هتلاقي الإشعار هنا.
          </p>
        </div>
      ) : (
        <ul className="mt-6 space-y-2.5">
          {items.map((n) => {
            const unreadItem = !n.read_at;
            const hasLink = isSafeInternalLink(n.link);
            return (
              <li
                key={n.id}
                className={`rounded-2xl border p-4 transition ${
                  unreadItem
                    ? "border-indigo-200 bg-indigo-50/50 shadow-sm"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg ${
                      unreadItem ? "bg-white shadow-sm" : "bg-slate-50"
                    }`}
                  >
                    {notificationIcon(n.type)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className={`text-sm ${unreadItem ? "font-black text-slate-900" : "font-extrabold text-slate-700"}`}>
                        {n.title}
                      </h2>
                      {unreadItem && (
                        <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          جديد
                        </span>
                      )}
                    </div>
                    {n.body && (
                      <p className="mt-1 whitespace-pre-wrap text-xs font-semibold leading-6 text-slate-600">{n.body}</p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-400">
                      <span title={formatCairoDateTime(n.created_at)}>🕒 {formatNotificationTime(n.created_at)}</span>
                      <span>{formatCairoDateTime(n.created_at)}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-stretch gap-1.5">
                    {hasLink && (
                      <form action={openNotificationAction}>
                        <input type="hidden" name="notificationId" value={n.id} />
                        <button
                          type="submit"
                          className="w-full rounded-xl bg-brand px-3.5 py-2 text-[11px] font-extrabold text-white hover:bg-brand-dark"
                        >
                          فتح ←
                        </button>
                      </form>
                    )}
                    {unreadItem && (
                      <form action={markNotificationReadAction}>
                        <input type="hidden" name="notificationId" value={n.id} />
                        <button
                          type="submit"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[11px] font-extrabold text-slate-600 hover:border-brand hover:text-brand"
                        >
                          تحديد كمقروء
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
