"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  resendCustomCodeAction,
  resendVerificationCodeAction,
  verifyCustomCodeAction,
  verifyEmailCodeAction,
} from "@/app/actions/auth";
import { roleHome } from "@/lib/demo-auth";
import { buildAuthUrl, resolvePostAuthDestination } from "@/lib/safe-redirect";
import { WHATSAPP_OTP_ENABLED } from "@/lib/whatsapp-config";

type Channel = "email" | "whatsapp";

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100";

export default function VerifyEmailClient({
  initialTarget,
  initialChannel,
  initialNext,
}: {
  initialTarget: string;
  initialChannel: Channel;
  initialNext: string | null;
}) {
  const router = useRouter();
  // مؤقتًا: كود التفعيل على الإيميل فقط (خيار واتساب مخفي لحد ما مزوّده يتظبط)
  const whatsappEnabled = WHATSAPP_OTP_ENABLED;
  const [target, setTarget] = useState(initialTarget);
  const [channel, setChannel] = useState<Channel>(whatsappEnabled ? initialChannel : "email");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, startTransition] = useTransition();

  const isPhoneTarget = channel === "whatsapp" && !target.trim().includes("@");
  const loginHref = buildAuthUrl("/login", { next: initialNext });

  function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!target.trim()) {
      setError(channel === "whatsapp" ? "اكتب رقم الموبايل اللي سجّلت بيه" : "اكتب البريد الإلكتروني اللي سجّلت بيه");
      return;
    }
    if (!/^\d{6}$/.test(code.replace(/\s+/g, ""))) {
      setError("كود التفعيل 6 أرقام — اكتبه كامل");
      return;
    }
    startTransition(async () => {
      const res = channel === "whatsapp" ? await verifyCustomCodeAction(target, code) : await verifyEmailCodeAction(target, code);
      if (!res.ok) {
        setError(res.error ?? "تعذر تفعيل الحساب");
        return;
      }
      setSuccess("تم تفعيل حسابك ✅ — جاري تحويلك...");
      const role = res.role ?? "student";
      if (res.needsLogin) {
        window.setTimeout(() => {
          router.push(loginHref);
          router.refresh();
        }, 1200);
        return;
      }
      const destination = resolvePostAuthDestination(role, initialNext, roleHome(role));
      router.push(destination);
      router.refresh();
    });
  }

  function handleResend() {
    setError("");
    setSuccess("");
    if (!target.trim()) {
      setError("اكتب الإيميل أو رقم الموبايل الأول عشان نبعتلك كود جديد");
      return;
    }
    startTransition(async () => {
      const res = channel === "whatsapp" ? await resendCustomCodeAction(target) : await resendVerificationCodeAction(target);
      if (!res.ok) {
        setError(res.error ?? "تعذر إرسال كود جديد");
        return;
      }
      setSuccess(
        channel === "whatsapp"
          ? "بعتنالك كود جديد على واتساب ✅"
          : "بعتنالك كود جديد على بريدك ✅ (شوف Spam لو مش لاقيه)",
      );
    });
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8 dark:shadow-none">
        <div className="text-center">
          <span aria-hidden="true" className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-2xl">
            {channel === "whatsapp" ? "💬" : "📬"}
          </span>
          <h1 className="mt-3 text-2xl font-black text-slate-900">
            {channel === "whatsapp" ? "تفعيل الحساب بكود واتساب" : "تفعيل الحساب بكود الإيميل"}
          </h1>
          <p className="mt-2 text-sm leading-7 text-slate-600">
            بعتنالك كود من <strong>6 أرقام</strong> {channel === "whatsapp" ? "على واتساب" : "على بريدك الإلكتروني"}. اكتبه هنا
            عشان نفعّل حسابك.
            {channel === "email" && (
              <>
                <br />
                لو مش لاقي الإيميل، شوف مجلد <strong>Spam / Junk</strong>.
              </>
            )}
          </p>
        </div>

        {whatsappEnabled && (
          <div role="group" aria-label="قناة استلام الكود" className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
            <button
              type="button"
              aria-pressed={channel === "email"}
              onClick={() => setChannel("email")}
              className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                channel === "email" ? "bg-white text-brand shadow" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span aria-hidden="true">📧 </span>الكود على الإيميل
            </button>
            <button
              type="button"
              aria-pressed={channel === "whatsapp"}
              onClick={() => setChannel("whatsapp")}
              className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                channel === "whatsapp" ? "bg-white text-brand shadow" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span aria-hidden="true">💬 </span>الكود على واتساب
            </button>
          </div>
        )}

        <form onSubmit={handleVerify} className="mt-5 space-y-4" noValidate>
          <div>
            <label htmlFor="verify-target" className="mb-1.5 block text-sm font-bold text-slate-700">
              {channel === "whatsapp" ? "رقم الموبايل (أو الإيميل لو الكود اتبعت على واتساب)" : "البريد الإلكتروني"}
            </label>
            <input
              id="verify-target"
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={channel === "whatsapp" ? "01xxxxxxxxx" : "you@example.com"}
              dir="ltr"
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="verify-code" className="mb-1.5 block text-sm font-bold text-slate-700">
              كود التفعيل (6 أرقام)
            </label>
            <input
              id="verify-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
              placeholder="123456"
              dir="ltr"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-2xl font-black tracking-[0.5em] text-slate-900 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
            />
          </div>

          {error && <p role="alert" aria-live="polite" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">{error}</p>}
          {success && <p role="status" aria-live="polite" className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">{success}</p>}

          <button
            type="submit"
            disabled={pending}
            className="min-h-[48px] w-full rounded-xl bg-brand px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-brand-dark disabled:opacity-60"
          >
            {pending ? "جاري التفعيل..." : "تفعيل الحساب"}
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={pending}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 px-6 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            إعادة إرسال الكود {channel === "whatsapp" ? "على واتساب" : "على الإيميل"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          فعّلت حسابك بالفعل؟{" "}
          <Link href={loginHref} className="font-bold text-brand hover:underline">
            سجّل دخولك
          </Link>
        </p>
        {isPhoneTarget && (
          <p className="mt-1 text-center text-xs font-semibold text-slate-500">
            لو الكود اتأخر، استنى دقيقة وتقدر تطلبه تاني.
          </p>
        )}
      </div>
    </div>
  );
}
