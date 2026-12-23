"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signUpAction } from "@/app/actions/auth";
import { roleHome } from "@/lib/demo-auth";
import { normalizeEgyptPhone } from "@/lib/phone";

type Role = "student" | "teacher";
type Identifier = "email" | "phone";
type Channel = "email" | "whatsapp";

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100";

export default function RegisterPage() {
  const router = useRouter();
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const [role, setRole] = useState<Role>("student");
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

  function chooseIdentifier(next: Identifier) {
    setIdentifier(next);
    if (next === "phone") setChannel("whatsapp");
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
    if (identifier === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("اكتب بريد إلكتروني صحيح");
      return;
    }
    if (phone.trim() && !normalizeEgyptPhone(phone)) {
      setError("رقم الموبايل مش صحيح — اكتبه بصيغة 01xxxxxxxxx");
      return;
    }
    if (identifier === "phone" && !phone.trim()) {
      setError("اكتب رقم الموبايل بتاعك");
      return;
    }
    const effectiveChannel: Channel = identifier === "phone" ? "whatsapp" : channel;
    if (effectiveChannel === "whatsapp" && !phone.trim()) {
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
        identifier,
        email: identifier === "email" ? email : undefined,
        phone,
        guardianPhone: role === "student" ? guardianPhone : undefined,
        codeChannel: effectiveChannel,
      });
      if (!res.ok) {
        setError(res.error ?? "تعذر إنشاء الحساب");
        return;
      }
      if (res.needsConfirm) {
        const target = res.verifyTarget ?? (identifier === "email" ? email.trim().toLowerCase() : phone.trim());
        const ch = res.verifyChannel ?? effectiveChannel;
        const kind = res.verifyKind ?? identifier;
        setVerifyHref(`/verify-email?target=${encodeURIComponent(target)}&channel=${ch}&kind=${kind}`);
        setVerifyLabel(ch === "whatsapp" ? "اكتب كود التفعيل اللي وصلك على واتساب ←" : "اكتب كود التفعيل اللي وصلك على الإيميل ←");
        setSuccess(
          ch === "whatsapp"
            ? `تم إنشاء حسابك ✅ — بعتنالك كود تفعيل من 6 أرقام على واتساب رقم ${phone.trim()}.`
            : "تم إنشاء حسابك ✅ — بعتنالك كود تفعيل من 6 أرقام على بريدك (لو مش لاقيه بص في Spam).",
        );
        return;
      }
      router.push(roleHome(res.role ?? role));
      router.refresh();
    });
  }

  const effectiveChannel: Channel = identifier === "phone" ? "whatsapp" : channel;

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60">
        <div className="text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand to-violet-600 text-xl font-black text-white">
            أ
          </span>
          <h1 className="mt-3 text-2xl font-black text-slate-900">اعمل حسابك في أُفُق</h1>
          <p className="mt-1 text-sm text-slate-500">اختار نوع حسابك وابدأ في دقيقة</p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
          <button
            type="button"
            onClick={() => setRole("student")}
            className={`rounded-xl px-4 py-2.5 text-sm font-extrabold transition ${
              role === "student" ? "bg-white text-brand shadow" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            🎓 طالب
          </button>
          <button
            type="button"
            onClick={() => setRole("teacher")}
            className={`rounded-xl px-4 py-2.5 text-sm font-extrabold transition ${
              role === "teacher" ? "bg-white text-brand shadow" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            👨‍🏫 مدرس
          </button>
        </div>

        {role === "teacher" && (
          <p className="mt-3 rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold leading-6 text-amber-800">
            حساب المدرس بيتفعّل بعد موافقة فريق أُفُق، وبعدها تقدر ترفع كورساتك.
          </p>
        )}

        {!configured && (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-xs font-semibold leading-6 text-slate-600">
            🧪 الوضع التجريبي: إنشاء الحسابات الجديدة بيتفعّل بعد ربط Supabase. تقدر دلوقتي تجرّب المنصة من{" "}
            <Link href="/login" className="font-bold text-brand hover:underline">
              صفحة الدخول
            </Link>{" "}
            بحساب تجريبي جاهز.
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">الاسم الكامل</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="مثال: يوسف محمد"
              className={inputCls}
            />
          </div>

          {/* طريقة التسجيل: إيميل أو موبايل */}
          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">هتسجّل بإيه؟</label>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
              <button
                type="button"
                onClick={() => chooseIdentifier("email")}
                className={`rounded-xl px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                  identifier === "email" ? "bg-white text-brand shadow" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                📧 البريد الإلكتروني
              </button>
              <button
                type="button"
                onClick={() => chooseIdentifier("phone")}
                className={`rounded-xl px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                  identifier === "phone" ? "bg-white text-brand shadow" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                📱 رقم الموبايل
              </button>
            </div>
          </div>

          {identifier === "email" && (
            <div>
              <label className="mb-1.5 block text-sm font-bold text-slate-700">البريد الإلكتروني *</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                dir="ltr"
                className={inputCls}
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">
              {identifier === "phone" ? "رقم الموبايل (واتساب) *" : "رقم الموبايل / واتساب"}
              {identifier === "email" && effectiveChannel === "email" && (
                <span className="mr-1 text-xs font-semibold text-slate-400">(اختياري — مطلوب لو عايز الكود على واتساب)</span>
              )}
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01xxxxxxxxx"
              dir="ltr"
              className={inputCls}
            />
          </div>

          {/* قناة إرسال كود التفعيل */}
          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">كود التفعيل يوصلك فين؟</label>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
              <button
                type="button"
                disabled={identifier === "phone"}
                onClick={() => setChannel("email")}
                className={`rounded-xl px-3 py-2 text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm ${
                  effectiveChannel === "email" ? "bg-white text-brand shadow" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                📧 على الإيميل
              </button>
              <button
                type="button"
                onClick={() => setChannel("whatsapp")}
                className={`rounded-xl px-3 py-2 text-xs font-extrabold transition sm:text-sm ${
                  effectiveChannel === "whatsapp" ? "bg-white text-brand shadow" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                💬 على واتساب
              </button>
            </div>
            <p className="mt-1.5 text-[11px] font-semibold leading-5 text-slate-400">
              {identifier === "phone"
                ? "لو سجّلت برقم الموبايل، كود التفعيل هيوصلك رسالة واتساب من أُفُق."
                : effectiveChannel === "whatsapp"
                  ? "هيبعتلك رسالة واتساب فيها كود من 6 أرقام — اتأكد إن رقم الموبايل مكتوب صح وفيه واتساب."
                  : "هيبعتلك كود من 6 أرقام على بريدك الإلكتروني (شوف Spam لو مش لاقيه)."}
            </p>
          </div>

          {role === "student" && (
            <div>
              <label className="mb-1.5 block text-sm font-bold text-slate-700">رقم موبايل ولي الأمر *</label>
              <input
                type="tel"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                placeholder="01xxxxxxxxx"
                dir="ltr"
                className={inputCls}
              />
              <p className="mt-1.5 text-[11px] font-semibold leading-5 text-slate-400">
                بنستخدمه للمتابعة والتواصل مع ولي الأمر بخصوص دراسة الطالب.
              </p>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">كلمة المرور</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="اكتب كلمة المرور"
              dir="ltr"
              className={inputCls}
            />
          </div>

          {error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600">{error}</p>}
          {success && <p className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold leading-7 text-emerald-700">{success}</p>}
          {verifyHref && (
            <Link
              href={verifyHref}
              className="block w-full rounded-xl bg-emerald-600 px-6 py-3.5 text-center text-sm font-extrabold text-white shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-700"
            >
              {verifyLabel || "اكتب كود التفعيل ←"}
            </Link>
          )}

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-xl bg-brand px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-brand-dark disabled:opacity-60"
          >
            {pending ? "جاري إنشاء الحساب..." : role === "teacher" ? "سجّل كمدرس" : "سجّل كطالب"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          عندك حساب بالفعل؟{" "}
          <Link href="/login" className="font-bold text-brand hover:underline">
            سجّل دخولك
          </Link>
        </p>
      </div>
    </div>
  );
}
