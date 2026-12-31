import type { Metadata } from "next";
import Link from "next/link";
import CourseCard from "@/components/courses/CourseCard";
import CategoryIcon from "@/components/shared/CategoryIcon";
import Icon from "@/components/ui/Icon";
import { getPublicCategories, getPublicPublishedCourses } from "@/lib/services/public-queries";
import { filterPublicCourses } from "@/lib/utils/public-filter";
import { formatCoursesCount } from "@/lib/utils/format";
import { SITE_NAME } from "@/lib/utils/site-url";
import type { CourseCardData } from "@/lib/types";

export const revalidate = 60;

type SearchParams = Promise<{ q?: string; category?: string; sort?: string }>;

type SortKey = "newest" | "price-asc" | "price-desc" | "lessons-desc";

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: "newest", label: "الأحدث" },
  { value: "price-asc", label: "الأقل سعرًا" },
  { value: "price-desc", label: "الأعلى سعرًا" },
  { value: "lessons-desc", label: "الأكثر دروسًا" },
];

function resolveSort(value?: string): SortKey {
  return SORT_OPTIONS.some((option) => option.value === value) ? (value as SortKey) : "newest";
}

function newestTime(course: CourseCardData): number {
  const raw = course.published_at ?? course.created_at;
  const time = raw ? new Date(raw).getTime() : 0;
  return Number.isFinite(time) ? time : 0;
}

function sortCourses(courses: CourseCardData[], sort: SortKey): CourseCardData[] {
  const list = [...courses];
  if (sort === "price-asc")
    return list.sort((a, b) => Number(a.price) - Number(b.price) || newestTime(b) - newestTime(a));
  if (sort === "price-desc")
    return list.sort((a, b) => Number(b.price) - Number(a.price) || newestTime(b) - newestTime(a));
  if (sort === "lessons-desc") {
    return list.sort((a, b) => b.lessons_count - a.lessons_count || newestTime(b) - newestTime(a));
  }
  return list.sort((a, b) => newestTime(b) - newestTime(a));
}

function coursesHref(params: { q?: string; category?: string; sort?: SortKey }): string {
  const query = new URLSearchParams();
  if (params.q?.trim()) query.set("q", params.q.trim());
  if (params.category) query.set("category", params.category);
  if (params.sort && params.sort !== "newest") query.set("sort", params.sort);
  const qs = query.toString();
  return qs ? `/courses?${qs}` : "/courses";
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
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
    alternates: {
      canonical: activeCat ? `/courses?category=${encodeURIComponent(activeCat.slug)}` : "/courses",
    },
    robots: q.trim() ? { index: false, follow: true } : undefined,
  };
}

export default async function CoursesPage({ searchParams }: { searchParams: SearchParams }) {
  const { q = "", category = "", sort: rawSort } = await searchParams;
  const sort = resolveSort(rawSort);
  const cleanQuery = q.trim();
  const [categories, courses] = await Promise.all([
    getPublicCategories(),
    getPublicPublishedCourses(),
  ]);
  const filtered = sortCourses(
    filterPublicCourses(courses, categories, {
      q,
      categorySlug: category || undefined,
    }),
    sort,
  );

  const activeCategory = categories.find((c) => c.slug === category);

  return (
    <div className="bg-uf-canvas">
      {/* Compact navy header band */}
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-6xl px-4 pb-9 pt-9 sm:px-6 sm:pb-11 sm:pt-11">
          <nav
            aria-label="مسار التصفح"
            className="flex items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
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
            {sort !== "newest" && <input type="hidden" name="sort" value={sort} />}
            <label htmlFor="courses-search" className="sr-only">
              ابحث بالاسم أو الوصف
            </label>
            <span aria-hidden="true" className="ps-2 text-uf-ink-3">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.9}
                strokeLinecap="round"
                className="h-[18px] w-[18px]"
              >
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
              href={coursesHref({ q: cleanQuery, sort })}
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
              const isActive = category === cat.slug;
              return (
                <Link
                  key={cat.id}
                  href={coursesHref({ q: cleanQuery, category: cat.slug, sort })}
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

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-uf-ink-3">
                <Icon name="layers" className="h-4 w-4" />
                ترتيب:
              </span>
              <nav aria-label="ترتيب الكورسات" className="flex flex-wrap gap-1.5">
                {SORT_OPTIONS.map((option) => {
                  const active = sort === option.value;
                  return (
                    <Link
                      key={option.value}
                      href={coursesHref({
                        q: cleanQuery,
                        category: category || undefined,
                        sort: option.value,
                      })}
                      aria-current={active ? "true" : undefined}
                      className={`inline-flex min-h-[36px] items-center rounded-full px-3 py-1 text-xs font-bold transition-[border-color,background-color,color] duration-200 ${
                        active
                          ? "border border-uf-brand/30 bg-uf-brand-soft text-uf-brand-ink"
                          : "border border-uf-border bg-uf-surface text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
                      }`}
                    >
                      {option.label}
                    </Link>
                  );
                })}
              </nav>
            </div>
            <span className="text-[11.5px] font-bold text-uf-ink-3">
              {formatCoursesCount(filtered.length, "لا توجد نتائج")}
            </span>
          </div>

          {(cleanQuery || activeCategory) && (
            <div className="flex flex-wrap items-center gap-2 rounded-uf-lg border border-uf-border bg-uf-surface px-3.5 py-2.5 text-xs font-bold text-uf-ink-2 shadow-uf-xs">
              <span className="text-uf-ink-3">الفلاتر النشطة:</span>
              {cleanQuery && (
                <Link
                  href={coursesHref({ category: category || undefined, sort })}
                  aria-label={`مسح البحث: ${cleanQuery}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-uf-brand-soft px-2.5 py-1 text-uf-brand-ink transition-colors hover:bg-uf-brand hover:text-white"
                >
                  بحث: {cleanQuery}
                  <span aria-hidden="true">×</span>
                </Link>
              )}
              {activeCategory && (
                <Link
                  href={coursesHref({ q: cleanQuery, sort })}
                  aria-label={`مسح تصنيف: ${activeCategory.name}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-uf-teal-soft px-2.5 py-1 text-uf-teal-ink transition-colors hover:bg-uf-teal hover:text-white"
                >
                  {activeCategory.name}
                  <span aria-hidden="true">×</span>
                </Link>
              )}
              <Link
                href="/courses"
                className="ms-auto text-uf-ink-3 underline decoration-uf-border-strong underline-offset-4 transition-colors hover:text-uf-ink"
              >
                مسح الكل
              </Link>
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-12 text-center shadow-uf-xs">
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
            <h2 className="mt-4 text-lg font-extrabold text-uf-ink">مفيش كورسات مطابقة</h2>
            <p className="mt-1 text-sm font-medium text-uf-ink-2">
              جرّب كلمة بحث تانية أو اختار تصنيف مختلف
            </p>
            <Link
              href="/courses"
              className="mt-5 inline-flex h-11 items-center rounded-[14px] bg-uf-brand px-6 text-sm font-bold text-white shadow-[0_12px_26px_-14px_rgba(36,107,253,.75)] transition-colors hover:bg-uf-brand-hover"
            >
              عرض كل الكورسات
            </Link>
          </div>
        ) : (
          <div className="uf-stagger grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
