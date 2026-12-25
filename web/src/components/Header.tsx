import Link from "next/link";
import { getSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import LogoutButton from "@/components/LogoutButton";
import ThemeToggle from "@/components/ThemeToggle";
import MobileNav from "@/components/MobileNav";
import { getUnreadNotificationCount } from "@/lib/notifications";

export default async function Header() {
  const session = isSupabaseConfigured() ? await getSession() : null;
  const role = session?.profile.role;
  const homeHref = role === "admin" ? "/admin" : role === "teacher" ? "/teacher" : "/dashboard";
  const unread = session ? await getUnreadNotificationCount(session.userId) : 0;

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <MobileNav
            isAuthenticated={Boolean(session)}
            userName={session?.profile.full_name}
            role={role}
            homeHref={homeHref}
          />
          <Link href="/" className="flex shrink-0 items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-violet-600 text-lg font-black text-white shadow-lg shadow-indigo-500/30">
              أ
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-lg font-extrabold text-slate-900 sm:text-xl">أُفُق</span>
              <span className="text-[11px] font-semibold text-slate-600">منصة تعليمية</span>
            </span>
          </Link>
        </div>

        <nav aria-label="التنقل الرئيسي" className="hidden items-center gap-1 text-sm font-semibold text-slate-700 md:flex">
          <Link href="/" className="rounded-lg px-3 py-2 transition hover:bg-slate-100 hover:text-brand">
            الرئيسية
          </Link>
          <Link href="/courses" className="rounded-lg px-3 py-2 transition hover:bg-slate-100 hover:text-brand">
            الكورسات
          </Link>
          <Link href="/teachers" className="rounded-lg px-3 py-2 transition hover:bg-slate-100 hover:text-brand">
            المدرسون
          </Link>
          {session && (
            <Link href={homeHref} className="rounded-lg px-3 py-2 transition hover:bg-slate-100 hover:text-brand">
              {role === "admin" ? "لوحة الإدارة" : role === "teacher" ? "لوحة المدرس" : "كورساتي"}
            </Link>
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <ThemeToggle />
          {session ? (
            <>
              <Link
                href="/notifications"
                aria-label={unread > 0 ? `الإشعارات — ${unread} غير مقروء` : "الإشعارات"}
                title="الإشعارات"
                className="relative grid h-10 w-10 place-items-center rounded-xl text-slate-700 transition hover:bg-slate-100 hover:text-brand"
              >
                <span aria-hidden="true" className="text-lg">
                  🔔
                </span>
                {unread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 grid min-h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-black leading-none text-white shadow-sm">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </Link>
              <Link
                href="/profile"
                className="hidden items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100 sm:flex"
                title="حسابي"
              >
                <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-indigo-50 text-sm font-black text-brand">
                  {session.profile.full_name.slice(0, 1)}
                </span>
                <span className="max-w-[120px] truncate">{session.profile.full_name}</span>
              </Link>
              <div className="hidden sm:block">
                <LogoutButton />
              </div>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-xl px-2.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 hover:text-brand sm:px-4 sm:text-sm"
              >
                دخول
              </Link>
              <Link
                href="/register?role=student"
                className="whitespace-nowrap rounded-xl bg-brand px-3 py-2 text-xs font-bold text-white shadow-md shadow-indigo-500/25 transition hover:bg-brand-dark sm:px-4 sm:text-sm"
              >
                ابدأ الآن
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
