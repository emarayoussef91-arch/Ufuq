import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

type Search = Promise<{ code?: string }>;

export const metadata: Metadata = {
  title: "التحقق من شهادة | أُفُق",
  description: "تحقق من صحة شهادة صادرة من منصة أُفُق باستخدام كود التحقق أو مسح QR.",
};

export default async function VerifyPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const { code } = await searchParams;
  const clean = (code ?? "").trim();
  if (clean) redirect(`/verify/${encodeURIComponent(clean)}`);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="text-center">
        <p className="text-xs font-bold text-brand">أُفُق • التحقق من الشهادات</p>
        <h1 className="mt-1 text-2xl font-black text-slate-900">🔎 التحقق من صحة شهادة</h1>
        <p className="mx-auto mt-2 max-w-lg text-sm font-semibold leading-7 text-slate-500">
          كل شهادة صادرة من منصة أُفُق ليها كود تحقق فريد و QR. اكتب الكود اللي تحت الـ QR (أو امسح الكود بموبايلك) عشان
          تتأكد من صحة الشهادة وبياناتها.
        </p>
      </div>

      <form
        action="/verify"
        method="get"
        className="mx-auto mt-7 flex w-full max-w-lg flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <input
          name="code"
          required
          autoFocus
          placeholder="اكتب كود التحقق هنا..."
          dir="ltr"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-brand focus:bg-white"
        />
        <button
          type="submit"
          className="rounded-xl bg-brand px-6 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-brand-dark"
        >
          تحقق الآن
        </button>
      </form>

      <div className="mx-auto mt-8 grid max-w-lg gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
          <div className="text-2xl">📱</div>
          <div className="mt-1 text-xs font-extrabold text-slate-700">امسح الـ QR</div>
          <p className="mt-1 text-[11px] font-semibold leading-5 text-slate-500">
            بكاميرا الموبايل هيوديك على طول لصفحة التحقق من الشهادة.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
          <div className="text-2xl">🔐</div>
          <div className="mt-1 text-xs font-extrabold text-slate-700">تحقق آمن</div>
          <p className="mt-1 text-[11px] font-semibold leading-5 text-slate-500">
            الصفحة بتعرض بيانات الشهادة الأساسية بس (الطالب، الكورس، المدرس، التاريخ، الحالة).
          </p>
        </div>
      </div>
    </div>
  );
}
