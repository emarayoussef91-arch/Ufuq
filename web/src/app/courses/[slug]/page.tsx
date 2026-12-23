import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourseBySlug } from "@/lib/queries";
import { formatDuration, formatMinutes, formatPrice } from "@/lib/format";

type Params = Promise<{ slug: string }>;

export default async function CoursePage({ params }: { params: Params }) {
  await connection();
  const { slug } = await params;
  const course = await getCourseBySlug(slug);
  if (!course) notFound();

  const { teacher, category, sections, lessons_count, total_minutes } = course;

  return (
    <div>
      {/* Hero */}
      <section className="bg-slate-900 text-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-3 md:py-14">
          <div className="md:col-span-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <Link href="/courses" className="rounded-full bg-white/10 px-3 py-1 text-indigo-100 hover:bg-white/20">
                الكورسات
              </Link>
              {category && (
                <Link
                  href={`/courses?category=${category.slug}`}
                  className="rounded-full bg-white/10 px-3 py-1 text-indigo-100 hover:bg-white/20"
                >
                  {category.icon} {category.name}
                </Link>
              )}
            </div>

            <h1 className="mt-4 text-3xl font-black leading-[1.3] md:text-4xl">{course.title}</h1>
            <p className="mt-4 max-w-2xl whitespace-pre-line text-base leading-8 text-slate-300">{course.description}</p>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-slate-300">
              <span>📚 {lessons_count} درس</span>
              <span>⏱️ {formatMinutes(total_minutes)}</span>
              <span>📁 {sections.length} أقسام</span>
            </div>

            {teacher && (
              <Link href={`/teachers/${teacher.id}`} className="mt-6 inline-flex items-center gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10 transition hover:bg-white/10">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-brand to-violet-600 font-black">
                  {teacher.full_name.slice(0, 1)}
                </span>
                <span>
                  <span className="block text-sm font-extrabold">{teacher.full_name}</span>
                  <span className="text-xs text-slate-400">
                    {teacher.subject ?? "مدرس"}{teacher.experience_years ? ` • ${teacher.experience_years} سنة خبرة` : ""}
                  </span>
                </span>
              </Link>
            )}
          </div>

          {/* Buy card */}
          <aside className="md:pt-2">
            <div className="overflow-hidden rounded-3xl bg-white text-slate-900 shadow-2xl">
              <div className="flex h-44 items-center justify-center bg-gradient-to-br from-indigo-500 to-violet-600">
                {course.thumbnail_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={course.thumbnail_url} alt={course.title} className="h-full w-full object-cover" />
                ) : (
                  <span className="text-6xl font-black text-white/25">{course.title.slice(0, 1)}</span>
                )}
              </div>
              <div className="p-6">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black">{formatPrice(Number(course.price))}</span>
                </div>

                <Link
                  href={`/checkout/${course.slug}`}
                  className="mt-5 block rounded-xl bg-brand px-6 py-3.5 text-center text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-brand-dark"
                >
                  اشترِ الكورس الآن
                </Link>
                <p className="mt-3 text-center text-xs font-semibold text-slate-400">
                  💳 دفع آمن — الكورس يفتح فور تأكيد الدفع
                </p>

                <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-5 text-sm font-semibold text-slate-600">
                  <li className="flex items-center justify-between"><span>⏱️ مدة الكورس</span><span className="font-bold text-slate-900">{formatMinutes(total_minutes)}</span></li>
                  <li className="flex items-center justify-between"><span>📚 عدد الدروس</span><span className="font-bold text-slate-900">{lessons_count} درس</span></li>
                  <li className="flex items-center justify-between"><span>📁 الأقسام</span><span className="font-bold text-slate-900">{sections.length} أقسام</span></li>
                  <li className="flex items-center justify-between"><span>♾️ صلاحية الوصول</span><span className="font-bold text-slate-900">مدى الحياة</span></li>
                </ul>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-3">
        <div className="space-y-8 md:col-span-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-xl font-black text-slate-900">محتوى الكورس</h2>
            <p className="mt-1 text-xs font-bold text-slate-500">
              {sections.length} أقسام • {lessons_count} درس
            </p>

            {sections.length === 0 ? (
              <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">لسه مفيش دروس مضافة في الكورس ده.</p>
            ) : (
              <div className="mt-5 space-y-4">
                {sections.map((section, index) => (
                  <div key={section.id} className="overflow-hidden rounded-2xl border border-slate-200">
                    <div className="flex items-center justify-between bg-slate-50 px-4 py-3">
                      <h3 className="text-sm font-extrabold text-slate-900">
                        <span className="ml-1 text-brand">{String(index + 1).padStart(2, "0")}</span> {section.title}
                      </h3>
                      <span className="text-xs font-semibold text-slate-400">{section.lessons.length} دروس</span>
                    </div>
                    <ul className="divide-y divide-slate-100">
                      {section.lessons.map((lesson) => (
                        <li key={lesson.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className="text-base">{lesson.type === "video" ? "▶️" : lesson.type === "pdf" ? "📄" : "📝"}</span>
                            <span className="truncate font-semibold text-slate-700">{lesson.title}</span>
                            {lesson.is_free_preview && (
                              <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-600">
                                معاينة مجانية
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 text-xs font-semibold text-slate-400">
                            {lesson.duration_seconds ? formatDuration(lesson.duration_seconds) : lesson.type === "pdf" ? "ملف" : "—"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {teacher && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-xl font-black text-slate-900">المدرس</h2>
              <div className="mt-4 flex flex-wrap items-start gap-4">
                <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-violet-600 text-2xl font-black text-white">
                  {teacher.full_name.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-lg font-extrabold text-slate-900">{teacher.full_name}</h3>
                  <p className="text-xs font-bold text-brand">{teacher.subject ?? "مدرس"}</p>
                  <p className="mt-2 text-sm leading-7 text-slate-600">{teacher.bio}</p>
                  <Link href={`/teachers/${teacher.id}`} className="mt-3 inline-block text-sm font-bold text-brand hover:underline">
                    شوف كل كورسات المدرس ←
                  </Link>
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h3 className="text-base font-extrabold text-slate-900">الكورس يشمل</h3>
            <ul className="mt-4 space-y-3 text-sm font-semibold text-slate-600">
              <li className="flex items-center gap-2">✅ فيديوهات بجودة عالية</li>
              <li className="flex items-center gap-2">✅ ملفات PDF وتدريبات</li>
              <li className="flex items-center gap-2">✅ وصول مدى الحياة</li>
              <li className="flex items-center gap-2">✅ مشاهدة من الموبايل والكمبيوتر</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <h3 className="text-sm font-extrabold text-amber-900">💡 محتاج مساعدة في الشراء؟</h3>
            <p className="mt-2 text-xs leading-6 text-amber-800">
              تقدر تدفع بفودافون كاش أو إنستاباي أو تحويل بنكي. فريق أُفُق يراجع الإيصال ويفعّل الكورس في أسرع وقت.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
