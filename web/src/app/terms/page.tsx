import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME } from "@/lib/site-url";

export const metadata: Metadata = {
  title: `الشروط والأحكام | ${SITE_NAME}`,
  description: "اطّلع على الشروط والأحكام الخاصة باستخدام منصة أُفُق التعليمية للطلبة والمدرسين.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/" className="text-xs font-bold text-slate-400 hover:text-brand">
        ← رجوع للرئيسية
      </Link>
      <h1 className="mt-3 text-3xl font-black text-slate-900">الشروط والأحكام</h1>
      <p className="mt-2 text-sm text-slate-500">آخر تحديث: ديسمبر 2026</p>

      <div className="mt-8 space-y-6 text-sm leading-8 text-slate-600">
        <section>
          <h2 className="text-lg font-black text-slate-900">1) طبيعة المنصة</h2>
          <p>
            أُفُق منصة تعليمية وسيطة (Marketplace) بتربط المدرسين بالطلبة. المدرس هو المسؤول عن المحتوى العلمي اللي بيرفعه،
            وأُفُق بتوفر البنية التقنية والدفع والمراجعة وإدارة الحسابات.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">2) الحسابات</h2>
          <p>
            لازم تكون بيانات حسابك صحيحة، ومسؤولية الحفاظ على كلمة المرور على عاتقك. حساب المدرس بيتفعّل بعد مراجعة الإدارة.
            مش مسموح إنشاء أكتر من حساب لنفس الشخص بغرض إساءة الاستخدام.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">3) الشراء والدفع</h2>
          <p>
            الأسعار معلنة بالجنيه المصري. بعد إرسال إيصال الدفع، الإدارة بتراجع الطلب وتأكيده خلال مدة قصيرة، وبعدها الكورس بيفتح
            في حساب الطالب. الكورس مخصص للاستخدام الشخصي للطالب المشترك فقط، وممنوع مشاركة الحساب أو إعادة نشر المحتوى.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">4) المحتوى وحقوق الملكية</h2>
          <p>
            المدرس بيحتفظ بحقوق ملكيته الفكرية لمحتواه، وبيرخص لأُفُق بعرضه للطلبة على المنصة. ممنوع رفع محتوى منسوخ أو مخالف
            للقانون، وأُفُق لها الحق في إزالة أي محتوى مخالف وإيقاف الحساب المسؤول.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">5) عمولة المنصة والتحويلات</h2>
          <p>
            أُفُق بتاخد نسبة متفق عليها من كل عملية بيع (الافتراضي 20%)، والباقي لمستحق المدرس. النسبة والمستحقات بتتسجل على كل
            طلب وقت الشراء، والتحويلات بتتم دوريًا حسب سياسة التحويل المعلنة.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-black text-slate-900">6) التعديلات</h2>
          <p>
            أُفُق لها الحق في تحديث الشروط دي، وأي تغيير جوهري هنعلنه على المنصة. استمرارك في استخدام المنصة بعد التحديث معناه
            موافقتك على الشروط الجديدة.
          </p>
        </section>
      </div>
    </div>
  );
}
