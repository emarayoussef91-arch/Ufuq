import type { Metadata } from "next";
import Link from "next/link";
import CourseCard from "@/components/CourseCard";
import CategoryIcon from "@/components/CategoryIcon";
import { getPublicCategories, getPublicPublishedCourses } from "@/lib/public-queries";
import { filterPublicCourses } from "@/lib/public-filter";
import { formatCoursesCount } from "@/lib/format";
import { SITE_NAME } from "@/lib/site-url";

export const revalidate = 60;

type SearchParams = Promise<{ q?: string; category?: string }>;

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const { category = "", q = "" } = await searchParams;
  const categories = category ? await getPublicCategories() : [];
  const activeCat = categories.find((c) => c.slug === category);

  const title = activeCat
    ? `كورسات ${activeCat.name} | ${SITE_NAME}`
    : q.trim()
      ? `نتائج البحث: ${q.trim()} | ${SITE_NAME}`
      : `كل الكورسات | ${SITE_NAME}`;

  const description = activeCat
    ? `تصفّح كورسات ${activeCat.name} المتاحة على منصة أُفُق من أفضل المدرسين المعتمدين.`
    : "تصفّح جميع الكورسات المنشورة على منصة أُفُق وابحث حسب المادة أو اسم الكورس.";

  return {
    title,
    description,
    alternates: { canonical: activeCat ? `/courses?category=${encodeURIComponent(activeCat.slug)}` : "/courses" },
    robots: q.trim() ? { index: false, follow: true } : undefined,
  };
}

export default async function CoursesPage({ searchParams }: { searchParams: SearchParams }) {
  const { q = "", category = "" } = await searchParams;
  const [categories, courses] = await Promise.all([
    getPublicCategories(),
    getPublicPublishedCourses(),
  ]);
  const filtered = filterPublicCourses(courses, categories, {
    q,
    categorySlug: category || undefined,
  });

  const activeCategory = categories.find((c) => c.slug === category);

  return (
    <div className="bg-uf-canvas">
      {/* Compact navy header band */}
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-6xl px-4 pb-9 pt-9 sm:px-6 sm:pb-11 sm:pt-11">
          <nav aria-label="مسار التصفح" className="flex items-center gap-2 text-xs font-semibold text-[#a9b8d0]">
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">الكورسات</span>
          </nav>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h1 className="text-[clamp(1.8rem,4vw,2.6rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
                {activeCategory ? `كورسات ${activeCategory.name}` : "كل الكورسات"}
              </h1>
              <p className="mt-2 text-sm font-medium leading-[1.85] text-[#a9b8d0]">
                {formatCoursesCount(filtered.length, "لا توجد كورسات مطابقة حاليًا")}
                {filtered.length > 0 ? " — اختار اللي يناسبك وابدأ التعلم" : ""}
              </p>
            </div>
            <span className="hidden items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-bold text-[#cbd8ef] backdrop-blur sm:inline-flex">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-uf-teal" />
              {formatCoursesCount(courses.length)} على المنصة
            </span>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8 flex flex-col gap-4">
          <form
            action="/courses"
            role="search"
            aria-label="البحث في الكورسات"
            className="flex max-w-xl items-center gap-2 rounded-uf-lg border border-uf-border-strong bg-uf-surface p-2 shadow-uf-sm transition-[border-color,box-shadow] duration-200 focus-within:border-uf-brand focus-within:ring-4 focus-within:ring-uf-brand/15"
          >
            {category && <input type="hidden" name="category" value={category} />}
            <label htmlFor="courses-search" className="sr-only">
              ابحث بالاسم أو الوصف
            </label>
            <span aria-hidden="true" className="ps-2 text-uf-ink-3">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" className="h-[18px] w-[18px]">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4.5 4.5" />
              </svg>
            </span>
            <input
              id="courses-search"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="ابحث بالاسم أو الوصف..."
              className="min-w-0 w-full bg-transparent px-1.5 py-2.5 text-sm font-medium text-uf-ink outline-none placeholder:text-uf-ink-3"
            />
            <button
              type="submit"
              className="inline-flex h-10 shrink-0 items-center rounded-[11px] bg-uf-brand px-5 text-sm font-bold text-white shadow-[0_10px_22px_-12px_rgba(36,107,253,.7)] transition-[transform,background-color] duration-200 hover:-translate-y-px hover:bg-uf-brand-hover"
            >
              بحث
            </button>
          </form>

          <nav aria-label="تصفية حسب المادة" className="flex flex-wrap gap-2">
            <Link
              href={`/courses${q ? `?q=${encodeURIComponent(q)}` : ""}`}
              aria-current={!category ? "page" : undefined}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-bold transition-[border-color,background-color,color,box-shadow] duration-200 ${
                !category
                  ? "border border-transparent bg-uf-brand text-white shadow-[0_8px_18px_-10px_rgba(36,107,253,.7)]"
                  : "border border-uf-border bg-uf-surface text-uf-ink-2 shadow-uf-xs hover:border-uf-brand hover:text-uf-brand-ink"
              }`}
            >
              الكل
            </Link>
            {categories.map((cat) => {
              const params = new URLSearchParams();
              params.set("category", cat.slug);
              if (q) params.set("q", q);
              const isActive = category === cat.slug;
              return (
                <Link
                  key={cat.id}
                  href={`/courses?${params.toString()}`}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-bold transition-[border-color,background-color,color,box-shadow] duration-200 ${
                    isActive
                      ? "border border-transparent bg-uf-brand text-white shadow-[0_8px_18px_-10px_rgba(36,107,253,.7)]"
                      : "border border-uf-border bg-uf-surface text-uf-ink-2 shadow-uf-xs hover:border-uf-brand hover:text-uf-brand-ink"
                  }`}
                >
                  <CategoryIcon icon={cat.icon} slug={cat.slug} className="h-4 w-4" />
                  <span>{cat.name}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-12 text-center shadow-uf-xs">
            <div aria-hidden="true" className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-brand-soft text-uf-brand-ink">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" className="h-6 w-6">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4.5 4.5" />
              </svg>
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-uf-ink">مفيش كورسات مطابقة</h2>
            <p className="mt-1 text-sm font-medium text-uf-ink-2">جرّب كلمة بحث تانية أو اختار تصنيف مختلف</p>
            <Link
              href="/courses"
              className="mt-5 inline-flex h-11 items-center rounded-[14px] bg-uf-brand px-6 text-sm font-bold text-white shadow-[0_12px_26px_-14px_rgba(36,107,253,.75)] transition-colors hover:bg-uf-brand-hover"
            >
              عرض كل الكورسات
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
