"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signUpAction } from "@/app/actions/auth";
import { roleHome } from "@/lib/demo-auth";
import { normalizeEgyptPhone } from "@/lib/phone";
import { WHATSAPP_OTP_ENABLED } from "@/lib/whatsapp-config";
import UfuqLogo from "@/components/UfuqLogo";
import {
  buildAuthUrl,
  resolvePostAuthDestination,
  type AuthRoleOption,
} from "@/lib/safe-redirect";

type Identifier = "email" | "phone";
type Channel = "email" | "whatsapp";

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100";

export default function RegisterClient({
  initialRole,
  initialNext,
}: {
  initialRole: AuthRoleOption;
  initialNext: string | null;
}) {
  const router = useRouter();
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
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
    router.replace(buildAuthUrl("/register", { role: nextRole, next: initialNext }), { scroll: false });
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
    if ((!whatsappEnabled || identifier === "email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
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
    const effectiveChannel: Channel = !whatsappEnabled ? "email" : identifier === "phone" ? "whatsapp" : channel;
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
        const target = res.verifyTarget ?? (identifier === "email" ? email.trim().toLowerCase() : phone.trim());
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
        setVerifyLabel(ch === "whatsapp" ? "اكتب كود التفعيل اللي وصلك على واتساب ←" : "اكتب كود التفعيل اللي وصلك على الإيميل ←");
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

  const effectiveChannel: Channel = !whatsappEnabled ? "email" : identifier === "phone" ? "whatsapp" : channel;
  const loginHref = buildAuthUrl("/login", { next: initialNext });
  const isCheckoutIntent = Boolean(initialNext?.startsWith("/checkout/"));

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8 dark:shadow-none">
        <div className="text-center">
          <UfuqLogo size="lg" className="mx-auto" />
          <h1 className="mt-3 text-2xl font-black text-slate-900">
            {role === "teacher" ? "سجّل كمدرس في أُفُق" : "اعمل حساب طالب في أُفُق"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isCheckoutIntent && role === "student"
              ? "بعد إنشاء الحساب وتفعيله، هنرجّعك مباشرة لإتمام شراء الكورس."
              : "اختار نوع حسابك وابدأ في دقيقة"}
          </p>
        </div>

        <div role="group" aria-label="اختيار نوع الحساب" className="mt-6 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
          <button
            type="button"
            aria-pressed={role === "student"}
            onClick={() => selectRole("student")}
            className={`min-h-[44px] rounded-xl px-4 py-2.5 text-sm font-extrabold transition ${
              role === "student" ? "bg-white text-brand shadow" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span aria-hidden="true">🎓 </span>طالب
          </button>
          <button
            type="button"
            aria-pressed={role === "teacher"}
            onClick={() => selectRole("teacher")}
            className={`min-h-[44px] rounded-xl px-4 py-2.5 text-sm font-extrabold transition ${
              role === "teacher" ? "bg-white text-brand shadow" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span aria-hidden="true">👨‍🏫 </span>مدرس
          </button>
        </div>

        {role === "teacher" && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold leading-6 text-amber-900">
            حساب المدرس بيتفعّل بعد مراجعة وموافقة فريق أُفُق، وبعدها تقدر تضيف وترفع كورساتك مباشرة.
          </p>
        )}

        {role === "teacher" && isCheckoutIntent && (
          <p className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold leading-6 text-indigo-900">
            ملاحظة: شراء الكورسات متاح لحسابات الطلبة فقط. لو عايز تشتري الكورس اختار «طالب».
          </p>
        )}

        {!configured && (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-xs font-semibold leading-6 text-slate-600">
            🧪 الوضع التجريبي: إنشاء الحسابات الجديدة بيتفعّل بعد ربط Supabase. تقدر دلوقتي تجرّب المنصة من{" "}
            <Link href={loginHref} className="font-bold text-brand hover:underline">
              صفحة الدخول
            </Link>{" "}
            بحساب تجريبي جاهز.
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <label htmlFor="reg-fullname" className="mb-1.5 block text-sm font-bold text-slate-700">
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
              <span className="mb-1.5 block text-sm font-bold text-slate-700">هتسجّل بإيه؟</span>
              <div role="group" aria-label="طريقة التسجيل" className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
                <button
                  type="button"
                  aria-pressed={identifier === "email"}
                  onClick={() => chooseIdentifier("email")}
                  className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                    identifier === "email" ? "bg-white text-brand shadow" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span aria-hidden="true">📧 </span>البريد الإلكتروني
                </button>
                <button
                  type="button"
                  aria-pressed={identifier === "phone"}
                  onClick={() => chooseIdentifier("phone")}
                  className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                    identifier === "phone" ? "bg-white text-brand shadow" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span aria-hidden="true">📱 </span>رقم الموبايل
                </button>
              </div>
            </div>
          )}

          {(!whatsappEnabled || identifier === "email") && (
            <div>
              <label htmlFor="reg-email" className="mb-1.5 block text-sm font-bold text-slate-700">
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
            <label htmlFor="reg-phone" className="mb-1.5 block text-sm font-bold text-slate-700">
              {whatsappEnabled && identifier === "phone" ? "رقم الموبايل (واتساب) *" : "رقم الموبايل (اختياري)"}
              {whatsappEnabled && identifier === "email" && effectiveChannel === "email" && (
                <span className="mr-1 text-xs font-semibold text-slate-500">(مطلوب لو عايز الكود على واتساب)</span>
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
              required={whatsappEnabled && (identifier === "phone" || effectiveChannel === "whatsapp")}
              className={inputCls}
            />
          </div>

          {whatsappEnabled ? (
            <div>
              <span className="mb-1.5 block text-sm font-bold text-slate-700">كود التفعيل يوصلك فين؟</span>
              <div role="group" aria-label="قناة إرسال كود التفعيل" className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
                <button
                  type="button"
                  disabled={identifier === "phone"}
                  aria-pressed={effectiveChannel === "email"}
                  onClick={() => setChannel("email")}
                  className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm ${
                    effectiveChannel === "email" ? "bg-white text-brand shadow" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span aria-hidden="true">📧 </span>على الإيميل
                </button>
                <button
                  type="button"
                  aria-pressed={effectiveChannel === "whatsapp"}
                  onClick={() => setChannel("whatsapp")}
                  className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                    effectiveChannel === "whatsapp" ? "bg-white text-brand shadow" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span aria-hidden="true">💬 </span>على واتساب
                </button>
              </div>
              <p className="mt-1.5 text-xs font-semibold leading-5 text-slate-600">
                {identifier === "phone"
                  ? "لو سجّلت برقم الموبايل، كود التفعيل هيوصلك رسالة واتساب من أُفُق."
                  : effectiveChannel === "whatsapp"
                    ? "هيبعتلك رسالة واتساب فيها كود من 6 أرقام — اتأكد إن رقم الموبايل مكتوب صح وفيه واتساب."
                    : "هيبعتلك كود من 6 أرقام على بريدك الإلكتروني (شوف مجلد Spam لو مش لاقيه)."}
              </p>
            </div>
          ) : (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold leading-6 text-slate-600">
              📧 كود التفعيل هيوصلك على بريدك الإلكتروني (شوف مجلد Spam لو مش لاقيه).
            </p>
          )}

          {role === "student" && (
            <div>
              <label htmlFor="reg-guardian-phone" className="mb-1.5 block text-sm font-bold text-slate-700">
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
              <p className="mt-1.5 text-xs font-semibold leading-5 text-slate-600">
                بنستخدمه للمتابعة والتواصل مع ولي الأمر بخصوص دراسة الطالب.
              </p>
            </div>
          )}

          <div>
            <label htmlFor="reg-password" className="mb-1.5 block text-sm font-bold text-slate-700">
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
            <p role="alert" aria-live="polite" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">
              {error}
            </p>
          )}
          {success && (
            <p role="status" aria-live="polite" className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold leading-7 text-emerald-800">
              {success}
            </p>
          )}
          {verifyHref && (
            <Link
              href={verifyHref}
              className="block w-full rounded-xl bg-emerald-700 px-6 py-3.5 text-center text-sm font-extrabold text-white shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-800"
            >
              {verifyLabel || "اكتب كود التفعيل ←"}
            </Link>
          )}

          <button
            type="submit"
            disabled={pending}
            className="min-h-[48px] w-full rounded-xl bg-brand px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-brand-dark disabled:opacity-60"
          >
            {pending ? "جاري إنشاء الحساب..." : role === "teacher" ? "إنشاء حساب مدرس" : "إنشاء حساب طالب"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          عندك حساب بالفعل؟{" "}
          <Link href={loginHref} className="font-bold text-brand hover:underline">
            سجّل دخولك
          </Link>
        </p>
      </div>
    </div>
  );
}
