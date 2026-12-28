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
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-black text-slate-900">
          {activeCategory ? `كورسات ${activeCategory.name}` : "كل الكورسات"}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {formatCoursesCount(filtered.length, "لا توجد كورسات مطابقة حاليًا")}
          {filtered.length > 0 ? " — اختار اللي يناسبك وابدأ التعلم" : ""}
        </p>
      </div>

      <div className="mb-8 flex flex-col gap-4">
        <form action="/courses" role="search" aria-label="البحث في الكورسات" className="flex max-w-xl items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15">
          {category && <input type="hidden" name="category" value={category} />}
          <label htmlFor="courses-search" className="sr-only">
            ابحث بالاسم أو الوصف
          </label>
          <input
            id="courses-search"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="ابحث بالاسم أو الوصف..."
            className="min-w-0 w-full bg-transparent px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-500"
          />
          <button type="submit" className="btn-primary min-h-[40px] shrink-0 rounded-xl px-5 py-2 text-sm font-bold">
            بحث
          </button>
        </form>

        <nav aria-label="تصفية حسب المادة" className="flex flex-wrap gap-2">
          <Link
            href={`/courses${q ? `?q=${encodeURIComponent(q)}` : ""}`}
            aria-current={!category ? "page" : undefined}
            className={`inline-flex min-h-[40px] items-center rounded-full px-4 py-1.5 text-sm font-bold transition ${
              !category ? "bg-brand text-white shadow-sm shadow-brand/25" : "border border-slate-200 bg-white text-slate-700 hover:border-brand hover:text-brand"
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
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-bold transition ${
                  isActive
                    ? "bg-brand text-white shadow-sm shadow-brand/25"
                    : "border border-slate-200 bg-white text-slate-700 hover:border-brand hover:text-brand"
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
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div aria-hidden="true" className="text-4xl">🔍</div>
          <h2 className="mt-3 text-lg font-extrabold text-slate-900">مفيش كورسات مطابقة</h2>
          <p className="mt-1 text-sm text-slate-600">جرّب كلمة بحث تانية أو اختار تصنيف مختلف</p>
          <Link href="/courses" className="btn-primary mt-5 inline-block rounded-xl px-6 py-2.5 text-sm font-bold">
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
  );
}
