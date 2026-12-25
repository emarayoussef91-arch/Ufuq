import Link from "next/link";
import { getSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import LogoutButton from "@/components/LogoutButton";
import ThemeToggle from "@/components/ThemeToggle";
import MobileNav from "@/components/MobileNav";
import UfuqLogo from "@/components/UfuqLogo";
import { getUnreadNotificationCount } from "@/lib/notifications";

export default async function Header() {
  const session = isSupabaseConfigured() ? await getSession() : null;
  const role = session?.profile.role;
  const homeHref = role === "admin" ? "/admin" : role === "teacher" ? "/teacher" : "/dashboard";
  const homeLabel = role === "admin" ? "لوحة الإدارة" : role === "teacher" ? "لوحة المدرس" : "كورساتي";
  const unread = session ? await getUnreadNotificationCount(session.userId) : 0;

  return (
    <header
      className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/90 backdrop-blur"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4 lg:gap-4">
        {/* بداية الهيدر (يمين في RTL): زر القائمة للموبايل والتابلت + اللوجو */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <MobileNav
            isAuthenticated={Boolean(session)}
            userName={session?.profile.full_name}
            role={role}
            homeHref={homeHref}
            unreadCount={unread}
          />
          <Link
            href="/"
            className="flex min-w-0 shrink-0 items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <UfuqLogo size="sm" />
            <span className="flex flex-col leading-none">
              <span className="text-lg font-extrabold text-slate-900 sm:text-xl">أُفُق</span>
              <span className="hidden text-[11px] font-semibold text-slate-600 sm:block">منصة تعليمية</span>
            </span>
          </Link>
        </div>

        {/* روابط التابلت وسطح المكتب (768px+) — على الموبايل بتظهر جوه القائمة الجانبية */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden items-center gap-0.5 text-sm font-semibold text-slate-700 md:flex lg:gap-1"
        >
          <Link href="/" className="whitespace-nowrap rounded-lg px-2.5 py-2 transition hover:bg-slate-100 hover:text-brand lg:px-3">
            الرئيسية
          </Link>
          <Link href="/courses" className="whitespace-nowrap rounded-lg px-2.5 py-2 transition hover:bg-slate-100 hover:text-brand lg:px-3">
            الكورسات
          </Link>
          <Link href="/teachers" className="whitespace-nowrap rounded-lg px-2.5 py-2 transition hover:bg-slate-100 hover:text-brand lg:px-3">
            المدرسون
          </Link>
          {session && (
            <Link href={homeHref} className="whitespace-nowrap rounded-lg px-2.5 py-2 transition hover:bg-slate-100 hover:text-brand lg:px-3">
              {homeLabel}
            </Link>
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <ThemeToggle />
          {session ? (
            <>
              <Link
                href="/notifications"
                aria-label={unread > 0 ? `الإشعارات — ${unread} غير مقروء` : "الإشعارات"}
                title="الإشعارات"
                className="relative grid h-11 w-11 place-items-center rounded-xl text-slate-700 transition hover:bg-slate-100 hover:text-brand sm:h-10 sm:w-10"
              >
                <span aria-hidden="true" className="text-lg">
                  🔔
                </span>
                {unread > 0 && (
                  <span className="absolute top-1 right-1 grid min-h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-black leading-none text-white shadow-sm sm:top-0.5 sm:right-0.5">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </Link>
              <Link
                href="/profile"
                title={`حسابي — ${session.profile.full_name}`}
                className="hidden h-10 items-center justify-center gap-2 rounded-xl px-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100 sm:flex lg:px-3"
              >
                <span
                  aria-hidden="true"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-50 text-sm font-black text-brand"
                >
                  {session.profile.full_name.slice(0, 1)}
                </span>
                <span className="hidden max-w-[120px] truncate lg:inline">{session.profile.full_name}</span>
                <span className="sr-only">حسابي</span>
              </Link>
              <div className="hidden sm:block">
                <LogoutButton />
              </div>
            </>
          ) : (
            <>
              {/* على الموبايل الصغير «دخول» موجودة جوه القائمة الجانبية عشان الهيدر ميزحمش */}
              <Link
                href="/login"
                className="hidden whitespace-nowrap rounded-xl px-3 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100 hover:text-brand sm:inline-flex"
              >
                دخول
              </Link>
              <Link
                href="/register?role=student"
                className="inline-flex min-h-[40px] items-center whitespace-nowrap rounded-xl bg-brand px-3 py-2 text-xs font-bold text-white shadow-md shadow-indigo-500/25 transition hover:bg-brand-dark sm:px-4 sm:text-sm"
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
