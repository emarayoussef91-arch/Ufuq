import type { Metadata } from "next";
import Link from "next/link";
import CourseCard from "@/components/CourseCard";
import CategoryIcon from "@/components/CategoryIcon";
import JsonLd from "@/components/JsonLd";
import TeacherAvatar from "@/components/TeacherAvatar";
import {
  getPublicCategories,
  getPublicPublishedCourses,
  getPublicTeachers,
} from "@/lib/public-queries";
import {
  formatCoursesCount,
  formatInstructorName,
  formatLessonsCount,
  formatNumber,
  formatYearsCount,
} from "@/lib/format";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, absoluteUrl, getSiteUrl } from "@/lib/site-url";

export const revalidate = 60;

export const metadata: Metadata = {
  title: `${SITE_NAME} | ${SITE_TAGLINE}`,
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

export default async function Home() {
  const [categories, courses, teachers] = await Promise.all([
    getPublicCategories(),
    getPublicPublishedCourses(),
    getPublicTeachers(),
  ]);
  const featured = courses.slice(0, 6);

  const organizationLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    alternateName: "Ufuq",
    url: getSiteUrl(),
    logo: absoluteUrl("/og.png"),
    description: SITE_DESCRIPTION,
  };

  return (
    <div>
      <JsonLd data={organizationLd} />

      {/* Hero */}
      <section className="hero-glow relative overflow-hidden text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-2 md:py-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold text-indigo-100 ring-1 ring-white/25">
              <span aria-hidden="true">✨</span> منصة تعليمية — اتعلم من أفضل المدرسين
            </span>
            <h1 className="mt-5 text-3xl font-black leading-[1.25] sm:text-4xl md:text-5xl md:leading-[1.2]">
              وسّع أُفُق معرفتك
              <br />
              <span className="text-amber-300">واتعلم من الأفضل</span>
            </h1>
            <p className="mt-4 max-w-lg text-base leading-8 text-indigo-50 md:text-lg">
              كورسات فيديو وملفات وتدريبات في كل المواد، بأسلوب مبسط ومتابعة مستمرة. اختار كورسك وابدأ رحلتك في أي وقت ومن أي مكان.
            </p>

            <form action="/courses" role="search" aria-label="البحث عن الكورسات" className="mt-6 flex max-w-lg items-center gap-2 rounded-2xl bg-white p-2 shadow-2xl shadow-indigo-950/30">
              <label htmlFor="home-search" className="sr-only">
                ابحث عن كورس أو مادة أو مدرس
              </label>
              <input
                id="home-search"
                name="q"
                type="search"
                placeholder="ابحث عن كورس أو مادة أو مدرس..."
                className="min-w-0 w-full bg-transparent px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="min-h-[42px] shrink-0 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition hover:bg-brand-dark"
              >
                ابحث
              </button>
            </form>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/courses"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-amber-400 px-6 py-3 text-sm font-extrabold text-amber-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
              >
                تصفّح الكورسات
              </Link>
              <Link
                href="/register?role=teacher"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-white/35 bg-white/10 px-6 py-3 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
              >
                سجّل كمدرس
              </Link>
            </div>
          </div>

          <div className="relative hidden md:block">
            <div className="rounded-3xl border border-white/20 bg-white/10 p-5 shadow-2xl backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-indigo-50">أحدث الكورسات</span>
                <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-extrabold text-amber-950">جديد</span>
              </div>
              <div className="mt-4 space-y-3">
                {featured.slice(0, 3).map((c, i) => (
                  <Link
                    key={c.id}
                    href={`/courses/${c.slug}`}
                    className="flex items-center gap-3 rounded-2xl bg-white/10 p-3 transition hover:bg-white/20"
                  >
                    <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-600 text-lg font-black text-white">
                      {formatNumber(i + 1)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-extrabold text-white"><bdi>{c.title}</bdi></span>
                      <span className="mt-0.5 block text-xs font-semibold text-indigo-100">
                        {c.lessons_count > 0 ? formatLessonsCount(c.lessons_count) : "قريبًا"} • <bdi>{formatInstructorName(c.teacher?.full_name)}</bdi>
                      </span>
                    </span>
                  </Link>
                ))}
                {featured.length === 0 && (
                  <p className="rounded-2xl bg-white/10 p-4 text-sm text-indigo-50">
                    لسه مفيش كورسات منشورة — أول ما تنشر كورس هيظهر هنا.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="border-t border-white/15 bg-indigo-950/50">
          <div className="mx-auto grid max-w-6xl grid-cols-3 gap-2 px-4 py-5 sm:gap-4">
            <div className="text-center">
              <div className="text-xl font-black text-white sm:text-2xl">{formatNumber(courses.length)}</div>
              <div className="mt-1 text-xs font-semibold text-indigo-100">كورس منشور</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-black text-white sm:text-2xl">{formatNumber(teachers.length)}</div>
              <div className="mt-1 text-xs font-semibold text-indigo-100">مدرس معتمد</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-black text-white sm:text-2xl">{formatNumber(categories.length)}</div>
              <div className="mt-1 text-xs font-semibold text-indigo-100">تصنيف تعليمي</div>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black text-slate-900">تصفّح حسب المادة</h2>
            <p className="mt-1 text-sm text-slate-600">اختار المادة اللي عايز تتقنها وابدأ من مكانك</p>
          </div>
          <Link href="/courses" className="text-sm font-bold text-brand hover:underline">
            عرض الكل ←
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/courses?category=${cat.slug}`}
              className="card-hover flex min-h-[104px] flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3 py-4 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-brand">
                <CategoryIcon icon={cat.icon} slug={cat.slug} className="h-6 w-6" />
              </span>
              <span className="text-sm font-extrabold text-slate-800">{cat.name}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured courses */}
      <section className="bg-white py-12">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-black text-slate-900">أحدث الكورسات</h2>
              <p className="mt-1 text-sm text-slate-600">اكتشف أحدث ما تم نشره على أُفُق</p>
            </div>
            <Link href="/courses" className="text-sm font-bold text-brand hover:underline">
              عرض الكل ←
            </Link>
          </div>
          {featured.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center">
              <div aria-hidden="true" className="text-4xl">📚</div>
              <h3 className="mt-3 text-lg font-extrabold text-slate-900">لسه مفيش كورسات منشورة</h3>
              <p className="mt-1 text-sm text-slate-600">المدرسون هيضيفوا كورساتهم قريبًا.</p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-black text-slate-900">إزاي تبدأ في أُفُق؟</h2>
          <p className="mt-1 text-sm text-slate-600">3 خطوات بسيطة وتبدأ رحلة التعلم</p>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            { n: "1", title: "اعمل حسابك", desc: "سجّل كطالب أو كمدرس في دقيقة واحدة، واختار مجالك.", icon: "👤" },
            { n: "2", title: "اختار كورسك", desc: "تصفّح الكورسات، شوف المحتوى، واختار اللي يناسبك.", icon: "🎯" },
            { n: "3", title: "ابدأ التعلم", desc: "ادفع وارفع إيصال التحويل، وبعد مراجعة الفريق الكورس بيتفعّل في حسابك.", icon: "🚀" },
          ].map((step) => (
            <div key={step.n} className="relative rounded-2xl border border-slate-200 bg-white p-6">
              <span aria-hidden="true" className="absolute left-5 top-5 text-4xl font-black text-slate-100">{step.n}</span>
              <div aria-hidden="true" className="mb-3 grid h-12 w-12 place-items-center rounded-xl bg-indigo-50 text-2xl">{step.icon}</div>
              <h3 className="text-lg font-extrabold text-slate-900">{step.title}</h3>
              <p className="mt-2 text-sm leading-7 text-slate-600">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Teachers */}
      <section id="teachers" className="scroll-mt-20 bg-white py-12">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-black text-slate-900">المدرسون</h2>
              <p className="mt-1 text-sm text-slate-600">تعرّف على مدرسي أُفُق وكورساتهم المنشورة</p>
            </div>
            <Link href="/teachers" className="text-sm font-bold text-brand hover:underline">
              عرض كل المدرسين ←
            </Link>
          </div>
          {teachers.length === 0 ? (
            <p className="text-center text-sm text-slate-600">لسه مفيش مدرسين — كن أول مدرس على أُفُق.</p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {teachers.slice(0, 4).map((t) => {
                const name = formatInstructorName(t.full_name);
                const photo =
                  t.avatar_url ||
                  courses.find((c) => c.teacher_id === t.id && c.teacher_avatar_url)?.teacher_avatar_url ||
                  null;
                return (
                  <Link
                    key={t.id}
                    href={`/teachers/${t.id}`}
                    className="card-hover rounded-2xl border border-slate-200 bg-slate-50/60 p-5 text-center"
                  >
                    <TeacherAvatar
                      src={photo}
                      name={name}
                      sizeClass="mx-auto h-16 w-16"
                      textClass="text-2xl"
                      roundedClass="rounded-2xl"
                    />
                    <h3 className="mt-3 break-words font-extrabold text-slate-900"><bdi>{name}</bdi></h3>
                    <p className="mt-0.5 text-xs font-bold text-brand">{t.subject ?? "مدرس معتمد"}</p>
                    {t.bio && <p className="mt-2 line-clamp-2 text-xs leading-6 text-slate-600">{t.bio}</p>}
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-600">
                      {t.experience_years ? (
                        <>
                          <span>{formatYearsCount(t.experience_years)}</span>
                          <span aria-hidden="true">•</span>
                        </>
                      ) : null}
                      <span>{formatCoursesCount(t.courses_count)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="hero-glow flex flex-col items-center gap-5 rounded-3xl px-6 py-10 text-center text-white md:flex-row md:justify-between md:text-right">
          <div>
            <h2 className="text-2xl font-black md:text-3xl">عندك خبرة وعايز تشاركها؟</h2>
            <p className="mt-2 max-w-lg text-sm leading-7 text-indigo-50">
              انضم لمدرسي أُفُق، ارفع كورسك، واحصل على 80% من كل عملية بيع — وأُفُق تدير الباقي.
            </p>
          </div>
          <Link
            href="/register?role=teacher"
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl bg-amber-400 px-7 py-3.5 text-sm font-extrabold text-amber-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
          >
            سجّل كمدرس
          </Link>
        </div>
      </section>
    </div>
  );
}
