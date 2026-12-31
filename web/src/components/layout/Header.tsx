import Link from "next/link";
import { getSession } from "@/lib/services/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import LogoutButton from "@/components/layout/LogoutButton";
import ThemeToggle from "@/components/layout/ThemeToggle";
import MobileNav from "@/components/layout/MobileNav";
import UfuqLogo from "@/components/layout/UfuqLogo";
import HeaderNav from "@/components/layout/HeaderNav";
import { getUnreadNotificationCount } from "@/lib/services/notifications";
import { buttonClasses } from "@/components/ui/Button";

export default async function Header() {
  const session = isSupabaseConfigured() ? await getSession() : null;
  const role = session?.profile.role;
  const homeHref = role === "admin" ? "/admin" : role === "teacher" ? "/teacher" : "/dashboard";
  const homeLabel =
    role === "admin" ? "لوحة الإدارة" : role === "teacher" ? "لوحة المدرس" : "كورساتي";
  const unread = session ? await getUnreadNotificationCount(session.userId) : 0;

  return (
    <header
      className="sticky top-0 z-50 border-b border-uf-border/80 bg-uf-surface/85 shadow-[0_8px_28px_-24px_rgba(8,19,37,0.55)] backdrop-blur-xl transition-colors duration-200 dark:border-white/[0.08] dark:bg-[#0d192f]/88"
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
            aria-label="أُفُق — الصفحة الرئيسية"
            className="flex min-w-0 shrink-0 items-center gap-2 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-uf-brand"
          >
            <UfuqLogo size="sm" />
            <span className="flex flex-col leading-none">
              <span className="text-lg font-extrabold tracking-[-.01em] text-uf-ink sm:text-xl">
                أُفُق
              </span>
              <span className="mt-0.5 hidden text-[10.5px] font-semibold text-uf-ink-3 sm:block">
                منصة تعليمية
              </span>
            </span>
          </Link>
        </div>

        {/* روابط التابلت وسطح المكتب (768px+) — على الموبايل بتظهر جوه القائمة الجانبية */}
        <HeaderNav isAuthenticated={Boolean(session)} homeHref={homeHref} homeLabel={homeLabel} />

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <ThemeToggle />
          {session ? (
            <>
              <Link
                href="/notifications"
                aria-label={unread > 0 ? `الإشعارات — ${unread} غير مقروء` : "الإشعارات"}
                title="الإشعارات"
                className="relative grid h-11 w-11 place-items-center rounded-xl border border-transparent text-uf-ink-2 transition-[border-color,background-color,color] duration-200 hover:border-uf-border hover:bg-uf-surface-muted hover:text-uf-ink sm:h-10 sm:w-10"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-[19px] w-[19px]"
                >
                  <path d="M18 8.5a6 6 0 1 0-12 0c0 5.5-2.2 6.5-2.2 6.5h16.4S18 14 18 8.5Z" />
                  <path d="M10.2 19a2 2 0 0 0 3.6 0" />
                </svg>
                {unread > 0 && (
                  <span className="absolute start-1 top-1 grid min-h-[18px] min-w-[18px] place-items-center rounded-full bg-uf-danger-solid px-1 text-[10px] font-black leading-none text-white shadow-uf-xs sm:start-0.5 sm:top-0.5">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </Link>
              <Link
                href="/profile"
                title={`حسابي — ${session.profile.full_name}`}
                className="hidden h-10 items-center justify-center gap-2 rounded-xl border border-transparent px-1.5 text-sm font-bold text-uf-ink-2 transition-[border-color,background-color,color] duration-200 hover:border-uf-border hover:bg-uf-surface-muted hover:text-uf-ink sm:flex lg:px-2.5"
              >
                <span
                  aria-hidden="true"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#246bfd,#17a99a)] text-sm font-black text-white shadow-[0_6px_14px_-8px_rgba(36,107,253,.8)]"
                >
                  {session.profile.full_name.slice(0, 1)}
                </span>
                <span className="hidden max-w-[120px] truncate lg:inline">
                  {session.profile.full_name}
                </span>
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
                className="hidden h-10 items-center whitespace-nowrap rounded-xl px-3 text-sm font-bold text-uf-ink-2 transition-colors hover:bg-uf-surface-muted hover:text-uf-ink sm:inline-flex"
              >
                دخول
              </Link>
              <Link
                href="/register?role=student"
                className={buttonClasses({
                  variant: "primary",
                  size: "sm",
                  className: "h-10 px-3.5 text-xs sm:px-4 sm:text-[13px]",
                })}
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
