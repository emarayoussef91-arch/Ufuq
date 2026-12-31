import type { Metadata } from "next";
import Link from "next/link";
import CourseCard from "@/components/courses/CourseCard";
import TeacherAvatar from "@/components/shared/TeacherAvatar";
import { getPublicPublishedCourses, getPublicTeachers } from "@/lib/services/public-queries";
import { formatCoursesCount, formatInstructorName, formatYearsCount } from "@/lib/utils/format";
import { SITE_NAME } from "@/lib/utils/site-url";

export const revalidate = 60;

export const metadata: Metadata = {
  title: `المدرسون | ${SITE_NAME}`,
  description: "تعرّف على كل المدرسين على منصة أُفُق وتصفّح الكورسات المنشورة لكل مدرس.",
  alternates: { canonical: "/teachers" },
};

export default async function TeachersPage() {
  const [teachers, courses] = await Promise.all([getPublicTeachers(), getPublicPublishedCourses()]);

  const coursesByTeacher = new Map<string, typeof courses>();
  for (const course of courses) {
    const list = coursesByTeacher.get(course.teacher_id) ?? [];
    list.push(course);
    coursesByTeacher.set(course.teacher_id, list);
  }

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
            <span className="text-white">المدرسون</span>
          </nav>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h1 className="text-[clamp(1.8rem,4vw,2.6rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
                المدرسون
              </h1>
              <p className="mt-2 text-sm font-medium leading-[1.85] text-[#a9b8d0]">
                تعرّف على جميع المدرسين في أُفُق وتصفّح الكورسات المنشورة تحت كل مدرس.
              </p>
            </div>
            <Link
              href="/courses"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-white/5 px-4 text-xs font-bold text-white transition-colors hover:border-white/40 hover:bg-white/10"
            >
              كل الكورسات
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5 rtl:-scale-x-100"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {teachers.length === 0 ? (
          <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-12 text-center shadow-uf-xs">
            <div
              aria-hidden="true"
              className="mx-auto grid h-14 w-14 place-items-center rounded-uf-lg bg-uf-teal-soft text-uf-teal-ink"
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
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 20v-1.5A4.5 4.5 0 0 1 9.5 14h5a4.5 4.5 0 0 1 4.5 4.5V20" />
              </svg>
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-uf-ink">لسه مفيش مدرسين على المنصة</h2>
            <p className="mt-1 text-sm font-medium text-uf-ink-2">
              سجّل كمدرس وهيظهر حسابك هنا تلقائيًا.
            </p>
            <Link
              href="/register?role=teacher"
              className="mt-5 inline-flex h-11 items-center rounded-[14px] bg-uf-brand px-6 text-sm font-bold text-white shadow-[0_12px_26px_-14px_rgba(36,107,253,.75)] transition-colors hover:bg-uf-brand-hover"
            >
              سجّل كمدرس
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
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
                  className="rounded-uf-2xl border border-uf-border bg-uf-surface p-5 shadow-uf-sm transition-colors duration-200 hover:border-uf-brand/30 sm:p-6"
                >
                  <div className="flex flex-wrap items-center gap-4 border-b border-uf-border pb-5">
                    <span className="rounded-[22px] bg-[linear-gradient(135deg,#246bfd,#17a99a)] p-[2px] shadow-[0_12px_24px_-14px_rgba(36,107,253,.7)]">
                      <TeacherAvatar
                        src={photo}
                        name={name}
                        sizeClass="h-16 w-16"
                        textClass="text-2xl"
                        roundedClass="rounded-[20px]"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/teachers/${t.id}`}
                        className="inline-block break-words text-xl font-extrabold text-uf-ink transition-colors hover:text-uf-brand-ink"
                      >
                        <bdi>{name}</bdi>
                      </Link>
                      <p className="mt-1 text-xs font-bold text-uf-brand-ink">
                        {t.subject ?? "مدرس"}
                      </p>
                      {t.bio && (
                        <p className="mt-1.5 line-clamp-2 max-w-2xl text-xs font-medium leading-[1.8] text-uf-ink-2">
                          {t.bio}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-uf-ink-2">
                      {t.experience_years ? (
                        <span className="rounded-full border border-uf-border bg-uf-surface-muted px-3 py-1.5">
                          {formatYearsCount(t.experience_years)}
                        </span>
                      ) : null}
                      <span className="rounded-full bg-uf-brand-soft px-3 py-1.5 font-bold text-uf-brand-ink">
                        {formatCoursesCount(teacherCourses.length)}
                      </span>
                      <Link
                        href={`/teachers/${t.id}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-uf-border-strong bg-uf-surface px-3.5 text-xs font-bold text-uf-ink shadow-uf-xs transition-[border-color,background-color,color] duration-200 hover:border-uf-brand hover:bg-uf-brand-soft hover:text-uf-brand-ink"
                      >
                        صفحة المدرس
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-3.5 w-3.5 rtl:-scale-x-100"
                        >
                          <path d="M5 12h14M13 6l6 6-6 6" />
                        </svg>
                      </Link>
                    </div>
                  </div>

                  {teacherCourses.length === 0 ? (
                    <p className="mt-4 rounded-uf-lg border border-dashed border-uf-border-strong bg-uf-canvas px-4 py-3 text-xs font-semibold text-uf-ink-2">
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
    </div>
  );
}
