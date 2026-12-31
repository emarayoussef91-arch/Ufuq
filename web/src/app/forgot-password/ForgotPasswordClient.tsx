"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { requestPasswordResetAction } from "@/app/actions/auth";
import { buildAuthUrl } from "@/lib/utils/safe-redirect";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";

export default function ForgotPasswordClient({ initialNext }: { initialNext: string | null }) {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();

  const loginHref = buildAuthUrl("/login", { next: initialNext });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!email.trim()) {
      setError("اكتب بريدك الإلكتروني الأول");
      return;
    }
    startTransition(async () => {
      const res = await requestPasswordResetAction(email);
      if (!res.ok) {
        setError(res.error ?? "تعذر إرسال اللينك");
        return;
      }
      setSent(true);
    });
  }

  return (
    <div className="bg-uf-canvas">
      <div aria-hidden="true" className="uf-band uf-grid-overlay relative h-36 overflow-hidden" />
      <div className="relative mx-auto -mt-28 max-w-md px-4 pb-14">
        <div className="rounded-uf-2xl border border-uf-border bg-uf-surface p-6 shadow-uf-lg sm:p-8">
          <div
            aria-hidden="true"
            className="mb-4 grid h-12 w-12 place-items-center rounded-uf-lg bg-uf-brand-soft text-uf-brand-ink"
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
              <circle cx="8" cy="15" r="4" />
              <path d="m10.8 12.2 8.2-8.2M16 7l2.5 2.5M18.5 4.5 21 7" />
            </svg>
          </div>
          <h1 className="text-[26px] font-extrabold leading-tight text-uf-ink">
            نسيت كلمة المرور؟
          </h1>
          <p className="mt-1.5 text-sm font-medium leading-[1.85] text-uf-ink-2">
            اكتب بريدك الإلكتروني وهنبعتلك لينك تعيّن بيه كلمة مرور جديدة.
          </p>

          {sent ? (
            <div role="status" aria-live="polite" className="mt-6 space-y-4">
              <p className="rounded-uf-lg border border-uf-success/25 bg-uf-success-soft px-4 py-3 text-sm font-semibold leading-[1.85] text-uf-success">
                ✅ لو الإيميل ده مسجل عندنا، هتلاقي رسالة فيها لينك إعادة تعيين كلمة المرور.
                <br />
                شوف صندوق الوارد (أو الـ Spam) واضغط على اللينك.
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="text-sm font-bold text-uf-brand-ink hover:underline"
              >
                إرسال لبريد تاني
              </button>
            </div>
          ) : configured ? (
            <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="forgot-email"
                  className="mb-1.5 block text-[13px] font-bold text-uf-ink"
                >
                  البريد الإلكتروني
                </label>
                <Input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  dir="ltr"
                  autoComplete="email"
                  required
                  invalid={Boolean(error && !email.trim())}
                />
              </div>
              {error && (
                <p
                  role="alert"
                  aria-live="polite"
                  className="rounded-uf-lg border border-uf-danger/20 bg-uf-danger-soft px-4 py-2.5 text-sm font-semibold text-uf-danger"
                >
                  {error}
                </p>
              )}
              <Button
                type="submit"
                size="lg"
                fullWidth
                loading={pending}
                disabled={pending}
                className="min-h-[48px]"
              >
                {pending ? "جاري الإرسال..." : "ابعتلي لينك إعادة التعيين"}
              </Button>
            </form>
          ) : (
            <p className="mt-6 rounded-uf-lg border border-uf-warning/25 bg-uf-warning-soft px-4 py-3 text-xs font-semibold leading-[1.8] text-uf-warning">
              الوضع التجريبي شغال — استعادة كلمة المرور بتتفعّل بعد ربط Supabase.
            </p>
          )}

          <p className="mt-6 border-t border-uf-border pt-5 text-center text-sm font-medium text-uf-ink-2">
            فاكرها؟{" "}
            <Link href={loginHref} className="font-bold text-uf-brand-ink hover:underline">
              رجوع لتسجيل الدخول
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
