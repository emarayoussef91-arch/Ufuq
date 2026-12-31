import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME } from "@/lib/utils/site-url";

export const metadata: Metadata = {
  title: `الشروط والأحكام | ${SITE_NAME}`,
  description: "اطّلع على الشروط والأحكام الخاصة باستخدام منصة أُفُق التعليمية للطلبة والمدرسين.",
  alternates: { canonical: "/terms" },
};

const SECTIONS = [
  {
    title: "1) طبيعة المنصة",
    body: "أُفُق منصة تعليمية وسيطة (Marketplace) بتربط المدرسين بالطلبة. المدرس هو المسؤول عن المحتوى العلمي اللي بيرفعه، وأُفُق بتوفر البنية التقنية والدفع والمراجعة وإدارة الحسابات.",
  },
  {
    title: "2) الحسابات",
    body: "لازم تكون بيانات حسابك صحيحة، ومسؤولية الحفاظ على كلمة المرور على عاتقك. حساب المدرس بيتفعّل بعد مراجعة الإدارة. مش مسموح إنشاء أكتر من حساب لنفس الشخص بغرض إساءة الاستخدام.",
  },
  {
    title: "3) الشراء والدفع",
    body: "الأسعار معلنة بالجنيه المصري. بعد إرسال إيصال الدفع، الإدارة بتراجع الطلب وتأكيده خلال مدة قصيرة، وبعدها الكورس بيفتح في حساب الطالب. الكورس مخصص للاستخدام الشخصي للطالب المشترك فقط، وممنوع مشاركة الحساب أو إعادة نشر المحتوى.",
  },
  {
    title: "4) المحتوى وحقوق الملكية",
    body: "المدرس بيحتفظ بحقوق ملكيته الفكرية لمحتواه، وبيرخص لأُفُق بعرضه للطلبة على المنصة. ممنوع رفع محتوى منسوخ أو مخالف للقانون، وأُفُق لها الحق في إزالة أي محتوى مخالف وإيقاف الحساب المسؤول.",
  },
  {
    title: "5) عمولة المنصة والتحويلات",
    body: "أُفُق بتاخد نسبة متفق عليها من كل عملية بيع (الافتراضي 20%)، والباقي لمستحق المدرس. النسبة والمستحقات بتتسجل على كل طلب وقت الشراء، والتحويلات بتتم دوريًا حسب سياسة التحويل المعلنة.",
  },
  {
    title: "6) التعديلات",
    body: "أُفُق لها الحق في تحديث الشروط دي، وأي تغيير جوهري هنعلنه على المنصة. استمرارك في استخدام المنصة بعد التحديث معناه موافقتك على الشروط الجديدة.",
  },
];

export default function TermsPage() {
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
            <span className="text-white">الشروط والأحكام</span>
          </nav>
          <h1 className="mt-4 text-[clamp(1.8rem,4vw,2.5rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
            الشروط والأحكام
          </h1>
          <p className="mt-2 text-sm font-medium text-[#a9b8d0]">آخر تحديث: ديسمبر 2026</p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 py-9 sm:px-6 sm:py-11">
        <div className="space-y-3.5">
          {SECTIONS.map((section) => (
            <section
              key={section.title}
              className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs sm:p-6"
            >
              <h2 className="text-[17px] font-extrabold text-uf-ink">{section.title}</h2>
              <p className="mt-2 text-sm font-medium leading-[1.95] text-uf-ink-2">
                {section.body}
              </p>
            </section>
          ))}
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
              href="/privacy"
              className="rounded-full px-3 py-1.5 transition-colors hover:bg-uf-surface hover:text-uf-brand-ink"
            >
              سياسة الخصوصية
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
