"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { requestPasswordResetAction } from "@/app/actions/auth";
import { buildAuthUrl } from "@/lib/safe-redirect";

export default function ForgotPasswordClient({ initialNext }: { initialNext: string | null }) {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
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
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8 dark:shadow-none">
        <div aria-hidden="true" className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-2xl">🔑</div>
        <h1 className="text-2xl font-black text-slate-900">نسيت كلمة المرور؟</h1>
        <p className="mt-1.5 text-sm leading-7 text-slate-600">
          اكتب بريدك الإلكتروني وهنبعتلك لينك تعيّن بيه كلمة مرور جديدة.
        </p>

        {sent ? (
          <div role="status" aria-live="polite" className="mt-6 space-y-4">
            <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold leading-7 text-emerald-800">
              ✅ لو الإيميل ده مسجل عندنا، هتلاقي رسالة فيها لينك إعادة تعيين كلمة المرور.
              <br />
              شوف صندوق الوارد (أو الـ Spam) واضغط على اللينك.
            </p>
            <button
              type="button"
              onClick={() => setSent(false)}
              className="text-sm font-bold text-brand hover:underline"
            >
              إرسال لبريد تاني
            </button>
          </div>
        ) : configured ? (
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="forgot-email" className="mb-1.5 block text-sm font-bold text-slate-700">
                البريد الإلكتروني
              </label>
              <input
                id="forgot-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                dir="ltr"
                autoComplete="email"
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
              />
            </div>
            {error && <p role="alert" aria-live="polite" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{error}</p>}
            <button
              type="submit"
              disabled={pending}
              className="min-h-[48px] w-full rounded-xl bg-brand px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-brand-dark disabled:opacity-60"
            >
              {pending ? "جاري الإرسال..." : "ابعتلي لينك إعادة التعيين"}
            </button>
          </form>
        ) : (
          <p className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-xs font-semibold leading-6 text-amber-900">
            الوضع التجريبي شغال — استعادة كلمة المرور بتتفعّل بعد ربط Supabase.
          </p>
        )}

        <p className="mt-6 text-center text-sm text-slate-600">
          فاكرها؟{" "}
          <Link href={loginHref} className="font-bold text-brand hover:underline">
            رجوع لتسجيل الدخول
          </Link>
        </p>
      </div>
    </div>
  );
}
