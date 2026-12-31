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
import { roleHome } from "@/lib/demo/demo-auth";
import { buildAuthUrl, resolvePostAuthDestination } from "@/lib/utils/safe-redirect";
import { WHATSAPP_OTP_ENABLED } from "@/lib/utils/whatsapp-config";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";

type Channel = "email" | "whatsapp";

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
      setError(
        channel === "whatsapp"
          ? "اكتب رقم الموبايل اللي سجّلت بيه"
          : "اكتب البريد الإلكتروني اللي سجّلت بيه",
      );
      return;
    }
    if (!/^\d{6}$/.test(code.replace(/\s+/g, ""))) {
      setError("كود التفعيل 6 أرقام — اكتبه كامل");
      return;
    }
    startTransition(async () => {
      const res =
        channel === "whatsapp"
          ? await verifyCustomCodeAction(target, code)
          : await verifyEmailCodeAction(target, code);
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
      const res =
        channel === "whatsapp"
          ? await resendCustomCodeAction(target)
          : await resendVerificationCodeAction(target);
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
    <div className="bg-uf-canvas">
      <div aria-hidden="true" className="uf-band uf-grid-overlay relative h-36 overflow-hidden" />
      <div className="relative mx-auto -mt-28 max-w-lg px-4 pb-14">
        <div className="rounded-uf-2xl border border-uf-border bg-uf-surface p-6 shadow-uf-lg sm:p-8">
          <div className="text-center">
            <span
              aria-hidden="true"
              className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-brand-soft text-uf-brand-ink"
            >
              {channel === "whatsapp" ? (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-7 w-7"
                >
                  <path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5Z" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-7 w-7"
                >
                  <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
                  <path d="m4 7.5 8 5.5 8-5.5" />
                </svg>
              )}
            </span>
            <h1 className="mt-3.5 text-[26px] font-extrabold leading-[1.35] text-uf-ink">
              {channel === "whatsapp" ? "تفعيل الحساب بكود واتساب" : "تفعيل الحساب بكود الإيميل"}
            </h1>
            <p className="mt-2 text-sm font-medium leading-[1.9] text-uf-ink-2">
              بعتنالك كود من <strong className="font-extrabold text-uf-ink">6 أرقام</strong>{" "}
              {channel === "whatsapp" ? "على واتساب" : "على بريدك الإلكتروني"}. اكتبه هنا عشان نفعّل
              حسابك.
              {channel === "email" && (
                <>
                  <br />
                  لو مش لاقي الإيميل، شوف مجلد{" "}
                  <strong className="font-extrabold text-uf-ink">Spam / Junk</strong>.
                </>
              )}
            </p>
          </div>

          {whatsappEnabled && (
            <div
              role="group"
              aria-label="قناة استلام الكود"
              className="mt-5 grid grid-cols-2 gap-1.5 rounded-uf-lg border border-uf-border bg-uf-surface-muted p-1.5"
            >
              <button
                type="button"
                aria-pressed={channel === "email"}
                onClick={() => setChannel("email")}
                className={`min-h-[42px] rounded-[11px] px-3 py-2 text-xs font-extrabold transition-[background-color,color,box-shadow] duration-200 sm:text-sm ${
                  channel === "email"
                    ? "bg-uf-surface text-uf-brand-ink shadow-uf-xs"
                    : "text-uf-ink-2 hover:text-uf-ink"
                }`}
              >
                <span aria-hidden="true">📧 </span>الكود على الإيميل
              </button>
              <button
                type="button"
                aria-pressed={channel === "whatsapp"}
                onClick={() => setChannel("whatsapp")}
                className={`min-h-[42px] rounded-[11px] px-3 py-2 text-xs font-extrabold transition-[background-color,color,box-shadow] duration-200 sm:text-sm ${
                  channel === "whatsapp"
                    ? "bg-uf-surface text-uf-brand-ink shadow-uf-xs"
                    : "text-uf-ink-2 hover:text-uf-ink"
                }`}
              >
                <span aria-hidden="true">💬 </span>الكود على واتساب
              </button>
            </div>
          )}

          <form onSubmit={handleVerify} className="mt-5 space-y-4" noValidate>
            <div>
              <label
                htmlFor="verify-target"
                className="mb-1.5 block text-[13px] font-bold text-uf-ink"
              >
                {channel === "whatsapp"
                  ? "رقم الموبايل (أو الإيميل لو الكود اتبعت على واتساب)"
                  : "البريد الإلكتروني"}
              </label>
              <Input
                id="verify-target"
                type="text"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder={channel === "whatsapp" ? "01xxxxxxxxx" : "you@example.com"}
                dir="ltr"
              />
            </div>

            <div>
              <label
                htmlFor="verify-code"
                className="mb-1.5 block text-[13px] font-bold text-uf-ink"
              >
                كود التفعيل (6 أرقام)
              </label>
              <Input
                id="verify-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
                placeholder="123456"
                dir="ltr"
                className="text-center text-2xl font-extrabold tracking-[0.5em]"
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
            {success && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-uf-lg border border-uf-success/25 bg-uf-success-soft px-4 py-2.5 text-sm font-semibold text-uf-success"
              >
                {success}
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
              {pending ? "جاري التفعيل..." : "تفعيل الحساب"}
            </Button>

            <button
              type="button"
              onClick={handleResend}
              disabled={pending}
              className="min-h-[46px] w-full rounded-[14px] border border-uf-border-strong bg-uf-surface px-6 py-3 text-sm font-bold text-uf-ink-2 transition-colors duration-200 hover:border-uf-brand hover:text-uf-brand-ink disabled:opacity-60"
            >
              إعادة إرسال الكود {channel === "whatsapp" ? "على واتساب" : "على الإيميل"}
            </button>
          </form>

          <p className="mt-6 border-t border-uf-border pt-5 text-center text-sm font-medium text-uf-ink-2">
            فعّلت حسابك بالفعل؟{" "}
            <Link href={loginHref} className="font-bold text-uf-brand-ink hover:underline">
              سجّل دخولك
            </Link>
          </p>
          {isPhoneTarget && (
            <p className="mt-1 text-center text-xs font-semibold text-uf-ink-3">
              لو الكود اتأخر، استنى دقيقة وتقدر تطلبه تاني.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
