import Link from "next/link";

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-violet-600 text-lg font-black text-white">
              أ
            </span>
            <span className="text-xl font-extrabold text-slate-900">أُفُق</span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-7 text-slate-500">
            منصة تعليمية بتربط الطلبة بأفضل المدرسين. المدرس يرفع كورسه، الطالب يتعلم في أي وقت، وأُفُق تدير كل حاجة.
          </p>
        </div>
        <div>
          <h4 className="mb-3 text-sm font-extrabold text-slate-900">روابط سريعة</h4>
          <ul className="space-y-2 text-sm text-slate-500">
            <li><Link href="/courses" className="hover:text-brand">كل الكورسات</Link></li>
            <li><Link href="/register" className="hover:text-brand">سجّل كمدرس</Link></li>
            <li><Link href="/register" className="hover:text-brand">سجّل كطالب</Link></li>
            <li><Link href="/terms" className="hover:text-brand">الشروط والأحكام</Link></li>
            <li><Link href="/privacy" className="hover:text-brand">سياسة الخصوصية</Link></li>
            <li><Link href="/refund-policy" className="hover:text-brand">سياسة الاسترجاع</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-sm font-extrabold text-slate-900">تواصل معنا</h4>
          <ul className="space-y-2 text-sm text-slate-500">
            <li>support@ufuq.com</li>
            <li>القاهرة، مصر</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-100 py-5 text-center text-xs text-slate-400">
        © 2026 أُفُق — كل الحقوق محفوظة
      </div>
    </footer>
  );
}
