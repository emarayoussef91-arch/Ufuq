import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { roleHome } from "@/lib/demo-auth";

const nav = [
  { href: "/teacher", label: "نظرة عامة", icon: "📊" },
  { href: "/teacher/reports", label: "تقارير الدرجات", icon: "📈" },
  { href: "/teacher/courses/new", label: "كورس جديد", icon: "➕" },
  { href: "/teacher/earnings", label: "الأرباح والتحويلات", icon: "💰" },
  { href: "/teacher/profile", label: "بيانات المدرس", icon: "👤" },
];

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/teacher");
  if (session.profile.role !== "teacher") redirect(roleHome(session.profile.role));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900">لوحة المدرس</h1>
          <p className="mt-1 text-sm text-slate-500">أهلاً {session.profile.full_name} — أدر كورساتك ودروسك وأرباحك</p>
        </div>
        <Link href="/" className="text-xs font-bold text-slate-400 hover:text-brand">
          ← رجوع للموقع
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-2 shadow-sm lg:sticky lg:top-20">
          <nav
            aria-label="تنقل لوحة المدرس"
            className="flex flex-row gap-1 overflow-x-auto overscroll-x-contain px-0.5 py-0.5 lg:flex-col lg:overflow-visible"
          >
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className="flex min-h-[44px] shrink-0 touch-manipulation items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-indigo-50 hover:text-brand"
              >
                <span>{n.icon}</span>
                {n.label}
              </Link>
            ))}
          </nav>
          {session.isDemo && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[11px] font-semibold leading-5 text-amber-800">
              🧪 وضع تجريبي — التعديلات بتتفعّل بعد ربط Supabase.
            </p>
          )}
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
