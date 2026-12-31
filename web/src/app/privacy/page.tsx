import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, SUPPORT_EMAIL } from "@/lib/utils/site-url";

export const metadata: Metadata = {
  title: `سياسة الخصوصية | ${SITE_NAME}`,
  description: "تعرّف على كيفية جمع وحماية البيانات الشخصية على منصة أُفُق التعليمية.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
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
            <span className="text-white">سياسة الخصوصية</span>
          </nav>
          <h1 className="mt-4 text-[clamp(1.8rem,4vw,2.5rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
            سياسة الخصوصية
          </h1>
          <p className="mt-2 text-sm font-medium text-[#a9b8d0]">آخر تحديث: ديسمبر 2026</p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 py-9 sm:px-6 sm:py-11">
        <div className="space-y-3.5">
          <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs sm:p-6">
            <h2 className="text-[17px] font-extrabold text-uf-ink">1) البيانات اللي بنجمعها</h2>
            <p className="mt-2 text-sm font-medium leading-[1.95] text-uf-ink-2">
              بنجمع البيانات اللي بتقدمها وقت التسجيل (الاسم، البريد الإلكتروني، رقم الموبايل)،
              وبيانات استخدام المنصة زي الكورسات المشترك فيها والطلبات وإيصالات الدفع.
            </p>
          </section>

          <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs sm:p-6">
            <h2 className="text-[17px] font-extrabold text-uf-ink">2) بنستخدم البيانات في إيه؟</h2>
            <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm font-medium leading-[1.95] text-uf-ink-2 marker:text-uf-brand">
              <li>إنشاء حسابك وإدارة دخولك للمنصة.</li>
              <li>تفعيل الكورسات ومتابعة الطلبات والإيصالات.</li>
              <li>التواصل معاك بخصوص طلباتك أو تحديثات مهمة.</li>
              <li>تحسين جودة المنصة ومراجعة المحتوى.</li>
            </ul>
          </section>

          <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs sm:p-6">
            <h2 className="text-[17px] font-extrabold text-uf-ink">3) مشاركة البيانات</h2>
            <p className="mt-2 text-sm font-medium leading-[1.95] text-uf-ink-2">
              مش بنبيع بياناتك لأي طرف تالت. بنشارك الحد الأدنى اللازم بس مع مزودي الخدمة اللي
              بنعتمد عليهم (استضافة، قاعدة بيانات، معالجة الدفع)، ومع المدرس بنعرض بيانات الطالب
              اللازمة لإدارة كورسه فقط.
            </p>
          </section>

          <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs sm:p-6">
            <h2 className="text-[17px] font-extrabold text-uf-ink">4) حماية البيانات</h2>
            <p className="mt-2 text-sm font-medium leading-[1.95] text-uf-ink-2">
              بنستخدم صلاحيات على مستوى قاعدة البيانات (RLS) عشان كل مستخدم يوصل لبياناته هو بس،
              والإيصالات بتتخزن في مساحة خاصة ما بتظهرش غير للطالب صاحبها والإدارة.
            </p>
          </section>

          <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs sm:p-6">
            <h2 className="text-[17px] font-extrabold text-uf-ink">5) حقوقك</h2>
            <p className="mt-2 text-sm font-medium leading-[1.95] text-uf-ink-2">
              تقدر تطلب تعديل بياناتك أو حذف حسابك في أي وقت بالتواصل معانا على{" "}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-bold text-uf-brand-ink hover:underline"
                dir="ltr"
              >
                {SUPPORT_EMAIL}
              </a>
              . بعض البيانات (زي سجلات الطلبات) ممكن نحتفظ بيها للمتطلبات المحاسبية والقانونية.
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
              href="/refund-policy"
              className="rounded-full px-3 py-1.5 transition-colors hover:bg-uf-surface hover:text-uf-brand-ink"
            >
              سياسة الاسترجاع
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
