import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, SUPPORT_EMAIL } from "@/lib/site-url";

export const metadata: Metadata = {
  title: `سياسة الاسترجاع | ${SITE_NAME}`,
  description: "تعرّف على شروط وإجراءات طلب استرجاع المدفوعات على منصة أُفُق التعليمية.",
  alternates: { canonical: "/refund-policy" },
};

export default function RefundPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/" className="text-xs font-bold text-slate-400 hover:text-brand">
        ← رجوع للرئيسية
      </Link>
      <h1 className="mt-3 text-3xl font-black text-slate-900">سياسة الاسترجاع</h1>
      <p className="mt-2 text-sm text-slate-500">آخر تحديث: ديسمبر 2026</p>

      <div className="mt-8 space-y-6 text-sm leading-8 text-slate-600">
        <section>
          <h2 className="text-lg font-black text-slate-900">1) قبل تفعيل الكورس</h2>
          <p>
            لو طلبك لسه قيد المراجعة (الإيصال ما اتأكدش) ومش عايز تكمّل، تواصل معانا وهنلغي الطلب من غير أي خصم.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">2) بعد تفعيل الكورس</h2>
          <p>
            لأن الكورسات محتوى رقمي يُفعَّل بعد تأكيد الدفع، راجع تفاصيل الكورس والدروس المتاحة قبل التحويل. لو واجهت مشكلة فنية تمنعك من مشاهدة
            الكورس أو المحتوى مختلف بشكل جوهري عن الوصف، تواصل معانا خلال <b>48 ساعة</b> من التفعيل وهنراجع الحالة ونحلها بالاسترجاع
            أو التعويض.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">3) حالات غير قابلة للاسترجاع</h2>
          <ul className="list-disc space-y-1.5 pr-5">
            <li>الطلبات اللي عدّى عليها أكتر من 48 ساعة من التفعيل ودخلت في المشاهدة.</li>
            <li>المشاركة غير المصرح بها للحساب أو المحتوى.</li>
            <li>عدم الرضا عن الأسلوب الشخصي للمدرس مع إن المحتوى مطابق للوصف.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">4) طريقة تقديم الطلب</h2>
          <p>
            ابعتلنا على{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold text-brand hover:underline" dir="ltr">
              {SUPPORT_EMAIL}
            </a>{" "}
            من نفس الإيميل المسجل بيه، واكتب رقم الطلب وسبب الاسترجاع. بنرد خلال 2–5 أيام عمل،
            والاسترجاع بيتم بنفس طريقة الدفع.
          </p>
        </section>
      </div>
    </div>
  );
}
