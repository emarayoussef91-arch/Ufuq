"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { submitOrderAction } from "@/app/actions/orders";
import { startPaymobPaymentAction } from "@/app/actions/payments";
import { formatPrice } from "@/lib/format";
import { SUPPORT_EMAIL } from "@/lib/site-url";
import type { PaymentSettings } from "@/lib/settings";

type Props = {
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  amount: number;
  paymobEnabled?: boolean;
  payment: PaymentSettings;
};

type MethodId = "vodafone_cash" | "instapay" | "bank_transfer" | "paymob";

type Method = {
  id: MethodId;
  label: string;
  icon: string;
  hint: string;
  highlight?: string;
  holder?: string;
  configured: boolean;
};

const MISSING_HINT = "بيانات الطريقة دي لسه مش متضافة حاليًا — اختار طريقة تانية متاحة أو تواصل مع الدعم.";

function buildMethods(payment: PaymentSettings): Method[] {
  const bankHolder = [payment.bank_name, payment.bank_account_name, payment.bank_iban ? `IBAN: ${payment.bank_iban}` : ""]
    .filter(Boolean)
    .join(" • ");

  return [
    {
      id: "vodafone_cash",
      label: "فودافون كاش",
      icon: "📱",
      hint: payment.wallet_number ? "حوّل المبلغ على رقم المحفظة ده (اضغط عليه عشان تحدده وتنسخه):" : MISSING_HINT,
      highlight: payment.wallet_number,
      holder: payment.wallet_name,
      configured: Boolean(payment.wallet_number),
    },
    {
      id: "instapay",
      label: "إنستاباي",
      icon: "🏦",
      hint: payment.instapay_address ? "حوّل المبلغ على عنوان إنستاباي ده:" : MISSING_HINT,
      highlight: payment.instapay_address,
      holder: payment.instapay_name,
      configured: Boolean(payment.instapay_address),
    },
    {
      id: "bank_transfer",
      label: "تحويل بنكي",
      icon: "🏧",
      hint: payment.bank_account_number || payment.bank_iban ? "حوّل المبلغ على الحساب البنكي ده:" : MISSING_HINT,
      highlight: payment.bank_account_number || payment.bank_iban,
      holder: bankHolder,
      configured: Boolean(payment.bank_account_number || payment.bank_iban),
    },
    {
      id: "paymob",
      label: "دفع إلكتروني",
      icon: "💳",
      hint: "هيتم تحويلك لصفحة الدفع الآمنة (بطاقة / محفظة). أول ما الدفع ينجح الكورس هيتفعّل تلقائيًا في حسابك.",
      configured: true,
    },
  ];
}

export default function CheckoutForm({
  courseId,
  courseSlug,
  courseTitle,
  amount,
  paymobEnabled = false,
  payment,
}: Props) {
  const allMethods = buildMethods(payment).filter((m) => paymobEnabled || m.id !== "paymob");
  const configuredMethods = allMethods.filter((m) => m.configured);
  const methods = configuredMethods.length > 0 ? configuredMethods : allMethods;

  const [method, setMethod] = useState<MethodId>(methods[0]?.id ?? "vodafone_cash");
  const [reference, setReference] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [coupon, setCoupon] = useState("");
  const [done, setDone] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const isOnline = method === "paymob";
  const activeMethod = methods.find((m) => m.id === method) ?? methods[0];
  const anyManualConfigured = allMethods.some((m) => m.id !== "paymob" && m.configured);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError("");

    if (isOnline) {
      const fd = new FormData();
      fd.set("courseId", courseId);
      fd.set("coupon", coupon.trim().toUpperCase());
      startTransition(async () => {
        const res = await startPaymobPaymentAction(fd);
        if (!res.ok || !res.url) {
          setError(res.error ?? "تعذر بدء الدفع الإلكتروني");
          return;
        }
        window.location.href = res.url;
      });
      return;
    }

    if (!activeMethod.configured) {
      setError("طريقة الدفع دي غير مفعّلة حاليًا — تواصل مع الدعم لإتمام الطلب.");
      return;
    }
    if (!reference.trim()) {
      setError("اكتب رقم العملية أو آخر أرقام المحفظة اللي حوّلت منها");
      return;
    }
    if (!receipt) {
      setError("ارفع صورة الإيصال عشان الإدارة تراجعها");
      return;
    }
    if (receipt.size > 5 * 1024 * 1024) {
      setError("حجم الإيصال أكبر من 5 ميجا — اختر صورة أصغر.");
      return;
    }

    const fd = new FormData();
    fd.set("courseId", courseId);
    fd.set("paymentMethod", method);
    fd.set("reference", reference.trim());
    fd.set("coupon", coupon.trim().toUpperCase());
    fd.set("receipt", receipt);

    startTransition(async () => {
      const res = await submitOrderAction(fd);
      if (!res.ok) {
        setError(res.error ?? "تعذر إرسال الطلب");
        return;
      }
      setOrderId(res.orderId ?? null);
      setDone(true);
    });
  }

  if (done) {
    return (
      <div role="status" aria-live="polite" className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-xl">
        <div aria-hidden="true" className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-3xl">✅</div>
        <h2 className="mt-4 text-2xl font-black text-slate-900">تم إرسال طلبك بنجاح</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-slate-600">
          طلب شراء كورس <strong className="text-slate-900">{courseTitle}</strong> وصل لفريق أُفُق.
          هنراجع الإيصال ونفعّل الكورس في حسابك بعد تأكيد الدفع.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {orderId && orderId !== "demo-order" ? (
            <Link href={`/orders/${orderId}`} className="rounded-xl bg-brand px-6 py-3 text-sm font-extrabold text-white hover:bg-brand-dark">
              تفاصيل الطلب
            </Link>
          ) : null}
          <Link href="/orders" className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
            متابعة طلباتي
          </Link>
          <Link href="/courses" className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
            تصفّح كورسات تانية
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 md:grid-cols-3" noValidate>
      <div className="space-y-6 md:col-span-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-black text-slate-900">1) اختار طريقة الدفع</h2>
          {!anyManualConfigured && !paymobEnabled && (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold leading-6 text-amber-900">
              طرق الدفع اليدوي لم تُضبط بعد من لوحة الإدارة. يمكنك التواصل مع الدعم على{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold underline" dir="ltr">
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          )}
          <div role="radiogroup" aria-label="طريقة الدفع" className={`mt-4 grid gap-3 ${methods.length > 3 ? "sm:grid-cols-2" : methods.length === 1 ? "sm:grid-cols-1" : "sm:grid-cols-3"}`}>
            {methods.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={method === m.id}
                onClick={() => {
                  setMethod(m.id);
                  setError("");
                }}
                className={`min-h-[82px] rounded-2xl border-2 p-4 text-right transition ${
                  method === m.id ? "border-brand bg-indigo-50/70" : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <span aria-hidden="true" className="text-2xl">{m.icon}</span>
                <span className="mt-2 block text-sm font-extrabold text-slate-900">{m.label}</span>
                {m.id === "paymob" ? (
                  <span className="mt-0.5 block text-xs font-bold text-emerald-700">تفعيل تلقائي بعد نجاح الدفع</span>
                ) : (
                  <span className="mt-0.5 block text-xs font-semibold text-slate-600">مراجعة يدوية للإيصال</span>
                )}
              </button>
            ))}
          </div>
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold leading-7 text-slate-700">
            <p>{activeMethod.hint}</p>
            {activeMethod.highlight && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  dir="ltr"
                  className="select-all rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-base font-black tracking-wide text-brand"
                >
                  {activeMethod.highlight}
                </span>
                {activeMethod.holder && <span className="text-xs font-bold text-slate-600">{activeMethod.holder}</span>}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-black text-slate-900">2) بيانات الدفع</h2>
          {isOnline ? (
            <div className="mt-4 space-y-4">
              <p className="rounded-xl bg-indigo-50 px-4 py-3 text-sm font-semibold leading-7 text-indigo-900">
                💳 مش محتاج إيصال — هتتوجه لصفحة Paymob الآمنة (بطاقات بنكية / محفظة إلكترونية) وبعد نجاح الدفع
                الكورس هيتفعّل تلقائيًا وترجع لصفحة طلبك.
              </p>
              <div>
                <label htmlFor="checkout-coupon-online" className="mb-1.5 block text-sm font-bold text-slate-700">
                  كوبون خصم (اختياري)
                </label>
                <input
                  id="checkout-coupon-online"
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                  placeholder="UFUQ20"
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
                />
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="checkout-reference" className="mb-1.5 block text-sm font-bold text-slate-700">
                  رقم العملية / رقم المحفظة *
                </label>
                <input
                  id="checkout-reference"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="مثال: 01234567890 أو رقم عملية إنستاباي"
                  dir="ltr"
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
                />
              </div>
              <div>
                <label htmlFor="checkout-receipt" className="mb-1.5 block text-sm font-bold text-slate-700">
                  صورة الإيصال *
                </label>
                <label
                  htmlFor="checkout-receipt"
                  className="flex min-h-[72px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-sm font-semibold text-slate-700 transition hover:border-brand hover:text-brand"
                >
                  <span aria-hidden="true">📤</span>
                  <span className="break-all">
                    {receipt ? receipt.name : "اضغط لرفع صورة الإيصال (JPG / PNG / WebP / PDF — حد أقصى 5 ميجا)"}
                  </span>
                </label>
                <input
                  id="checkout-receipt"
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </div>
              <div>
                <label htmlFor="checkout-coupon" className="mb-1.5 block text-sm font-bold text-slate-700">
                  كوبون خصم (اختياري)
                </label>
                <input
                  id="checkout-coupon"
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                  placeholder="UFUQ20"
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
                />
              </div>
            </div>
          )}
        </section>
      </div>

      <aside>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg shadow-slate-200/50 sm:p-6 dark:shadow-none">
          <h2 className="text-lg font-black text-slate-900">ملخص الطلب</h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-slate-600">الكورس</span>
              <span className="break-words text-left font-bold text-slate-900"><bdi>{courseTitle}</bdi></span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-600">طريقة الدفع</span>
              <span className="font-bold text-slate-900">{activeMethod.label}</span>
            </div>
            <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
              <span className="font-bold text-slate-700">الإجمالي</span>
              <span className="text-2xl font-black text-brand">{formatPrice(amount)}</span>
            </div>
            {coupon.trim() && (
              <p className="text-xs font-semibold text-slate-600">* الخصم (لو الكوبون صالح) بيتحسب على السيرفر تلقائيًا عند التأكيد.</p>
            )}
          </div>

          <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs font-semibold leading-6 text-slate-700">
            {isOnline
              ? "يتم تفعيل الكورس تلقائيًا فور تأكيد نجاح العملية من بوابة الدفع."
              : "بعد تحويل المبلغ ورفع الإيصال، فريق أُفُق هيراجع طلبك ويفعّل الكورس بعد تأكيد الدفع."}
          </p>

          {error && (
            <p role="alert" aria-live="polite" className="mt-4 rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending || (!isOnline && !activeMethod.configured)}
            className={`mt-5 min-h-[48px] w-full rounded-xl px-6 py-3.5 text-sm font-extrabold text-white shadow-lg transition disabled:cursor-not-allowed disabled:opacity-60 ${
              isOnline
                ? "bg-emerald-700 shadow-emerald-500/25 hover:bg-emerald-800"
                : "bg-brand shadow-indigo-500/25 hover:bg-brand-dark"
            }`}
          >
            {pending
              ? isOnline
                ? "جاري التحويل لبوابة الدفع..."
                : "جاري إرسال الطلب..."
              : isOnline
                ? "الدفع الآن إلكترونيًا"
                : "إرسال الطلب للمراجعة"}
          </button>

          <div className="mt-3 flex flex-col items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Link href="/refund-policy" className="text-brand hover:underline">
              سياسة الاسترجاع
            </Link>
            <Link href={`/courses/${courseSlug}`} className="hover:text-brand">
              ← رجوع لصفحة الكورس
            </Link>
          </div>
        </div>
      </aside>
    </form>
  );
}
