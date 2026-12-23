"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { submitOrderAction } from "@/app/actions/orders";
import { startPaymobPaymentAction } from "@/app/actions/payments";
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
};

const MISSING_HINT = "بيانات الطريقة دي لسه مش متضافة — اختار طريقة تانية أو تواصل معنا.";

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
    },
    {
      id: "instapay",
      label: "إنستاباي",
      icon: "🏦",
      hint: payment.instapay_address ? "حوّل المبلغ على عنوان إنستاباي ده:" : MISSING_HINT,
      highlight: payment.instapay_address,
      holder: payment.instapay_name,
    },
    {
      id: "bank_transfer",
      label: "تحويل بنكي",
      icon: "🏧",
      hint: payment.bank_account_number || payment.bank_iban ? "حوّل المبلغ على الحساب البنكي ده:" : MISSING_HINT,
      highlight: payment.bank_account_number || payment.bank_iban,
      holder: bankHolder,
    },
    {
      id: "paymob",
      label: "دفع إلكتروني",
      icon: "💳",
      hint: "هيتم تحويلك لصفحة الدفع الآمنة (بطاقة / محفظة). أول ما الدفع ينجح الكورس هيتفعّل تلقائيًا في حسابك.",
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
  const methods = buildMethods(payment).filter((m) => paymobEnabled || m.id !== "paymob");
  const [method, setMethod] = useState<MethodId>("vodafone_cash");
  const [reference, setReference] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [coupon, setCoupon] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const isOnline = method === "paymob";
  const activeMethod = methods.find((m) => m.id === method) ?? methods[0];

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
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

    if (!reference.trim()) {
      setError("اكتب رقم العملية أو آخر أرقام المحفظة اللي حوّلت منها");
      return;
    }
    if (!receipt) {
      setError("ارفع صورة الإيصال عشان الإدارة تراجعها");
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
      setDone(true);
    });
  }

  if (done) {
    return (
      <div className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-xl">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-3xl">✅</div>
        <h2 className="mt-4 text-2xl font-black text-slate-900">تم إرسال طلبك بنجاح</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-slate-500">
          طلب شراء كورس <strong className="text-slate-800">{courseTitle}</strong> وصل لفريق أُفُق.
          هنراجع الإيصال ونفعّل الكورس في حسابك في أسرع وقت.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/orders" className="rounded-xl bg-brand px-6 py-3 text-sm font-extrabold text-white hover:bg-brand-dark">
            طلباتي
          </Link>
          <Link href="/courses" className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
            تصفّح كورسات تانية
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 md:grid-cols-3">
      <div className="space-y-6 md:col-span-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-black text-slate-900">1) اختار طريقة الدفع</h2>
          <div className={`mt-4 grid gap-3 ${methods.length > 3 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
            {methods.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMethod(m.id)}
                className={`rounded-2xl border-2 p-4 text-right transition ${
                  method === m.id ? "border-brand bg-indigo-50/60" : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <span className="text-2xl">{m.icon}</span>
                <span className="mt-2 block text-sm font-extrabold text-slate-900">{m.label}</span>
                {m.id === "paymob" && (
                  <span className="mt-0.5 block text-[11px] font-bold text-emerald-600">تفعيل تلقائي فوري</span>
                )}
              </button>
            ))}
          </div>
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold leading-7 text-slate-600">
            <p>💡 {activeMethod.hint}</p>
            {activeMethod.highlight && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  dir="ltr"
                  className="select-all rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-base font-black tracking-wide text-brand"
                >
                  {activeMethod.highlight}
                </span>
                {activeMethod.holder && <span className="text-xs font-bold text-slate-500">{activeMethod.holder}</span>}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-black text-slate-900">2) بيانات الدفع</h2>
          {isOnline ? (
            <div className="mt-4 space-y-4">
              <p className="rounded-xl bg-indigo-50 px-4 py-3 text-sm font-semibold leading-7 text-indigo-900">
                💳 مش محتاج إيصال — هتتوجه لصفحة Paymob الآمنة (بطاقات بنكية / محفظة إلكترونية) وبعد نجاح الدفع
                الكورس هيتفعّل تلقائيًا وترجع لصفحة طلبك.
              </p>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">كوبون خصم (اختياري)</label>
                <input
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
                <label className="mb-1.5 block text-sm font-bold text-slate-700">رقم العملية / رقم المحفظة</label>
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="مثال: 01234567890 أو رقم عملية إنستاباي"
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-indigo-100"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">صورة الإيصال</label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm font-semibold text-slate-500 transition hover:border-brand hover:text-brand">
                  <span>📤</span>
                  {receipt ? receipt.name : "اضغط لرفع صورة الإيصال (JPG / PNG / PDF)"}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-bold text-slate-700">كوبون خصم (اختياري)</label>
                <input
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
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-200/50">
          <h2 className="text-lg font-black text-slate-900">ملخص الطلب</h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">الكورس</span>
              <span className="text-left font-bold text-slate-900">{courseTitle}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">طريقة الدفع</span>
              <span className="font-bold text-slate-900">{activeMethod.label}</span>
            </div>
            <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
              <span className="font-bold text-slate-700">الإجمالي</span>
              <span className="text-2xl font-black text-brand">{amount.toLocaleString("ar-EG")} ج.م</span>
            </div>
            {coupon.trim() && (
              <p className="text-xs font-semibold text-slate-400">* الخصم (لو الكوبون صالح) بيتحسب تلقائيًا عند التأكيد.</p>
            )}
          </div>

          {error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-600">{error}</p>}

          <button
            type="submit"
            disabled={pending}
            className={`mt-5 w-full rounded-xl px-6 py-3.5 text-sm font-extrabold text-white shadow-lg transition disabled:opacity-60 ${
              isOnline
                ? "bg-emerald-600 shadow-emerald-500/25 hover:bg-emerald-700"
                : "bg-brand shadow-indigo-500/25 hover:bg-brand-dark"
            }`}
          >
            {pending
              ? isOnline
                ? "جاري التحويل لبوابة الدفع..."
                : "جاري إرسال الطلب..."
              : isOnline
                ? "الدفع الآن إلكترونيًا 💳"
                : "تأكيد الطلب"}
          </button>
          <Link
            href={`/courses/${courseSlug}`}
            className="mt-2 block w-full rounded-xl px-6 py-2.5 text-center text-xs font-bold text-slate-500 hover:bg-slate-50"
          >
            ← رجوع لصفحة الكورس
          </Link>
        </div>
      </aside>
    </form>
  );
}
