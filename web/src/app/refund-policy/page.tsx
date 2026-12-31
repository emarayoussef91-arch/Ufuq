import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, SUPPORT_EMAIL } from "@/lib/utils/site-url";

export const metadata: Metadata = {
  title: `سياسة الاسترجاع | ${SITE_NAME}`,
  description: "تعرّف على شروط وإجراءات طلب استرجاع المدفوعات على منصة أُفُق التعليمية.",
  alternates: { canonical: "/refund-policy" },
};

export default function RefundPolicyPage() {
  return (
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-3xl px-4 pb-9 pt-9 sm:px-6 sm:pb-11 sm:pt-11">
          <nav
            aria-label="مسار التصفح"
            className="flex items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">سياسة الاسترجاع</span>
          </nav>
          <h1 className="mt-4 text-[clamp(1.8rem,4vw,2.5rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
            سياسة الاسترجاع
          </h1>
          <p className="mt-2 text-sm font-medium text-[#a9b8d0]">آخر تحديث: ديسمبر 2026</p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 py-9 sm:px-6 sm:py-11">
        <div className="space-y-3.5">
          <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs sm:p-6">
            <h2 className="text-[17px] font-extrabold text-uf-ink">1) قبل تفعيل الكورس</h2>
            <p className="mt-2 text-sm font-medium leading-[1.95] text-uf-ink-2">
              لو طلبك لسه قيد المراجعة (الإيصال ما اتأكدش) ومش عايز تكمّل، تواصل معانا وهنلغي الطلب
              من غير أي خصم.
            </p>
          </section>

          <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs sm:p-6">
            <h2 className="text-[17px] font-extrabold text-uf-ink">2) بعد تفعيل الكورس</h2>
            <p className="mt-2 text-sm font-medium leading-[1.95] text-uf-ink-2">
              لأن الكورسات محتوى رقمي يُفعَّل بعد تأكيد الدفع، راجع تفاصيل الكورس والدروس المتاحة قبل
              التحويل. لو واجهت مشكلة فنية تمنعك من مشاهدة الكورس أو المحتوى مختلف بشكل جوهري عن
              الوصف، تواصل معانا خلال <b className="text-uf-ink">48 ساعة</b> من التفعيل وهنراجع
              الحالة ونحلها بالاسترجاع أو التعويض.
            </p>
          </section>

          <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs sm:p-6">
            <h2 className="text-[17px] font-extrabold text-uf-ink">3) حالات غير قابلة للاسترجاع</h2>
            <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm font-medium leading-[1.95] text-uf-ink-2 marker:text-uf-brand">
              <li>الطلبات اللي عدّى عليها أكتر من 48 ساعة من التفعيل ودخلت في المشاهدة.</li>
              <li>المشاركة غير المصرح بها للحساب أو المحتوى.</li>
              <li>عدم الرضا عن الأسلوب الشخصي للمدرس مع إن المحتوى مطابق للوصف.</li>
            </ul>
          </section>

          <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs sm:p-6">
            <h2 className="text-[17px] font-extrabold text-uf-ink">4) طريقة تقديم الطلب</h2>
            <p className="mt-2 text-sm font-medium leading-[1.95] text-uf-ink-2">
              ابعتلنا على{" "}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-bold text-uf-brand-ink hover:underline"
                dir="ltr"
              >
                {SUPPORT_EMAIL}
              </a>{" "}
              من نفس الإيميل المسجل بيه، واكتب رقم الطلب وسبب الاسترجاع. بنرد خلال 2–5 أيام عمل،
              والاسترجاع بيتم بنفس طريقة الدفع.
            </p>
          </section>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-uf-border-strong bg-uf-surface px-4 text-xs font-bold text-uf-ink-2 shadow-uf-xs transition-colors hover:border-uf-brand hover:text-uf-brand-ink"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5 shrink-0 rtl:-scale-x-100"
            >
              <path d="M19 12H5M11 6l-6 6 6 6" />
            </svg>
            رجوع للرئيسية
          </Link>
          <div className="flex flex-wrap gap-2 text-xs font-bold text-uf-ink-2">
            <Link
              href="/terms"
              className="rounded-full px-3 py-1.5 transition-colors hover:bg-uf-surface hover:text-uf-brand-ink"
            >
              الشروط والأحكام
            </Link>
            <Link
              href="/privacy"
              className="rounded-full px-3 py-1.5 transition-colors hover:bg-uf-surface hover:text-uf-brand-ink"
            >
              سياسة الخصوصية
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
