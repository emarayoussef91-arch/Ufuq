import { connection } from "next/server";
import Link from "next/link";
import CourseCard from "@/components/CourseCard";
import { getCategories, getPublishedCourses } from "@/lib/queries";

type SearchParams = Promise<{ q?: string; category?: string }>;

export default async function CoursesPage({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { q = "", category = "" } = await searchParams;
  const [categories, filtered] = await Promise.all([
    getCategories(),
    getPublishedCourses({ q, categorySlug: category || undefined }),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-black text-slate-900">كل الكورسات</h1>
        <p className="mt-2 text-sm text-slate-500">
          {filtered.length.toLocaleString("ar-EG")} كورس متاح — اختار اللي يناسبك وابدأ التعلم
        </p>
      </div>

      <div className="mb-8 flex flex-col gap-4">
        <form action="/courses" className="flex max-w-xl items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2">
          {category && <input type="hidden" name="category" value={category} />}
          <input
            name="q"
            type="search"
            defaultValue={q}
            placeholder="ابحث بالاسم أو الوصف..."
            className="w-full bg-transparent px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400"
          />
          <button type="submit" className="shrink-0 rounded-xl bg-brand px-5 py-2 text-sm font-bold text-white transition hover:bg-brand-dark">
            بحث
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/courses${q ? `?q=${encodeURIComponent(q)}` : ""}`}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${
              !category ? "bg-brand text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-brand hover:text-brand"
            }`}
          >
            الكل
          </Link>
          {categories.map((cat) => {
            const params = new URLSearchParams();
            params.set("category", cat.slug);
            if (q) params.set("q", q);
            return (
              <Link
                key={cat.id}
                href={`/courses?${params.toString()}`}
                className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${
                  category === cat.slug
                    ? "bg-brand text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-brand hover:text-brand"
                }`}
              >
                {cat.icon} {cat.name}
              </Link>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="text-4xl">🔍</div>
          <h2 className="mt-3 text-lg font-extrabold text-slate-900">مفيش كورسات مطابقة</h2>
          <p className="mt-1 text-sm text-slate-500">جرّب كلمة بحث تانية أو اختار تصنيف مختلف</p>
          <Link href="/courses" className="mt-5 inline-block rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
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
