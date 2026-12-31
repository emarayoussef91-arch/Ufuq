import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";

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
            <span className="text-white">التحقق من شهادة</span>
          </nav>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11.5px] font-bold text-[#8df2e3]">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-uf-teal" />
            أُفُق • التحقق من الشهادات
          </span>
          <h1 className="mt-4 text-[clamp(1.7rem,3.8vw,2.4rem)] font-extrabold leading-[1.35] text-white">
            التحقق من صحة شهادة
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm font-medium leading-[1.9] text-[#b6c5db]">
            كل شهادة صادرة من منصة أُفُق ليها كود تحقق فريد و QR. اكتب الكود اللي تحت الـ QR (أو امسح
            الكود بموبايلك) عشان تتأكد من صحة الشهادة وبياناتها.
          </p>

          <form
            action="/verify"
            method="get"
            className="mx-auto mt-7 flex w-full max-w-lg flex-wrap items-center justify-center gap-2 rounded-uf-xl border border-white/15 bg-white/[0.08] p-2.5 backdrop-blur-xl"
          >
            <label htmlFor="verify-code-home" className="sr-only">
              كود التحقق
            </label>
            <input
              id="verify-code-home"
              name="code"
              required
              autoFocus
              placeholder="اكتب كود التحقق هنا..."
              dir="ltr"
              className="min-w-0 flex-1 rounded-[12px] border border-white/10 bg-white/[0.08] px-4 py-3 text-sm font-semibold text-white outline-none transition placeholder:text-[#8fa4c4] focus:border-uf-teal/60 focus:bg-white/[0.12]"
            />
            <button
              type="submit"
              className="inline-flex h-12 shrink-0 items-center rounded-[12px] bg-uf-brand px-6 text-sm font-extrabold text-white shadow-[0_12px_26px_-12px_rgba(36,107,253,.8)] transition-[transform,background-color] duration-200 hover:-translate-y-px hover:bg-uf-brand-hover"
            >
              تحقق الآن
            </button>
          </form>
        </div>
      </section>

      <div className="mx-auto max-w-2xl px-4 py-9 sm:px-6 sm:py-11">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 text-center shadow-uf-xs">
            <div
              aria-hidden="true"
              className="mx-auto grid h-12 w-12 place-items-center rounded-uf-lg bg-uf-brand-soft text-uf-brand-ink"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-6 w-6"
              >
                <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
                <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
                <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
                <path d="M14 14h2.5v2.5H14zM18.5 18.5H21V21h-2.5zM14 20.5h2.5M20.5 14v2.5" />
              </svg>
            </div>
            <div className="mt-3 text-sm font-extrabold text-uf-ink">امسح الـ QR</div>
            <p className="mt-1.5 text-xs font-medium leading-[1.8] text-uf-ink-2">
              بكاميرا الموبايل هيوديك على طول لصفحة التحقق من الشهادة.
            </p>
          </div>
          <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-5 text-center shadow-uf-xs">
            <div
              aria-hidden="true"
              className="mx-auto grid h-12 w-12 place-items-center rounded-uf-lg bg-uf-teal-soft text-uf-teal-ink"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-6 w-6"
              >
                <path d="M12 3 5 6v5.5c0 4.3 2.9 7.4 7 9.5 4.1-2.1 7-5.2 7-9.5V6l-7-3Z" />
                <path d="m9 12.2 2.2 2.2L15.2 10" />
              </svg>
            </div>
            <div className="mt-3 text-sm font-extrabold text-uf-ink">تحقق آمن</div>
            <p className="mt-1.5 text-xs font-medium leading-[1.8] text-uf-ink-2">
              الصفحة بتعرض بيانات الشهادة الأساسية بس (الطالب، الكورس، المدرس، التاريخ، الحالة).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
