import Link from "next/link";
import { getSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import LogoutButton from "@/components/LogoutButton";
import ThemeToggle from "@/components/ThemeToggle";

export default async function Header() {
  const session = isSupabaseConfigured() ? await getSession() : null;
  const role = session?.profile.role;
  const homeHref = role === "admin" ? "/admin" : role === "teacher" ? "/teacher" : "/dashboard";

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-violet-600 text-lg font-black text-white shadow-lg shadow-indigo-500/30">
            أ
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-xl font-extrabold text-slate-900">أُفُق</span>
            <span className="text-[10px] font-semibold tracking-wide text-slate-500">منصة تعليمية</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 text-sm font-semibold text-slate-600 md:flex">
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

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          {session ? (
            <>
              <Link
                href="/profile"
                className="hidden items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100 sm:flex"
                title="حسابي"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-indigo-50 text-sm font-black text-brand">
                  {session.profile.full_name.slice(0, 1)}
                </span>
                <span className="max-w-[120px] truncate">{session.profile.full_name}</span>
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-xl px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100 hover:text-brand"
              >
                دخول
              </Link>
              <Link
                href="/register"
                className="rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white shadow-md shadow-indigo-500/25 transition hover:bg-brand-dark"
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
