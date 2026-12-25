import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, SUPPORT_EMAIL } from "@/lib/site-url";

export const metadata: Metadata = {
  title: `سياسة الخصوصية | ${SITE_NAME}`,
  description: "تعرّف على كيفية جمع وحماية البيانات الشخصية على منصة أُفُق التعليمية.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/" className="text-xs font-bold text-slate-400 hover:text-brand">
        ← رجوع للرئيسية
      </Link>
      <h1 className="mt-3 text-3xl font-black text-slate-900">سياسة الخصوصية</h1>
      <p className="mt-2 text-sm text-slate-500">آخر تحديث: ديسمبر 2026</p>

      <div className="mt-8 space-y-6 text-sm leading-8 text-slate-600">
        <section>
          <h2 className="text-lg font-black text-slate-900">1) البيانات اللي بنجمعها</h2>
          <p>
            بنجمع البيانات اللي بتقدمها وقت التسجيل (الاسم، البريد الإلكتروني، رقم الموبايل)، وبيانات استخدام المنصة زي الكورسات
            المشترك فيها والطلبات وإيصالات الدفع.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">2) بنستخدم البيانات في إيه؟</h2>
          <ul className="list-disc space-y-1.5 pr-5">
            <li>إنشاء حسابك وإدارة دخولك للمنصة.</li>
            <li>تفعيل الكورسات ومتابعة الطلبات والإيصالات.</li>
            <li>التواصل معاك بخصوص طلباتك أو تحديثات مهمة.</li>
            <li>تحسين جودة المنصة ومراجعة المحتوى.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">3) مشاركة البيانات</h2>
          <p>
            مش بنبيع بياناتك لأي طرف تالت. بنشارك الحد الأدنى اللازم بس مع مزودي الخدمة اللي بنعتمد عليهم (استضافة، قاعدة بيانات،
            معالجة الدفع)، ومع المدرس بنعرض بيانات الطالب اللازمة لإدارة كورسه فقط.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">4) حماية البيانات</h2>
          <p>
            بنستخدم صلاحيات على مستوى قاعدة البيانات (RLS) عشان كل مستخدم يوصل لبياناته هو بس، والإيصالات بتتخزن في مساحة خاصة
            ما بتظهرش غير للطالب صاحبها والإدارة.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">5) حقوقك</h2>
          <p>
            تقدر تطلب تعديل بياناتك أو حذف حسابك في أي وقت بالتواصل معانا على{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold text-brand hover:underline" dir="ltr">
              {SUPPORT_EMAIL}
            </a>
            . بعض البيانات (زي سجلات الطلبات) ممكن نحتفظ بيها للمتطلبات المحاسبية والقانونية.
          </p>
        </section>
      </div>
    </div>
  );
}
