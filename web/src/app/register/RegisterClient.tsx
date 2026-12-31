"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signUpAction } from "@/app/actions/auth";
import { roleHome } from "@/lib/demo/demo-auth";
import { normalizeEgyptPhone } from "@/lib/utils/phone";
import { WHATSAPP_OTP_ENABLED } from "@/lib/utils/whatsapp-config";
import UfuqLogo from "@/components/layout/UfuqLogo";
import Button, { buttonClasses } from "@/components/ui/Button";
import { controlBase } from "@/components/ui/Field";
import {
  buildAuthUrl,
  resolvePostAuthDestination,
  type AuthRoleOption,
} from "@/lib/utils/safe-redirect";

type Identifier = "email" | "phone";
type Channel = "email" | "whatsapp";

const inputCls = `${controlBase} h-11`;
const labelCls = "mb-1.5 block text-[13px] font-bold text-uf-ink";
const hintCls = "mt-1.5 text-xs font-semibold leading-[1.7] text-uf-ink-3";
const segmentCls =
  "grid grid-cols-2 gap-1.5 rounded-uf-lg border border-uf-border bg-uf-surface-muted p-1.5";
const segmentActiveCls = "bg-uf-surface text-uf-brand-ink shadow-uf-xs";
const segmentIdleCls = "text-uf-ink-2 hover:text-uf-ink";

export default function RegisterClient({
  initialRole,
  initialNext,
}: {
  initialRole: AuthRoleOption;
  initialNext: string | null;
}) {
  const router = useRouter();
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  // مؤقتًا: التسجيل وكود التفعيل بالإيميل فقط (الواتساب مقفول لحد ما مزوّده يتظبط)
  const whatsappEnabled = WHATSAPP_OTP_ENABLED;
  const [role, setRole] = useState<AuthRoleOption>(initialRole);
  const [identifier, setIdentifier] = useState<Identifier>("email");
  const [channel, setChannel] = useState<Channel>("email");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [verifyHref, setVerifyHref] = useState("");
  const [verifyLabel, setVerifyLabel] = useState("");
  const [pending, startTransition] = useTransition();

  function selectRole(nextRole: AuthRoleOption) {
    setRole(nextRole);
    setError("");
    if (nextRole === "teacher") {
      setGuardianPhone("");
    }
    router.replace(buildAuthUrl("/register", { role: nextRole, next: initialNext }), {
      scroll: false,
    });
  }

  function chooseIdentifier(next: Identifier) {
    setIdentifier(next);
    if (whatsappEnabled && next === "phone") setChannel("whatsapp");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setVerifyHref("");
    if (!configured) {
      setError("التسجيل الحقيقي محتاج Supabase — سجّل دخولك مؤقتًا من صفحة الدخول بحساب تجريبي.");
      return;
    }
    if (!fullName.trim()) {
      setError("اكتب اسمك الكامل");
      return;
    }
    if (
      (!whatsappEnabled || identifier === "email") &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      setError("اكتب بريد إلكتروني صحيح");
      return;
    }
    if (phone.trim() && !normalizeEgyptPhone(phone)) {
      setError("رقم الموبايل مش صحيح — اكتبه بصيغة 01xxxxxxxxx");
      return;
    }
    if (whatsappEnabled && identifier === "phone" && !phone.trim()) {
      setError("اكتب رقم الموبايل بتاعك");
      return;
    }
    const effectiveChannel: Channel = !whatsappEnabled
      ? "email"
      : identifier === "phone"
        ? "whatsapp"
        : channel;
    if (whatsappEnabled && effectiveChannel === "whatsapp" && !phone.trim()) {
      setError("عشان يوصلك الكود على واتساب اكتب رقم الموبايل الأول");
      return;
    }
    if (role === "student") {
      if (!guardianPhone.trim()) {
        setError("اكتب رقم موبايل ولي الأمر");
        return;
      }
      if (!normalizeEgyptPhone(guardianPhone)) {
        setError("رقم ولي الأمر مش صحيح — اكتبه بصيغة 01xxxxxxxxx");
        return;
      }
    }
    if (!password) {
      setError("اكتب كلمة المرور");
      return;
    }

    startTransition(async () => {
      const res = await signUpAction({
        fullName,
        role,
        password,
        identifier: whatsappEnabled ? identifier : "email",
        email: whatsappEnabled && identifier === "phone" ? undefined : email,
        phone,
        guardianPhone: role === "student" ? guardianPhone : undefined,
        codeChannel: effectiveChannel,
        next: initialNext ?? undefined,
      });
      if (!res.ok) {
        setError(res.error ?? "تعذر إنشاء الحساب");
        return;
      }
      if (res.needsConfirm) {
        const target =
          res.verifyTarget ?? (identifier === "email" ? email.trim().toLowerCase() : phone.trim());
        const ch = res.verifyChannel ?? effectiveChannel;
        const kind = res.verifyKind ?? identifier;
        setVerifyHref(
          buildAuthUrl("/verify-email", {
            target,
            channel: ch,
            kind,
            next: initialNext,
          }),
        );
        setVerifyLabel(
          ch === "whatsapp"
            ? "اكتب كود التفعيل اللي وصلك على واتساب ←"
            : "اكتب كود التفعيل اللي وصلك على الإيميل ←",
        );
        setSuccess(
          ch === "whatsapp"
            ? `تم إنشاء حسابك ✅ — بعتنالك كود تفعيل من 6 أرقام على واتساب رقم ${phone.trim()}.`
            : "تم إنشاء حسابك ✅ — بعتنالك كود تفعيل من 6 أرقام على بريدك (لو مش لاقيه بص في Spam).",
        );
        return;
      }
      const actualRole = res.role ?? role;
      const destination = resolvePostAuthDestination(actualRole, initialNext, roleHome(actualRole));
      router.push(destination);
      router.refresh();
    });
  }

  const effectiveChannel: Channel = !whatsappEnabled
    ? "email"
    : identifier === "phone"
      ? "whatsapp"
      : channel;
  const loginHref = buildAuthUrl("/login", { next: initialNext });
  const isCheckoutIntent = Boolean(initialNext?.startsWith("/checkout/"));

  return (
    <div className="bg-uf-canvas">
      {/* Decorative navy band behind the top of the card */}
      <div aria-hidden="true" className="uf-band uf-grid-overlay relative h-44 overflow-hidden">
        <span className="uf-orb-drift absolute -top-12 start-[18%] h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(36,106,253,0.45),transparent_70%)] blur-2xl" />
        <span
          className="uf-orb-drift absolute -bottom-10 end-[18%] h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(94,221,210,0.32),transparent_70%)] blur-2xl"
          style={{ animationDelay: "-3.5s" }}
        />
      </div>
      <div className="relative mx-auto -mt-36 max-w-lg px-4 pb-14">
        <div className="uf-enter rounded-uf-2xl border border-uf-border bg-uf-surface p-6 shadow-uf-lg sm:p-8">
          <div className="text-center">
            <div
              aria-hidden="true"
              className="mx-auto mb-4 h-1 w-14 rounded-full bg-[linear-gradient(90deg,#246afd,#5eddd2,#f2b84b)]"
            />
            <UfuqLogo size="lg" className="mx-auto" />
            <h1 className="mt-3.5 text-[26px] font-extrabold leading-[1.35] text-uf-ink">
              {role === "teacher" ? "سجّل كمدرس في أُفُق" : "اعمل حساب طالب في أُفُق"}
            </h1>
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-uf-ink-2">
              {isCheckoutIntent && role === "student"
                ? "بعد إنشاء الحساب وتفعيله، هنرجّعك مباشرة لإتمام شراء الكورس."
                : "اختار نوع حسابك وابدأ في دقيقة"}
            </p>
          </div>

          <div role="group" aria-label="اختيار نوع الحساب" className={`mt-6 ${segmentCls}`}>
            <button
              type="button"
              aria-pressed={role === "student"}
              onClick={() => selectRole("student")}
              className={`min-h-[44px] rounded-[11px] px-4 py-2.5 text-sm font-extrabold transition-[background-color,color,box-shadow] duration-200 ${
                role === "student" ? segmentActiveCls : segmentIdleCls
              }`}
            >
              <span aria-hidden="true">🎓 </span>طالب
            </button>
            <button
              type="button"
              aria-pressed={role === "teacher"}
              onClick={() => selectRole("teacher")}
              className={`min-h-[44px] rounded-[11px] px-4 py-2.5 text-sm font-extrabold transition-[background-color,color,box-shadow] duration-200 ${
                role === "teacher" ? segmentActiveCls : segmentIdleCls
              }`}
            >
              <span aria-hidden="true">👨‍🏫 </span>مدرس
            </button>
          </div>

          {role === "teacher" && (
            <p className="mt-3 rounded-uf-lg border border-uf-warning/25 bg-uf-warning-soft px-4 py-2.5 text-xs font-semibold leading-[1.8] text-uf-warning">
              حساب المدرس بيتفعّل بعد مراجعة وموافقة فريق أُفُق، وبعدها تقدر تضيف وترفع كورساتك مباشرة.
            </p>
          )}

          {role === "teacher" && isCheckoutIntent && (
            <p className="mt-3 rounded-uf-lg border border-uf-brand/20 bg-uf-brand-soft px-4 py-2.5 text-xs font-semibold leading-[1.8] text-uf-brand-ink">
              ملاحظة: شراء الكورسات متاح لحسابات الطلبة فقط. لو عايز تشتري الكورس اختار «طالب».
            </p>
          )}

          {!configured && (
            <p className="mt-4 rounded-uf-lg border border-uf-border bg-uf-canvas px-4 py-3 text-xs font-semibold leading-[1.8] text-uf-ink-2">
              🧪 الوضع التجريبي: إنشاء الحسابات الجديدة بيتفعّل بعد ربط Supabase. تقدر دلوقتي تجرّب
              المنصة من{" "}
              <Link href={loginHref} className="font-bold text-uf-brand-ink hover:underline">
                صفحة الدخول
              </Link>{" "}
              بحساب تجريبي جاهز.
            </p>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label htmlFor="reg-fullname" className={labelCls}>
                الاسم الكامل *
              </label>
              <input
                id="reg-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={role === "teacher" ? "مثال: أ. محمد أحمد" : "مثال: يوسف محمد"}
                autoComplete="name"
                required
                className={inputCls}
              />
            </div>

            {whatsappEnabled && (
              <div>
                <span className={labelCls}>هتسجّل بإيه؟</span>
                <div role="group" aria-label="طريقة التسجيل" className={segmentCls}>
                  <button
                    type="button"
                    aria-pressed={identifier === "email"}
                    onClick={() => chooseIdentifier("email")}
                    className={`min-h-[42px] rounded-[10px] px-3 py-2 text-xs font-extrabold transition-[background-color,color,box-shadow] duration-200 sm:text-sm ${
                      identifier === "email" ? segmentActiveCls : segmentIdleCls
                    }`}
                  >
                    <span aria-hidden="true">📧 </span>البريد الإلكتروني
                  </button>
                  <button
                    type="button"
                    aria-pressed={identifier === "phone"}
                    onClick={() => chooseIdentifier("phone")}
                    className={`min-h-[42px] rounded-[10px] px-3 py-2 text-xs font-extrabold transition-[background-color,color,box-shadow] duration-200 sm:text-sm ${
                      identifier === "phone" ? segmentActiveCls : segmentIdleCls
                    }`}
                  >
                    <span aria-hidden="true">📱 </span>رقم الموبايل
                  </button>
                </div>
              </div>
            )}

            {(!whatsappEnabled || identifier === "email") && (
              <div>
                <label htmlFor="reg-email" className={labelCls}>
                  البريد الإلكتروني *
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  dir="ltr"
                  autoComplete="email"
                  required
                  className={inputCls}
                />
              </div>
            )}

            <div>
              <label htmlFor="reg-phone" className={labelCls}>
                {whatsappEnabled && identifier === "phone"
                  ? "رقم الموبايل (واتساب) *"
                  : "رقم الموبايل (اختياري)"}
                {whatsappEnabled && identifier === "email" && effectiveChannel === "email" && (
                  <span className="ms-1 text-xs font-semibold text-uf-ink-3">
                    (مطلوب لو عايز الكود على واتساب)
                  </span>
                )}
              </label>
              <input
                id="reg-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01xxxxxxxxx"
                dir="ltr"
                autoComplete="tel"
                required={
                  whatsappEnabled && (identifier === "phone" || effectiveChannel === "whatsapp")
                }
                className={inputCls}
              />
            </div>

            {whatsappEnabled ? (
              <div>
                <span className={labelCls}>كود التفعيل يوصلك فين؟</span>
                <div role="group" aria-label="قناة إرسال كود التفعيل" className={segmentCls}>
                  <button
                    type="button"
                    disabled={identifier === "phone"}
                    aria-pressed={effectiveChannel === "email"}
                    onClick={() => setChannel("email")}
                    className={`min-h-[42px] rounded-[10px] px-3 py-2 text-xs font-extrabold transition-[background-color,color,box-shadow] duration-200 disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm ${
                      effectiveChannel === "email" ? segmentActiveCls : segmentIdleCls
                    }`}
                  >
                    <span aria-hidden="true">📧 </span>على الإيميل
                  </button>
                  <button
                    type="button"
                    aria-pressed={effectiveChannel === "whatsapp"}
                    onClick={() => setChannel("whatsapp")}
                    className={`min-h-[42px] rounded-[10px] px-3 py-2 text-xs font-extrabold transition-[background-color,color,box-shadow] duration-200 sm:text-sm ${
                      effectiveChannel === "whatsapp" ? segmentActiveCls : segmentIdleCls
                    }`}
                  >
                    <span aria-hidden="true">💬 </span>على واتساب
                  </button>
                </div>
                <p className={hintCls}>
                  {identifier === "phone"
                    ? "لو سجّلت برقم الموبايل، كود التفعيل هيوصلك رسالة واتساب من أُفُق."
                    : effectiveChannel === "whatsapp"
                      ? "هيبعتلك رسالة واتساب فيها كود من 6 أرقام — اتأكد إن رقم الموبايل مكتوب صح وفيه واتساب."
                      : "هيبعتلك كود من 6 أرقام على بريدك الإلكتروني (شوف مجلد Spam لو مش لاقيه)."}
                </p>
              </div>
            ) : (
              <p className="rounded-uf-lg border border-uf-border bg-uf-surface-muted px-4 py-3 text-xs font-semibold leading-[1.8] text-uf-ink-2">
                📧 كود التفعيل هيوصلك على بريدك الإلكتروني (شوف مجلد Spam لو مش لاقيه).
              </p>
            )}

            {role === "student" && (
              <div>
                <label htmlFor="reg-guardian-phone" className={labelCls}>
                  رقم موبايل ولي الأمر *
                </label>
                <input
                  id="reg-guardian-phone"
                  type="tel"
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  placeholder="01xxxxxxxxx"
                  dir="ltr"
                  required
                  className={inputCls}
                />
                <p className={hintCls}>
                  بنستخدمه للمتابعة والتواصل مع ولي الأمر بخصوص دراسة الطالب.
                </p>
              </div>
            )}

            <div>
              <label htmlFor="reg-password" className={labelCls}>
                كلمة المرور *
              </label>
              <input
                id="reg-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="اكتب كلمة المرور"
                dir="ltr"
                autoComplete="new-password"
                required
                className={inputCls}
              />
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
            {success && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-uf-lg border border-uf-success/25 bg-uf-success-soft px-4 py-3 text-sm font-semibold leading-[1.8] text-uf-success"
              >
                {success}
              </p>
            )}
            {verifyHref && (
              <Link
                href={verifyHref}
                className={`${buttonClasses({ variant: "teal", size: "lg", fullWidth: true })} min-h-[48px]`}
              >
                {verifyLabel || "اكتب كود التفعيل ←"}
              </Link>
            )}

            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={pending}
              disabled={pending}
              className="min-h-[48px]"
            >
              {pending
                ? "جاري إنشاء الحساب..."
                : role === "teacher"
                  ? "إنشاء حساب مدرس"
                  : "إنشاء حساب طالب"}
            </Button>
          </form>

          <p className="mt-6 border-t border-uf-border pt-5 text-center text-sm font-medium text-uf-ink-2">
            عندك حساب بالفعل؟{" "}
            <Link href={loginHref} className="font-bold text-uf-brand-ink hover:underline">
              سجّل دخولك
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
