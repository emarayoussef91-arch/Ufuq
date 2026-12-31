import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getNotifications } from "@/lib/services/notifications";
import {
  formatNotificationTime,
  isSafeInternalLink,
  notificationIcon,
} from "@/lib/utils/notification-utils";
import { formatCairoDateTime } from "@/lib/utils/format";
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
  const homeHref =
    session.profile.role === "admin"
      ? "/admin"
      : session.profile.role === "teacher"
        ? "/teacher"
        : "/dashboard";

  return (
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-3xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <nav
            aria-label="مسار التصفح"
            className="flex items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <Link href={homeHref} className="rounded transition-colors hover:text-white">
              لوحة التحكم
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">الإشعارات</span>
          </nav>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="flex flex-wrap items-center gap-2.5 text-[clamp(1.7rem,3.6vw,2.4rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
                🔔 الإشعارات
                {unread > 0 && (
                  <span className="rounded-full bg-uf-danger-solid px-2.5 py-0.5 text-xs font-extrabold text-white">
                    {unread} غير مقروء
                  </span>
                )}
              </h1>
              <p className="mt-2 max-w-xl text-sm font-medium leading-[1.85] text-[#b6c5db]">
                كل جديد يخصك: الدروس والامتحانات والنتائج والشهادات والواجبات والمدفوعات وإعلانات
                الإدارة.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {realMode && unread > 0 && (
                <form action={markAllNotificationsReadAction}>
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center rounded-full border border-white/20 bg-white/[0.07] px-4 text-xs font-extrabold text-[#dbe6fa] backdrop-blur transition-colors hover:border-white/40 hover:bg-white/[0.14] hover:text-white"
                  >
                    ✅ تحديد الكل كمقروء
                  </button>
                </form>
              )}
              <Link
                href={homeHref}
                className="inline-flex h-10 items-center rounded-full border border-white/20 bg-white/[0.07] px-4 text-xs font-extrabold text-[#dbe6fa] backdrop-blur transition-colors hover:border-white/40 hover:bg-white/[0.14] hover:text-white"
              >
                ← رجوع
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        {sp.msg && (
          <p
            role="status"
            className="mb-4 rounded-uf-lg border border-uf-success/25 bg-uf-success-soft px-4 py-3 text-sm font-semibold text-uf-success"
          >
            {sp.msg}
          </p>
        )}
        {sp.err && (
          <p
            role="alert"
            className="mb-4 rounded-uf-lg border border-uf-danger/20 bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger"
          >
            {sp.err}
          </p>
        )}

        {!realMode ? (
          <div className="rounded-uf-2xl border border-uf-border bg-uf-surface p-8 text-center shadow-uf-sm">
            <div
              aria-hidden="true"
              className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-brand-soft text-uf-brand-ink"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-6 w-6"
              >
                <path d="M18 8.5a6 6 0 1 0-12 0c0 5.5-2.2 6.5-2.2 6.5h16.4S18 14 18 8.5Z" />
                <path d="M10.2 19a2 2 0 0 0 3.6 0" />
              </svg>
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-uf-ink">
              الإشعارات جاهزة بعد ربط قاعدة البيانات
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm font-medium leading-[1.9] text-uf-ink-2">
              {session.isDemo
                ? "أنت في الوضع التجريبي — سجّل الدخول بحساب حقيقي بعد ربط Supabase عشان توصلك الإشعارات الحقيقية."
                : "اربط مشروع Supabase وشغّل patch_full_platform.sql لتفعيل مركز الإشعارات."}
            </p>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-uf-2xl border border-dashed border-uf-border-strong bg-uf-surface p-10 text-center shadow-uf-xs">
            <div
              aria-hidden="true"
              className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-surface-muted text-uf-ink-2"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-6 w-6"
              >
                <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
                <path d="m4 7.5 8 5.5 8-5.5" />
              </svg>
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-uf-ink">مفيش إشعارات لسه</h2>
            <p className="mt-1 text-sm font-medium text-uf-ink-2">
              أول ما يحصل جديد (درس جديد، نتيجة امتحان، شهادة، واجب...) هتلاقي الإشعار هنا.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {items.map((n) => {
              const unreadItem = !n.read_at;
              const hasLink = isSafeInternalLink(n.link);
              return (
                <li
                  key={n.id}
                  className={`rounded-uf-xl border p-4 transition-colors ${
                    unreadItem
                      ? "border-uf-brand/30 bg-uf-surface shadow-uf-sm"
                      : "border-uf-border bg-uf-surface"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-[12px] text-lg ${
                        unreadItem
                          ? "bg-uf-brand-soft text-uf-brand-ink"
                          : "bg-uf-surface-muted text-uf-ink-2"
                      }`}
                    >
                      {notificationIcon(n.type)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2
                          className={`text-sm ${unreadItem ? "font-extrabold text-uf-ink" : "font-bold text-uf-ink-2"}`}
                        >
                          {n.title}
                        </h2>
                        {unreadItem && (
                          <span className="rounded-full bg-uf-danger-solid px-2 py-0.5 text-[10px] font-extrabold text-white">
                            جديد
                          </span>
                        )}
                      </div>
                      {n.body && (
                        <p className="mt-1 whitespace-pre-wrap text-xs font-medium leading-[1.85] text-uf-ink-2">
                          {n.body}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-uf-ink-3">
                        <span title={formatCairoDateTime(n.created_at)}>
                          🕒 {formatNotificationTime(n.created_at)}
                        </span>
                        <span>{formatCairoDateTime(n.created_at)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-stretch gap-1.5">
                      {hasLink && (
                        <form action={openNotificationAction}>
                          <input type="hidden" name="notificationId" value={n.id} />
                          <button
                            type="submit"
                            className="w-full rounded-[11px] bg-uf-brand px-3.5 py-2 text-[11px] font-extrabold text-white shadow-[0_8px_18px_-10px_rgba(36,107,253,.8)] transition-colors hover:bg-uf-brand-hover"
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
                            className="w-full rounded-[11px] border border-uf-border-strong bg-uf-surface px-3.5 py-2 text-[11px] font-extrabold text-uf-ink-2 transition-colors hover:border-uf-brand hover:text-uf-brand-ink"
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
    </div>
  );
}
