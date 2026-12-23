import { connection } from "next/server";
import Link from "next/link";
import CourseCard from "@/components/CourseCard";
import { getCategories, getPublishedCourses, getTeachers } from "@/lib/queries";

export default async function Home() {
  await connection();
  const [categories, courses, teachers] = await Promise.all([
    getCategories(),
    getPublishedCourses(),
    getTeachers(),
  ]);
  const featured = courses.slice(0, 6);

  return (
    <div>
      {/* Hero */}
      <section className="hero-glow relative overflow-hidden text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold text-indigo-100 ring-1 ring-white/20">
              ✨ منصة تعليمية — اتعلم من أفضل المدرسين
            </span>
            <h1 className="mt-5 text-4xl font-black leading-[1.25] md:text-5xl md:leading-[1.2]">
              وسّع أُفُق معرفتك
              <br />
              <span className="text-amber-300">واتعلم من الأفضل</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-8 text-indigo-100/90 md:text-lg">
              كورسات فيديو وملفات وتدريبات في كل المواد، بأسلوب مبسط ومتابعة مستمرة. اختار كورسك وابدأ رحلتك في أي وقت ومن أي مكان.
            </p>

            <form action="/courses" className="mt-7 flex max-w-lg items-center gap-2 rounded-2xl bg-white p-2 shadow-2xl shadow-indigo-950/30">
              <input
                name="q"
                type="search"
                placeholder="ابحث عن كورس أو مادة أو مدرس..."
                className="w-full bg-transparent px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition hover:bg-brand-dark"
              >
                ابحث
              </button>
            </form>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/courses"
                className="rounded-xl bg-amber-400 px-6 py-3 text-sm font-extrabold text-amber-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
              >
                تصفّح الكورسات
              </Link>
              <Link
                href="/register"
                className="rounded-xl border border-white/30 bg-white/10 px-6 py-3 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
              >
                سجّل كمدرس
              </Link>
            </div>
          </div>

          <div className="relative hidden md:block">
            <div className="rounded-3xl border border-white/15 bg-white/10 p-5 shadow-2xl backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-indigo-100">أحدث الكورسات</span>
                <span className="rounded-full bg-amber-400/90 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-950">جديد</span>
              </div>
              <div className="mt-4 space-y-3">
                {featured.slice(0, 3).map((c, i) => (
                  <Link
                    key={c.id}
                    href={`/courses/${c.slug}`}
                    className="flex items-center gap-3 rounded-2xl bg-white/10 p-3 transition hover:bg-white/20"
                  >
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-600 text-lg font-black text-white">
                      {i + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-extrabold text-white">{c.title}</span>
                      <span className="mt-0.5 block text-xs font-semibold text-indigo-200">
                        {c.lessons_count} درس • {c.teacher?.full_name ?? "مدرس"}
                      </span>
                    </span>
                  </Link>
                ))}
                {featured.length === 0 && (
                  <p className="rounded-2xl bg-white/10 p-4 text-sm text-indigo-100">
                    لسه مفيش كورسات منشورة — أول ما تنشر كورس هيظهر هنا.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="border-t border-white/10 bg-indigo-950/40">
          <div className="mx-auto grid max-w-6xl grid-cols-3 gap-4 px-4 py-6">
            <div className="text-center">
              <div className="text-2xl font-black text-white">{courses.length}</div>
              <div className="mt-1 text-xs font-semibold text-indigo-200">كورس منشور</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-black text-white">{teachers.length}</div>
              <div className="mt-1 text-xs font-semibold text-indigo-200">مدرس معتمد</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-black text-white">{categories.length}</div>
              <div className="mt-1 text-xs font-semibold text-indigo-200">تصنيف تعليمي</div>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <div className="mb-7 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-black text-slate-900">تصفّح حسب المادة</h2>
            <p className="mt-1 text-sm text-slate-500">اختار المادة اللي عايز تتقنها وابدأ من مكانك</p>
          </div>
          <Link href="/courses" className="text-sm font-bold text-brand hover:underline">
            عرض الكل ←
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-8">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/courses?category=${cat.slug}`}
              className="card-hover flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-5 text-center"
            >
              <span className="text-3xl">{cat.icon ?? "📘"}</span>
              <span className="text-sm font-extrabold text-slate-700">{cat.name}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured courses */}
      <section className="bg-white py-14">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-7 flex items-end justify-between">
            <div>
              <h2 className="text-2xl font-black text-slate-900">أحدث الكورسات</h2>
              <p className="mt-1 text-sm text-slate-500">اكتشف أحدث ما تم نشره على أُفُق</p>
            </div>
            <Link href="/courses" className="text-sm font-bold text-brand hover:underline">
              عرض الكل ←
            </Link>
          </div>
          {featured.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center">
              <div className="text-4xl">📚</div>
              <h3 className="mt-3 text-lg font-extrabold text-slate-900">لسه مفيش كورسات منشورة</h3>
              <p className="mt-1 text-sm text-slate-500">المدرسون هيضيفوا كورساتهم قريبًا.</p>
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
      <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-black text-slate-900">إزاي تبدأ في أُفُق؟</h2>
          <p className="mt-1 text-sm text-slate-500">3 خطوات بسيطة وتبدأ رحلة التعلم</p>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            { n: "1", title: "اعمل حسابك", desc: "سجّل كطالب أو كمدرس في دقيقة واحدة، واختار مجالك.", icon: "👤" },
            { n: "2", title: "اختار كورسك", desc: "تصفّح الكورسات، شوف المحتوى، واختار اللي يناسبك.", icon: "🎯" },
            { n: "3", title: "ابدأ التعلم", desc: "ادفع بأمان وافتح الكورس فور تأكيد الدفع، وتابع دروسك في أي وقت.", icon: "🚀" },
          ].map((step) => (
            <div key={step.n} className="relative rounded-2xl border border-slate-200 bg-white p-6">
              <span className="absolute left-5 top-5 text-4xl font-black text-slate-100">{step.n}</span>
              <div className="mb-3 grid h-12 w-12 place-items-center rounded-xl bg-indigo-50 text-2xl">{step.icon}</div>
              <h3 className="text-lg font-extrabold text-slate-900">{step.title}</h3>
              <p className="mt-2 text-sm leading-7 text-slate-500">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Teachers */}
      <section id="teachers" className="scroll-mt-20 bg-white py-14">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-8 text-center">
            <h2 className="text-2xl font-black text-slate-900">مدرسون معتمدون</h2>
            <p className="mt-1 text-sm text-slate-500">نخبة من أفضل المدرسين</p>
          </div>
          {teachers.length === 0 ? (
            <p className="text-center text-sm text-slate-500">لسه مفيش مدرسين معتمدين — كن أول مدرس على أُفُق.</p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {teachers.slice(0, 4).map((t) => (
                <Link
                  key={t.id}
                  href={`/teachers/${t.id}`}
                  className="card-hover rounded-2xl border border-slate-200 bg-slate-50/50 p-5 text-center"
                >
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand to-violet-600 text-2xl font-black text-white">
                    {t.full_name.slice(0, 1)}
                  </div>
                  <h3 className="mt-3 font-extrabold text-slate-900">{t.full_name}</h3>
                  <p className="mt-0.5 text-xs font-bold text-brand">{t.subject ?? "مدرس"}</p>
                  <p className="mt-2 line-clamp-2 text-xs leading-6 text-slate-500">{t.bio}</p>
                  <div className="mt-3 flex items-center justify-center gap-3 text-xs font-semibold text-slate-500">
                    {t.experience_years ? <span>{t.experience_years} سنة خبرة</span> : null}
                    <span>•</span>
                    <span>{t.courses_count} كورس</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <div className="hero-glow flex flex-col items-center gap-5 rounded-3xl px-6 py-12 text-center text-white md:flex-row md:justify-between md:text-right">
          <div>
            <h2 className="text-2xl font-black md:text-3xl">عندك خبرة وعايز تشاركها؟</h2>
            <p className="mt-2 max-w-lg text-sm leading-7 text-indigo-100">
              انضم لمدرسي أُفُق، ارفع كورسك، واحصل على 80% من كل عملية بيع — وأُفُق تدير الباقي.
            </p>
          </div>
          <Link
            href="/register"
            className="shrink-0 rounded-xl bg-amber-400 px-7 py-3.5 text-sm font-extrabold text-amber-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
          >
            سجّل كمدرس
          </Link>
        </div>
      </section>
    </div>
  );
}
