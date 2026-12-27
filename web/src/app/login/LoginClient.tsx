"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { demoSignInAction, signInAction } from "@/app/actions/auth";
import { roleHome, type DemoRole } from "@/lib/demo-auth";
import { buildAuthUrl, resolvePostAuthDestination } from "@/lib/safe-redirect";
import { WHATSAPP_OTP_ENABLED } from "@/lib/whatsapp-config";

const demoAccounts: Array<{ role: DemoRole; label: string; desc: string; icon: string }> = [
  { role: "student", label: "طالب", desc: "يتفرج على الكورسات، يشتري، ويتعلم", icon: "🎓" },
  { role: "teacher", label: "مدرس", desc: "يدير كورساته ودروسه وأرباحه", icon: "👨‍🏫" },
  { role: "admin", label: "إدارة", desc: "يراجع الإيصالات والكورسات والمدرسين", icon: "🛡️" },
];

export default function LoginClient({ initialNext }: { initialNext: string | null }) {
  const router = useRouter();
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  // مؤقتًا: الدخول بالإيميل فقط (خيار الموبايل/واتساب مقفول)
  const whatsappEnabled = WHATSAPP_OTP_ENABLED;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function go(role: string) {
    const home = roleHome(role);
    const destination = resolvePostAuthDestination(role, initialNext, home);
    router.push(destination);
    router.refresh();
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError(
        whatsappEnabled
          ? "من فضلك اكتب البريد الإلكتروني أو رقم الموبايل وكلمة المرور"
          : "من فضلك اكتب البريد الإلكتروني وكلمة المرور",
      );
      return;
    }
    startTransition(async () => {
      const res = await signInAction(email, password);
      if (!res.ok) {
        setError(res.error ?? "تعذر تسجيل الدخول");
        return;
      }
      go(res.role ?? "student");
    });
  }

  function demoLogin(role: DemoRole) {
    setError("");
    startTransition(async () => {
      const res = await demoSignInAction(role);
      if (!res.ok) {
        setError(res.error ?? "تعذر الدخول");
        return;
      }
      go(res.role ?? role);
    });
  }

  const registerHref = buildAuthUrl("/register", {
    role: initialNext?.startsWith("/checkout/") ? "student" : undefined,
    next: initialNext,
  });
  const forgotHref = initialNext ? `/forgot-password?next=${encodeURIComponent(initialNext)}` : "/forgot-password";
  const isCheckoutIntent = Boolean(initialNext?.startsWith("/checkout/"));

  return (
    <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-2">
      <div className="hidden md:block">
        <span className="inline-block rounded-full bg-indigo-50 px-4 py-1.5 text-xs font-bold text-brand">
          أهلاً بيك تاني 👋
        </span>
        <h1 className="mt-4 text-4xl font-black leading-[1.3] text-slate-900">
          كمّل رحلتك
          <br />
          في <span className="text-brand">أُفُق</span>
        </h1>
        <p className="mt-4 max-w-md text-base leading-8 text-slate-600">
          {isCheckoutIntent
            ? "سجّل دخولك أو اعمل حساب طالب جديد، وهنرجّعك مباشرة لإتمام شراء الكورس."
            : "سجّل دخولك عشان تفتح كورساتك، تتابع تقدمك، وتكمل من حيث وقفت."}
        </p>
        <div className="mt-8 space-y-3">
          {["كورساتك في مكان واحد", "مشاهدة في أي وقت ومن أي جهاز", "متابعة تقدمك في الدروس"].map((t) => (
            <div key={t} className="flex items-center gap-2 text-sm font-semibold text-slate-600">
              <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-full bg-emerald-50 text-xs text-emerald-700">✓</span>
              {t}
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8 dark:shadow-none">
        <h2 className="text-2xl font-black text-slate-900">تسجيل الدخول</h2>
        <p className="mt-1 text-sm text-slate-600">
          {isCheckoutIntent ? "سجّل دخولك وهنكمل معاك صفحة الشراء مباشرة." : "ادخل على حسابك في أُفُق"}
        </p>

        {configured ? (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="login-identifier" className="mb-1.5 block text-sm font-bold text-slate-700">
                {whatsappEnabled ? "البريد الإلكتروني أو رقم الموبايل" : "البريد الإلكتروني"}
              </label>
              <input
                id="login-identifier"
                type={whatsappEnabled ? "text" : "email"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={whatsappEnabled ? "you@example.com أو 01012345678" : "you@example.com"}
                dir="ltr"
                autoComplete="username"
                required
                aria-invalid={Boolean(error && !email.trim())}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="login-password" className="block text-sm font-bold text-slate-700">
                  كلمة المرور
                </label>
                <Link href={forgotHref} className="text-xs font-bold text-brand hover:underline">
                  نسيت كلمة المرور؟
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                dir="ltr"
                autoComplete="current-password"
                required
                aria-invalid={Boolean(error && !password)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
              />
            </div>

            {error && (
              <div role="alert" aria-live="polite" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">
                {error}
                {error.includes("تفعّل حسابك") && (
                  <Link
                    href={buildAuthUrl("/verify-email", {
                      target: email.trim(),
                      channel: whatsappEnabled && !email.trim().includes("@") ? "whatsapp" : "email",
                      kind: whatsappEnabled && !email.trim().includes("@") ? "phone" : "email",
                      next: initialNext,
                    })}
                    className="mt-2 block text-xs font-extrabold text-brand underline"
                  >
                    اكتب كود التفعيل ←
                  </Link>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={pending}
              className="min-h-[48px] w-full rounded-xl bg-brand px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-brand-dark disabled:opacity-60"
            >
              {pending ? "جاري الدخول..." : "دخول"}
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs font-semibold leading-6 text-amber-900">
              🧪 الوضع التجريبي شغال (Supabase لسه مش مربوط). اختار حساب تجريبي عشان تدخل على المنصة:
            </p>
            {demoAccounts.map((acc) => (
              <button
                key={acc.role}
                type="button"
                disabled={pending}
                onClick={() => demoLogin(acc.role)}
                className="flex min-h-[56px] w-full items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-right transition hover:border-brand hover:bg-indigo-50/50 disabled:opacity-60"
              >
                <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-2xl shadow-sm">{acc.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-extrabold text-slate-900">دخول كـ {acc.label}</span>
                  <span className="mt-0.5 block text-xs font-semibold text-slate-600">{acc.desc}</span>
                </span>
                <span aria-hidden="true" className="text-sm font-bold text-brand">←</span>
              </button>
            ))}
            {error && (
              <p role="alert" aria-live="polite" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">
                {error}
              </p>
            )}
          </div>
        )}

        <p className="mt-6 text-center text-sm text-slate-600">
          معندكش حساب؟{" "}
          <Link href={registerHref} className="font-bold text-brand hover:underline">
            اعمل حساب جديد
          </Link>
        </p>
      </div>
    </div>
  );
}
