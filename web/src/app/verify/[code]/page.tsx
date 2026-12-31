import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import { verifyCertificate } from "@/lib/services/certificates";
import { formatCertificateDate } from "@/lib/utils/certificate-utils";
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
      className="mx-auto mt-4 flex w-full max-w-md flex-wrap items-center justify-center gap-2"
    >
      <label htmlFor="verify-code-again" className="sr-only">
        كود التحقق أو رقم الشهادة
      </label>
      <input
        id="verify-code-again"
        name="code"
        defaultValue={defaultValue}
        required
        placeholder="اكتب كود التحقق أو رقم الشهادة"
        dir="ltr"
        className="min-w-0 flex-1 rounded-[12px] border border-uf-border-strong bg-uf-surface px-4 py-2.5 text-sm font-semibold text-uf-ink outline-none transition placeholder:text-uf-ink-3 focus:border-uf-brand focus:ring-4 focus:ring-uf-brand/15"
      />
      <button
        type="submit"
        className="inline-flex h-[42px] shrink-0 items-center rounded-[12px] bg-uf-brand px-5 text-xs font-extrabold text-white shadow-[0_10px_22px_-12px_rgba(36,107,253,.7)] transition-colors hover:bg-uf-brand-hover"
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
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-2xl px-4 pb-10 pt-10 text-center sm:px-6 sm:pb-12 sm:pt-12">
          <nav
            aria-label="مسار التصفح"
            className="mb-5 flex items-center justify-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/verify" className="rounded transition-colors hover:text-white">
              التحقق من شهادة
            </Link>
          </nav>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11.5px] font-bold text-[#8df2e3]">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-uf-teal" />
            أُفُق • التحقق من الشهادات
          </span>
          <h1 className="mt-4 text-[clamp(1.7rem,3.8vw,2.4rem)] font-extrabold leading-[1.35] text-white">
            التحقق من صحة شهادة
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm font-medium leading-[1.9] text-[#b6c5db]">
            امسح كود QR الموجود على الشهادة أو اكتب كود التحقق / رقم الشهادة للتأكد من إنها صادرة
            فعلًا من منصة أُفُق.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-2xl px-4 py-9 sm:px-6 sm:py-11">
        {!configured ? (
          <div className="rounded-uf-xl border border-uf-warning/25 bg-uf-warning-soft p-6 text-center text-sm font-semibold leading-[1.9] text-uf-warning">
            خدمة التحقق من الشهادات هتشتغل أول ما يتم ربط المنصة بقاعدة البيانات.
          </div>
        ) : result.found ? (
          <div
            className={`overflow-hidden rounded-uf-2xl border bg-uf-surface shadow-uf-sm ${
              result.valid ? "border-uf-teal/40" : "border-uf-danger/35"
            }`}
          >
            <div
              className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6 ${
                result.valid ? "bg-uf-teal-soft" : "bg-uf-danger-soft"
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-uf-lg ${
                    result.valid ? "bg-uf-teal text-white" : "bg-uf-danger-solid text-white"
                  }`}
                >
                  {result.valid ? (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-5 w-5"
                    >
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-5 w-5"
                    >
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  )}
                </span>
                <div>
                  <div
                    className={`text-base font-extrabold ${result.valid ? "text-uf-teal-ink" : "text-uf-danger"}`}
                  >
                    {result.valid ? "شهادة صحيحة وسارية" : "شهادة ملغاة — غير سارية"}
                  </div>
                  <div className="text-xs font-semibold text-uf-ink-2">
                    {result.valid
                      ? "البيانات مطابقة لسجلات منصة أُفُق."
                      : "الشهادة دي صادرة من المنصة بس تم إلغاؤها."}
                  </div>
                </div>
              </div>
              <Link
                href="/"
                className="inline-flex h-9 items-center rounded-full border border-uf-border-strong bg-uf-surface px-4 text-xs font-extrabold text-uf-ink-2 shadow-uf-xs transition-colors hover:border-uf-brand hover:text-uf-brand-ink"
              >
                موقع أُفُق
              </Link>
            </div>

            <dl className="divide-y divide-uf-border px-5 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                <dt className="text-xs font-bold text-uf-ink-3">اسم الطالب</dt>
                <dd className="text-sm font-extrabold text-uf-ink">{result.student_name ?? "—"}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                <dt className="text-xs font-bold text-uf-ink-3">الكورس</dt>
                <dd className="text-sm font-extrabold text-uf-ink">{result.course_title ?? "—"}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                <dt className="text-xs font-bold text-uf-ink-3">المدرس</dt>
                <dd className="text-sm font-bold text-uf-ink">
                  {result.teacher_name ?? "مدرس معتمد"}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                <dt className="text-xs font-bold text-uf-ink-3">رقم الشهادة</dt>
                <dd className="font-mono text-sm font-extrabold text-uf-ink" dir="ltr">
                  {result.certificate_number ?? "—"}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                <dt className="text-xs font-bold text-uf-ink-3">تاريخ الإصدار</dt>
                <dd className="text-sm font-bold text-uf-ink">
                  {formatCertificateDate(result.issued_at, "ar")}
                </dd>
              </div>
              {result.revoked_at && (
                <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                  <dt className="text-xs font-bold text-uf-danger">تاريخ الإلغاء</dt>
                  <dd className="text-sm font-bold text-uf-danger">
                    {formatCertificateDate(result.revoked_at, "ar")}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        ) : (
          <div className="rounded-uf-2xl border border-uf-border bg-uf-surface p-7 text-center shadow-uf-sm sm:p-9">
            <div
              aria-hidden="true"
              className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-brand-soft text-uf-brand-ink"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                className="h-6 w-6"
              >
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4.5 4.5" />
              </svg>
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-uf-ink">مفيش شهادة بالكود ده</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm font-medium leading-[1.9] text-uf-ink-2">
              تأكد من كتابة كود التحقق بالكامل كما هو مكتوب تحت QR في الشهادة (من غير مسافات زيادة).
              {cleanCode && (
                <>
                  {" "}
                  الكود اللي اتكتب:{" "}
                  <span className="font-mono font-bold text-uf-ink" dir="ltr">
                    {cleanCode}
                  </span>
                </>
              )}
            </p>
          </div>
        )}

        <div className="mt-6 rounded-uf-xl border border-uf-border bg-uf-surface p-5 text-center shadow-uf-xs">
          <div className="text-xs font-extrabold text-uf-ink-2">عندك كود تاني؟ اتحقق منه هنا</div>
          <VerifyForm defaultValue={result.found ? "" : cleanCode} />
        </div>
      </div>
    </div>
  );
}
