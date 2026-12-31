"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { submitOrderAction } from "@/app/actions/orders";
import { startPaymobPaymentAction } from "@/app/actions/payments";
import { formatPrice } from "@/lib/utils/format";
import { SUPPORT_EMAIL } from "@/lib/utils/site-url";
import type { PaymentSettings } from "@/lib/services/settings";
import Button, { buttonClasses } from "@/components/ui/Button";
import Input from "@/components/ui/Input";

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

const MISSING_HINT =
  "بيانات الطريقة دي لسه مش متضافة حاليًا — اختار طريقة تانية متاحة أو تواصل مع الدعم.";
const labelCls = "mb-1.5 block text-[13px] font-bold text-uf-ink";

function buildMethods(payment: PaymentSettings): Method[] {
  const bankHolder = [
    payment.bank_name,
    payment.bank_account_name,
    payment.bank_iban ? `IBAN: ${payment.bank_iban}` : "",
  ]
    .filter(Boolean)
    .join(" • ");

  return [
    {
      id: "vodafone_cash",
      label: "فودافون كاش",
      icon: "📱",
      hint: payment.wallet_number
        ? "حوّل المبلغ على رقم المحفظة ده (اضغط عليه عشان تحدده وتنسخه):"
        : MISSING_HINT,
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
      hint:
        payment.bank_account_number || payment.bank_iban
          ? "حوّل المبلغ على الحساب البنكي ده:"
          : MISSING_HINT,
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
      <div
        role="status"
        aria-live="polite"
        className="rounded-uf-2xl border border-uf-teal/35 bg-uf-surface p-8 text-center shadow-uf-md"
      >
        <div
          aria-hidden="true"
          className="mx-auto grid h-16 w-16 place-items-center rounded-uf-lg bg-uf-teal-soft text-uf-teal-ink"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-8 w-8"
          >
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </div>
        <h2 className="mt-4 text-2xl font-extrabold text-uf-ink">تم إرسال طلبك بنجاح</h2>
        <p className="mx-auto mt-2 max-w-md text-sm font-medium leading-[1.9] text-uf-ink-2">
          طلب شراء كورس <strong className="font-extrabold text-uf-ink">{courseTitle}</strong> وصل
          لفريق أُفُق. هنراجع الإيصال ونفعّل الكورس في حسابك بعد تأكيد الدفع.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {orderId && orderId !== "demo-order" ? (
            <Link
              href={`/orders/${orderId}`}
              className={buttonClasses({ className: "min-h-[44px]" })}
            >
              تفاصيل الطلب
            </Link>
          ) : null}
          <Link
            href="/orders"
            className={buttonClasses({ variant: "secondary", className: "min-h-[44px]" })}
          >
            متابعة طلباتي
          </Link>
          <Link
            href="/courses"
            className={buttonClasses({ variant: "secondary", className: "min-h-[44px]" })}
          >
            تصفّح كورسات تانية
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 md:grid-cols-3" noValidate>
      <div className="space-y-6 md:col-span-2">
        <section className="rounded-uf-2xl border border-uf-border bg-uf-surface p-5 shadow-uf-sm sm:p-6">
          <h2 className="text-lg font-extrabold text-uf-ink">1) اختار طريقة الدفع</h2>
          {!anyManualConfigured && !paymobEnabled && (
            <p className="mt-3 rounded-uf-lg border border-uf-warning/25 bg-uf-warning-soft px-4 py-3 text-xs font-semibold leading-[1.8] text-uf-warning">
              طرق الدفع اليدوي لم تُضبط بعد من لوحة الإدارة. يمكنك التواصل مع الدعم على{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold underline" dir="ltr">
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          )}
          <div
            role="radiogroup"
            aria-label="طريقة الدفع"
            className={`mt-4 grid gap-3 ${methods.length > 3 ? "sm:grid-cols-2" : methods.length === 1 ? "sm:grid-cols-1" : "sm:grid-cols-3"}`}
          >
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
                className={`min-h-[82px] rounded-uf-xl border-2 p-4 text-start transition-[border-color,background-color,box-shadow] duration-200 ${
                  method === m.id
                    ? "border-uf-brand bg-uf-brand-soft shadow-uf-xs"
                    : "border-uf-border bg-uf-surface hover:border-uf-brand/40"
                }`}
              >
                <span aria-hidden="true" className="text-2xl">
                  {m.icon}
                </span>
                <span className="mt-2 block text-sm font-extrabold text-uf-ink">{m.label}</span>
                {m.id === "paymob" ? (
                  <span className="mt-0.5 block text-xs font-bold text-uf-teal-ink">
                    تفعيل تلقائي بعد نجاح الدفع
                  </span>
                ) : (
                  <span className="mt-0.5 block text-xs font-semibold text-uf-ink-3">
                    مراجعة يدوية للإيصال
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="mt-4 rounded-uf-lg border border-uf-border bg-uf-surface-muted px-4 py-3 text-sm font-semibold leading-[1.9] text-uf-ink-2">
            <p>{activeMethod.hint}</p>
            {activeMethod.highlight && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  dir="ltr"
                  className="select-all rounded-[10px] border border-uf-brand/30 bg-uf-brand-soft px-3 py-1.5 text-base font-extrabold tracking-wide text-uf-brand-ink"
                >
                  {activeMethod.highlight}
                </span>
                {activeMethod.holder && (
                  <span className="text-xs font-bold text-uf-ink-2">{activeMethod.holder}</span>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-uf-2xl border border-uf-border bg-uf-surface p-5 shadow-uf-sm sm:p-6">
          <h2 className="text-lg font-extrabold text-uf-ink">2) بيانات الدفع</h2>
          {isOnline ? (
            <div className="mt-4 space-y-4">
              <p className="rounded-uf-lg border border-uf-brand/20 bg-uf-brand-soft px-4 py-3 text-sm font-semibold leading-[1.9] text-uf-brand-ink">
                💳 مش محتاج إيصال — هتتوجه لصفحة Paymob الآمنة (بطاقات بنكية / محفظة إلكترونية) وبعد
                نجاح الدفع الكورس هيتفعّل تلقائيًا وترجع لصفحة طلبك.
              </p>
              <div>
                <label htmlFor="checkout-coupon-online" className={labelCls}>
                  كوبون خصم (اختياري)
                </label>
                <Input
                  id="checkout-coupon-online"
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                  placeholder="UFUQ20"
                  dir="ltr"
                />
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="checkout-reference" className={labelCls}>
                  رقم العملية / رقم المحفظة *
                </label>
                <Input
                  id="checkout-reference"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="مثال: 01234567890 أو رقم عملية إنستاباي"
                  dir="ltr"
                  required
                />
              </div>
              <div>
                <label htmlFor="checkout-receipt" className={labelCls}>
                  صورة الإيصال *
                </label>
                <label
                  htmlFor="checkout-receipt"
                  className="flex min-h-[72px] cursor-pointer items-center justify-center gap-2 rounded-uf-lg border-2 border-dashed border-uf-border-strong bg-uf-surface-muted px-4 py-5 text-center text-sm font-semibold text-uf-ink-2 transition-colors duration-200 hover:border-uf-brand hover:bg-uf-brand-soft hover:text-uf-brand-ink"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5 shrink-0"
                  >
                    <path d="M12 16V5M8 8.5 12 4.5l4 4M5 16.5v2A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-2" />
                  </svg>
                  <span className="break-all">
                    {receipt
                      ? receipt.name
                      : "اضغط لرفع صورة الإيصال (JPG / PNG / WebP / PDF — حد أقصى 5 ميجا)"}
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
                <label htmlFor="checkout-coupon" className={labelCls}>
                  كوبون خصم (اختياري)
                </label>
                <Input
                  id="checkout-coupon"
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                  placeholder="UFUQ20"
                  dir="ltr"
                />
              </div>
            </div>
          )}
        </section>
      </div>

      <aside>
        <div className="rounded-uf-2xl border border-uf-border bg-uf-surface p-5 shadow-uf-md sm:p-6 md:sticky md:top-24">
          <h2 className="text-lg font-extrabold text-uf-ink">ملخص الطلب</h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-uf-ink-3">الكورس</span>
              <span className="break-words text-end font-bold text-uf-ink">
                <bdi>{courseTitle}</bdi>
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-uf-ink-3">طريقة الدفع</span>
              <span className="font-bold text-uf-ink">{activeMethod.label}</span>
            </div>
            <div className="flex items-baseline justify-between border-t border-uf-border pt-3">
              <span className="font-bold text-uf-ink-2">الإجمالي</span>
              <span className="text-2xl font-extrabold text-uf-brand-ink">
                {formatPrice(amount)}
              </span>
            </div>
            {coupon.trim() && (
              <p className="text-xs font-semibold text-uf-ink-3">
                * الخصم (لو الكوبون صالح) بيتحسب على السيرفر تلقائيًا عند التأكيد.
              </p>
            )}
          </div>

          <p className="mt-4 rounded-uf-lg border border-uf-border bg-uf-surface-muted px-3.5 py-2.5 text-xs font-semibold leading-[1.8] text-uf-ink-2">
            {isOnline
              ? "يتم تفعيل الكورس تلقائيًا فور تأكيد نجاح العملية من بوابة الدفع."
              : "بعد تحويل المبلغ ورفع الإيصال، فريق أُفُق هيراجع طلبك ويفعّل الكورس بعد تأكيد الدفع."}
          </p>

          {error && (
            <p
              role="alert"
              aria-live="polite"
              className="mt-4 rounded-uf-lg border border-uf-danger/20 bg-uf-danger-soft px-4 py-2.5 text-xs font-semibold leading-[1.8] text-uf-danger"
            >
              {error}
            </p>
          )}

          <Button
            type="submit"
            variant={isOnline ? "teal" : "primary"}
            size="lg"
            fullWidth
            loading={pending}
            disabled={pending || (!isOnline && !activeMethod.configured)}
            className="mt-5 min-h-[48px]"
          >
            {pending
              ? isOnline
                ? "جاري التحويل لبوابة الدفع..."
                : "جاري إرسال الطلب..."
              : isOnline
                ? "الدفع الآن إلكترونيًا"
                : "إرسال الطلب للمراجعة"}
          </Button>

          <div className="mt-4 flex flex-col items-center gap-1.5 border-t border-uf-border pt-3.5 text-xs font-semibold text-uf-ink-3">
            <Link href="/refund-policy" className="text-uf-brand-ink hover:underline">
              سياسة الاسترجاع
            </Link>
            <Link href={`/courses/${courseSlug}`} className="transition-colors hover:text-uf-ink">
              ← رجوع لصفحة الكورس
            </Link>
          </div>
        </div>
      </aside>
    </form>
  );
}
