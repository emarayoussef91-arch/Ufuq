import Link from "next/link";

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-violet-600 text-lg font-black text-white">
              أ
            </span>
            <span className="text-xl font-extrabold text-slate-900">أُفُق</span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-7 text-slate-600">
            منصة تعليمية بتربط الطلبة بأفضل المدرسين. المدرس يرفع كورسه، الطالب يتعلم في أي وقت، وأُفُق تدير كل حاجة.
          </p>
        </div>
        <div>
          <h2 className="mb-3 text-sm font-extrabold text-slate-900">روابط سريعة</h2>
          <ul className="space-y-2 text-sm text-slate-600">
            <li><Link href="/courses" className="hover:text-brand hover:underline">كل الكورسات</Link></li>
            <li><Link href="/teachers" className="hover:text-brand hover:underline">المدرسون</Link></li>
            <li><Link href="/register?role=teacher" className="hover:text-brand hover:underline">سجّل كمدرس</Link></li>
            <li><Link href="/register?role=student" className="hover:text-brand hover:underline">سجّل كطالب</Link></li>
            <li><Link href="/terms" className="hover:text-brand hover:underline">الشروط والأحكام</Link></li>
            <li><Link href="/privacy" className="hover:text-brand hover:underline">سياسة الخصوصية</Link></li>
            <li><Link href="/refund-policy" className="hover:text-brand hover:underline">سياسة الاسترجاع</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="mb-3 text-sm font-extrabold text-slate-900">تواصل معنا</h2>
          <ul className="space-y-2 text-sm text-slate-600">
            <li>
              <a href="mailto:support@ufuq.com" className="hover:text-brand hover:underline" dir="ltr">
                support@ufuq.com
              </a>
            </li>
            <li>القاهرة، مصر</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-100 py-5 text-center text-xs font-medium text-slate-600">
        © 2026 أُفُق — كل الحقوق محفوظة
      </div>
    </footer>
  );
}
