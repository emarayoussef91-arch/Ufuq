import type { Metadata } from "next";
import Link from "next/link";
import CourseCard from "@/components/CourseCard";
import TeacherAvatar from "@/components/TeacherAvatar";
import { getPublicPublishedCourses, getPublicTeachers } from "@/lib/public-queries";
import { formatCoursesCount, formatInstructorName, formatYearsCount } from "@/lib/format";
import { SITE_NAME } from "@/lib/site-url";

export const revalidate = 60;

export const metadata: Metadata = {
  title: `المدرسون | ${SITE_NAME}`,
  description: "تعرّف على كل المدرسين على منصة أُفُق وتصفّح الكورسات المنشورة لكل مدرس.",
  alternates: { canonical: "/teachers" },
};

export default async function TeachersPage() {
  const [teachers, courses] = await Promise.all([
    getPublicTeachers(),
    getPublicPublishedCourses(),
  ]);

  const coursesByTeacher = new Map<string, typeof courses>();
  for (const course of courses) {
    const list = coursesByTeacher.get(course.teacher_id) ?? [];
    list.push(course);
    coursesByTeacher.set(course.teacher_id, list);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black text-slate-900">المدرسون</h1>
          <p className="mt-2 text-sm text-slate-600">
            تعرّف على جميع المدرسين في أُفُق وتصفّح الكورسات المنشورة تحت كل مدرس.
          </p>
        </div>
        <Link href="/courses" className="text-sm font-bold text-brand hover:underline">
          كل الكورسات ←
        </Link>
      </div>

      {teachers.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div aria-hidden="true" className="text-4xl">👨‍🏫</div>
          <h2 className="mt-3 text-lg font-extrabold text-slate-900">لسه مفيش مدرسين على المنصة</h2>
          <p className="mt-1 text-sm text-slate-600">سجّل كمدرس وهيظهر حسابك هنا تلقائيًا.</p>
          <Link href="/register?role=teacher" className="btn-primary mt-5 inline-block rounded-xl px-6 py-2.5 text-sm font-bold">
            سجّل كمدرس
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          {teachers.map((t) => {
            const name = formatInstructorName(t.full_name);
            const teacherCourses = coursesByTeacher.get(t.id) ?? [];
            const photo =
              t.avatar_url ||
              teacherCourses.find((c) => c.teacher_avatar_url)?.teacher_avatar_url ||
              null;

            return (
              <section
                key={t.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand/30 sm:p-6"
              >
                <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 pb-5">
                  <TeacherAvatar
                    src={photo}
                    name={name}
                    sizeClass="h-16 w-16"
                    textClass="text-2xl"
                    roundedClass="rounded-2xl"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/teachers/${t.id}`}
                      className="inline-block break-words text-xl font-black text-slate-900 hover:text-brand"
                    >
                      <bdi>{name}</bdi>
                    </Link>
                    <p className="mt-0.5 text-xs font-bold text-brand">{t.subject ?? "مدرس"}</p>
                    {t.bio && <p className="mt-1.5 line-clamp-2 max-w-2xl text-xs leading-6 text-slate-600">{t.bio}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
                    {t.experience_years ? (
                      <span className="rounded-full bg-slate-100 px-3 py-1">
                        {formatYearsCount(t.experience_years)}
                      </span>
                    ) : null}
                    <span className="rounded-full bg-indigo-50 px-3 py-1 font-bold text-brand">
                      {formatCoursesCount(teacherCourses.length)}
                    </span>
                    <Link
                      href={`/teachers/${t.id}`}
                      className="rounded-xl border border-slate-200 px-3.5 py-1.5 font-bold text-slate-700 transition hover:border-brand hover:text-brand"
                    >
                      صفحة المدرس ←
                    </Link>
                  </div>
                </div>

                {teacherCourses.length === 0 ? (
                  <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600">
                    لا توجد كورسات منشورة لهذا المدرس حاليًا.
                  </p>
                ) : (
                  <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {teacherCourses.map((course) => (
                      <CourseCard key={course.id} course={course} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
