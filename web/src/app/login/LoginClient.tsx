"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { demoSignInAction, signInAction } from "@/app/actions/auth";
import { roleHome, type DemoRole } from "@/lib/demo/demo-auth";
import { buildAuthUrl, resolvePostAuthDestination } from "@/lib/utils/safe-redirect";
import { WHATSAPP_OTP_ENABLED } from "@/lib/utils/whatsapp-config";
import UfuqLogo from "@/components/layout/UfuqLogo";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";

const demoAccounts: Array<{ role: DemoRole; label: string; desc: string; icon: string }> = [
  { role: "student", label: "طالب", desc: "يتفرج على الكورسات، يشتري، ويتعلم", icon: "🎓" },
  { role: "teacher", label: "مدرس", desc: "يدير كورساته ودروسه وأرباحه", icon: "👨‍🏫" },
  { role: "admin", label: "إدارة", desc: "يراجع الإيصالات والكورسات والمدرسين", icon: "🛡️" },
];

const LOGIN_FEATURES = [
  "كورساتك في مكان واحد",
  "مشاهدة في أي وقت ومن أي جهاز",
  "متابعة تقدمك في الدروس",
];

export default function LoginClient({ initialNext }: { initialNext: string | null }) {
  const router = useRouter();
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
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
  const forgotHref = initialNext
    ? `/forgot-password?next=${encodeURIComponent(initialNext)}`
    : "/forgot-password";
  const isCheckoutIntent = Boolean(initialNext?.startsWith("/checkout/"));

  return (
    <div className="bg-uf-canvas">
      <div className="mx-auto grid max-w-6xl items-stretch gap-8 px-4 py-10 sm:px-6 md:grid-cols-2 md:py-16 lg:gap-10">
        {/* Welcome navy panel */}
        <div className="uf-enter uf-band uf-grid-overlay relative hidden flex-col justify-between overflow-hidden rounded-uf-2xl p-8 text-white shadow-uf-lg md:flex lg:p-10">
          <span
            aria-hidden="true"
            className="uf-orb-drift absolute -top-16 end-0 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(36,106,253,0.42),transparent_70%)] blur-2xl"
          />
          <span
            aria-hidden="true"
            className="uf-orb-drift absolute -bottom-20 start-0 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(94,221,210,0.28),transparent_70%)] blur-2xl"
            style={{ animationDelay: "-4s" }}
          />
          <div className="relative">
            <div className="mb-6 flex items-center gap-2.5">
              <UfuqLogo size="md" />
              <span className="flex flex-col leading-none">
                <span className="text-xl font-extrabold text-white">أُفُق</span>
                <span className="mt-0.5 text-[11px] font-semibold text-[#a9b8d0]">
                  Ufuq Education
                </span>
              </span>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] py-1.5 pe-4 ps-1.5 text-xs font-bold text-[#cbd8ef]">
              <span
                aria-hidden="true"
                className="grid h-6 w-6 place-items-center rounded-full bg-uf-gold/20 text-uf-gold"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5"
                >
                  <path d="M12 3l1.9 5.4L19 10.3l-5.1 1.9L12 17.6l-1.9-5.4L5 10.3l5.1-1.9L12 3Z" />
                </svg>
              </span>
              أهلاً بيك تاني
            </span>
            <h1 className="mt-5 text-[clamp(2rem,3.4vw,2.8rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
              كمّل رحلتك
              <br />
              في <span className="uf-gradient-text">أُفُق</span>
            </h1>
            <p className="mt-4 max-w-md text-[15px] font-medium leading-[1.95] text-[#a9b8d0]">
              {isCheckoutIntent
                ? "سجّل دخولك أو اعمل حساب طالب جديد، وهنرجّعك مباشرة لإتمام شراء الكورس."
                : "سجّل دخولك عشان تفتح كورساتك، تتابع تقدمك، وتكمل من حيث وقفت."}
            </p>
          </div>
          <ul className="relative mt-8 space-y-3">
            {LOGIN_FEATURES.map((t) => (
              <li key={t} className="flex items-center gap-3 text-sm font-semibold text-[#d6e1f3]">
                <span
                  aria-hidden="true"
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-uf-teal/20 text-[#8df2e3]"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5"
                  >
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        {/* Form card */}
        <div className="uf-enter uf-enter-delay-1 rounded-uf-2xl border border-uf-border bg-uf-surface p-6 shadow-uf-lg sm:p-8">
          <div
            aria-hidden="true"
            className="mb-5 h-1 w-14 rounded-full bg-[linear-gradient(90deg,#246afd,#5eddd2,#f2b84b)]"
          />
          <div className="mb-4 flex items-center gap-2.5 md:hidden">
            <UfuqLogo size="sm" />
            <span className="text-lg font-extrabold text-uf-ink">أُفُق</span>
          </div>
          <h2 className="text-[26px] font-extrabold leading-tight text-uf-ink">تسجيل الدخول</h2>
          <p className="mt-1.5 text-sm font-medium text-uf-ink-2">
            {isCheckoutIntent
              ? "سجّل دخولك وهنكمل معاك صفحة الشراء مباشرة."
              : "ادخل على حسابك في أُفُق"}
          </p>

          {configured ? (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="login-identifier"
                  className="mb-1.5 block text-[13px] font-bold text-uf-ink"
                >
                  {whatsappEnabled ? "البريد الإلكتروني أو رقم الموبايل" : "البريد الإلكتروني"}
                </label>
                <Input
                  id="login-identifier"
                  type={whatsappEnabled ? "text" : "email"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    whatsappEnabled ? "you@example.com أو 01012345678" : "you@example.com"
                  }
                  dir="ltr"
                  autoComplete="username"
                  required
                  invalid={Boolean(error && !email.trim())}
                />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-password"
                    className="block text-[13px] font-bold text-uf-ink"
                  >
                    كلمة المرور
                  </label>
                  <Link
                    href={forgotHref}
                    className="rounded text-xs font-bold text-uf-brand-ink hover:underline"
                  >
                    نسيت كلمة المرور؟
                  </Link>
                </div>
                <Input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  autoComplete="current-password"
                  required
                  invalid={Boolean(error && !password)}
                />
              </div>

              {error && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="rounded-uf-lg border border-uf-danger/20 bg-uf-danger-soft px-4 py-3 text-sm font-semibold leading-relaxed text-uf-danger"
                >
                  {error}
                  {error.includes("تفعّل حسابك") && (
                    <Link
                      href={buildAuthUrl("/verify-email", {
                        target: email.trim(),
                        channel:
                          whatsappEnabled && !email.trim().includes("@") ? "whatsapp" : "email",
                        kind: whatsappEnabled && !email.trim().includes("@") ? "phone" : "email",
                        next: initialNext,
                      })}
                      className="mt-2 block text-xs font-extrabold text-uf-brand-ink underline underline-offset-4"
                    >
                      اكتب كود التفعيل ←
                    </Link>
                  )}
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                fullWidth
                loading={pending}
                disabled={pending}
                className="mt-1 min-h-[48px]"
              >
                {pending ? "جاري الدخول..." : "دخول"}
              </Button>
            </form>
          ) : (
            <div className="mt-6 space-y-4">
              <p className="rounded-uf-lg border border-uf-warning/25 bg-uf-warning-soft px-4 py-3 text-xs font-semibold leading-[1.8] text-uf-warning">
                🧪 الوضع التجريبي شغال (Supabase لسه مش مربوط). اختار حساب تجريبي عشان تدخل على
                المنصة:
              </p>
              <div className="space-y-2.5">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    disabled={pending}
                    onClick={() => demoLogin(acc.role)}
                    className="flex min-h-[60px] w-full items-center gap-3.5 rounded-uf-lg border border-uf-border bg-uf-canvas px-4 py-3.5 text-start transition-[border-color,background-color,box-shadow] duration-200 hover:border-uf-brand hover:bg-uf-brand-soft hover:shadow-uf-xs disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span
                      aria-hidden="true"
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-[13px] border border-uf-border bg-uf-surface text-2xl shadow-uf-xs"
                    >
                      {acc.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-extrabold text-uf-ink">
                        دخول كـ {acc.label}
                      </span>
                      <span className="mt-0.5 block text-xs font-semibold leading-relaxed text-uf-ink-2">
                        {acc.desc}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-sm font-bold text-uf-brand-ink">
                      ←
                    </span>
                  </button>
                ))}
              </div>
              {error && (
                <p
                  role="alert"
                  aria-live="polite"
                  className="rounded-uf-lg border border-uf-danger/20 bg-uf-danger-soft px-4 py-3 text-sm font-semibold leading-relaxed text-uf-danger"
                >
                  {error}
                </p>
              )}
            </div>
          )}

          <p className="mt-6 border-t border-uf-border pt-5 text-center text-sm font-medium text-uf-ink-2">
            معندكش حساب؟{" "}
            <Link href={registerHref} className="font-bold text-uf-brand-ink hover:underline">
              اعمل حساب جديد
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
