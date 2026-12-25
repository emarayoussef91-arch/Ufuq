import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import { verifyCertificate } from "@/lib/certificates";
import { formatCertificateDate } from "@/lib/certificate-utils";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type Params = Promise<{ code: string }>;

export const metadata: Metadata = {
  title: "التحقق من شهادة | أُفُق",
  description: "تحقق من صحة شهادة صادرة من منصة أُفُق باستخدام كود التحقق أو مسح QR.",
};

function VerifyForm({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <form
      action="/verify"
      method="get"
      className="mx-auto mt-5 flex w-full max-w-md flex-wrap items-center justify-center gap-2"
    >
      <input
        name="code"
        defaultValue={defaultValue}
        required
        placeholder="اكتب كود التحقق أو رقم الشهادة"
        dir="ltr"
        className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold outline-none focus:border-brand"
      />
      <button
        type="submit"
        className="rounded-xl bg-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-brand-dark"
      >
        تحقق
      </button>
    </form>
  );
}

export default async function VerifyCodePage({ params }: { params: Params }) {
  await connection();
  const { code } = await params;
  const cleanCode = decodeURIComponent(code ?? "").trim();
  const configured = isSupabaseConfigured();
  const result = configured ? await verifyCertificate(cleanCode) : { found: false as const };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="text-center">
        <p className="text-xs font-bold text-brand">أُفُق • التحقق من الشهادات</p>
        <h1 className="mt-1 text-2xl font-black text-slate-900">🔎 التحقق من صحة شهادة</h1>
        <p className="mt-1.5 text-sm font-semibold text-slate-500">
          امسح كود QR الموجود على الشهادة أو اكتب كود التحقق / رقم الشهادة للتأكد من إنها صادرة فعلًا من منصة أُفُق.
        </p>
      </div>

      {!configured ? (
        <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-center text-sm font-semibold leading-7 text-amber-800">
          خدمة التحقق من الشهادات هتشتغل أول ما يتم ربط المنصة بقاعدة البيانات.
        </div>
      ) : result.found ? (
        <div
          className={`mt-8 overflow-hidden rounded-3xl border bg-white shadow-sm ${
            result.valid ? "border-emerald-200" : "border-rose-200"
          }`}
        >
          <div
            className={`flex flex-wrap items-center justify-between gap-3 px-6 py-4 ${
              result.valid ? "bg-emerald-50" : "bg-rose-50"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="text-3xl">{result.valid ? "✅" : "⛔"}</span>
              <div>
                <div className={`text-base font-black ${result.valid ? "text-emerald-800" : "text-rose-700"}`}>
                  {result.valid ? "شهادة صحيحة وسارية" : "شهادة ملغاة — غير سارية"}
                </div>
                <div className="text-xs font-semibold text-slate-500">
                  {result.valid
                    ? "البيانات مطابقة لسجلات منصة أُفُق."
                    : "الشهادة دي صادرة من المنصة بس تم إلغاؤها."}
                </div>
              </div>
            </div>
            <Link
              href="/"
              className="rounded-xl border border-white bg-white px-4 py-2 text-xs font-extrabold text-slate-600 hover:border-brand hover:text-brand"
            >
              موقع أُفُق
            </Link>
          </div>

          <dl className="grid gap-0 divide-y divide-slate-100 px-6">
            <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
              <dt className="text-xs font-bold text-slate-500">اسم الطالب</dt>
              <dd className="text-sm font-black text-slate-900">{result.student_name ?? "—"}</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
              <dt className="text-xs font-bold text-slate-500">الكورس</dt>
              <dd className="text-sm font-black text-slate-900">{result.course_title ?? "—"}</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
              <dt className="text-xs font-bold text-slate-500">المدرس</dt>
              <dd className="text-sm font-extrabold text-slate-800">{result.teacher_name ?? "مدرس معتمد"}</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
              <dt className="text-xs font-bold text-slate-500">رقم الشهادة</dt>
              <dd className="font-mono text-sm font-black text-slate-900" dir="ltr">
                {result.certificate_number ?? "—"}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
              <dt className="text-xs font-bold text-slate-500">تاريخ الإصدار</dt>
              <dd className="text-sm font-bold text-slate-800">{formatCertificateDate(result.issued_at, "ar")}</dd>
            </div>
            {result.revoked_at && (
              <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                <dt className="text-xs font-bold text-rose-500">تاريخ الإلغاء</dt>
                <dd className="text-sm font-bold text-rose-600">{formatCertificateDate(result.revoked_at, "ar")}</dd>
              </div>
            )}
          </dl>
        </div>
      ) : (
        <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="text-4xl">🔍</div>
          <h2 className="mt-3 text-lg font-black text-slate-900">مفيش شهادة بالكود ده</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm font-semibold leading-7 text-slate-500">
            تأكد من كتابة كود التحقق بالكامل كما هو مكتوب تحت QR في الشهادة (من غير مسافات زيادة).
            {cleanCode && (
              <>
                {" "}
                الكود اللي اتكتب: <span className="font-mono font-bold text-slate-700" dir="ltr">{cleanCode}</span>
              </>
            )}
          </p>
        </div>
      )}

      <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-center">
        <div className="text-xs font-extrabold text-slate-600">عندك كود تاني؟ اتحقق منه هنا</div>
        <VerifyForm defaultValue={result.found ? "" : cleanCode} />
      </div>
    </div>
  );
}
