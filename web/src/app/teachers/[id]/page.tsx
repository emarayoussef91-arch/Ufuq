import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import CourseCard from "@/components/courses/CourseCard";
import JsonLd from "@/components/shared/JsonLd";
import TeacherAvatar from "@/components/shared/TeacherAvatar";
import { getTeacherById } from "@/lib/services/queries";
import {
  formatCoursesCount,
  formatInstructorName,
  formatNumber,
  formatYearsCount,
} from "@/lib/utils/format";
import { SITE_NAME, absoluteUrl } from "@/lib/utils/site-url";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const data = await getTeacherById(id);
  if (!data) {
    return {
      title: `المدرس غير موجود | ${SITE_NAME}`,
      robots: { index: false, follow: false },
    };
  }
  const name = formatInstructorName(data.teacher.full_name);
  const description =
    data.teacher.bio?.trim().slice(0, 160) ||
    `تعرّف على ${name}${data.teacher.subject ? ` — ${data.teacher.subject}` : ""} وتصفّح كورساته على منصة أُفُق.`;
  const canonicalPath = `/teachers/${encodeURIComponent(data.teacher.id)}`;

  return {
    title: `${name} | ${SITE_NAME}`,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "profile",
      locale: "ar_EG",
      siteName: SITE_NAME,
      title: `${name} | ${SITE_NAME}`,
      description,
      url: absoluteUrl(canonicalPath),
    },
  };
}

export default async function TeacherPage({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const data = await getTeacherById(id);
  if (!data) notFound();

  const { teacher, courses } = data;
  const teacherName = formatInstructorName(teacher.full_name);
  const teacherPhoto =
    teacher.avatar_url || courses.find((c) => c.teacher_avatar_url)?.teacher_avatar_url || null;

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "الرئيسية", item: absoluteUrl("/") },
      { "@type": "ListItem", position: 2, name: "المدرسون", item: absoluteUrl("/teachers") },
      {
        "@type": "ListItem",
        position: 3,
        name: teacherName,
        item: absoluteUrl(`/teachers/${encodeURIComponent(teacher.id)}`),
      },
    ],
  };

  return (
    <div className="bg-uf-canvas">
      <JsonLd data={breadcrumbLd} />

      {/* Navy profile band */}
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
            <Link href="/teachers" className="rounded transition-colors hover:text-white">
              المدرسون
            </Link>
            <span aria-hidden="true">/</span>
            <span className="truncate text-white">
              <bdi>{teacherName}</bdi>
            </span>
          </nav>

          <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-wrap items-center gap-5">
              <span className="rounded-[26px] bg-[linear-gradient(135deg,#8ab4ff,#5be0cf)] p-[2.5px] shadow-[0_18px_36px_-16px_rgba(36,107,253,.9)]">
                <TeacherAvatar
                  src={teacherPhoto}
                  name={teacherName}
                  sizeClass="h-20 w-20"
                  textClass="text-3xl"
                  roundedClass="rounded-[22px]"
                />
              </span>
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11.5px] font-bold text-[#8df2e3]">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-uf-teal" />
                  {teacher.subject ?? "مدرس معتمد"}
                </span>
                <h1 className="mt-3 break-words text-[clamp(1.6rem,3.4vw,2.3rem)] font-extrabold leading-[1.35] text-white">
                  <bdi>{teacherName}</bdi>
                </h1>
                {teacher.bio?.trim() && (
                  <p className="mt-2.5 max-w-2xl text-sm font-medium leading-[1.9] text-[#b6c5db]">
                    {teacher.bio.trim()}
                  </p>
                )}
              </div>
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-3">
              <div className="min-w-[128px] rounded-uf-xl border border-white/12 bg-white/[0.06] px-4 py-3 text-center backdrop-blur">
                <div className="text-lg font-extrabold leading-tight text-white">
                  {teacher.experience_years
                    ? formatYearsCount(teacher.experience_years)
                    : "غير محددة"}
                </div>
                <div className="mt-0.5 text-[11.5px] font-semibold text-[#a9b8d0]">الخبرة</div>
              </div>
              <div className="min-w-[128px] rounded-uf-xl border border-white/12 bg-white/[0.06] px-4 py-3 text-center backdrop-blur">
                <div className="text-lg font-extrabold leading-tight text-white">
                  {formatNumber(teacher.courses_count)}
                </div>
                <div className="mt-0.5 text-[11.5px] font-semibold text-[#a9b8d0]">كورس منشور</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-9 sm:px-6 sm:py-11">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-2 text-xs font-extrabold text-uf-brand-ink">
              <span aria-hidden="true" className="h-1.5 w-6 rounded-full bg-uf-brand" />
              كورسات المدرس
            </span>
            <h2 className="mt-2 text-[clamp(1.4rem,2.6vw,1.85rem)] font-extrabold leading-[1.4] text-uf-ink">
              كورسات <bdi>{teacherName}</bdi>
            </h2>
            <p className="mt-1 text-sm font-medium text-uf-ink-2">
              {formatCoursesCount(courses.length)}
            </p>
          </div>
          <Link
            href="/teachers"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-uf-border-strong bg-uf-surface px-4 text-xs font-bold text-uf-ink-2 shadow-uf-xs transition-colors hover:border-uf-brand hover:text-uf-brand-ink"
          >
            كل المدرسين
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5 shrink-0 rtl:-scale-x-100"
            >
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        </div>

        {courses.length === 0 ? (
          <div className="rounded-uf-xl border border-dashed border-uf-border-strong bg-uf-surface p-10 text-center shadow-uf-xs">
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
                strokeLinejoin="round"
                className="h-6 w-6"
              >
                <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5V5.5Z" />
                <path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20" />
              </svg>
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-uf-ink">المدرس لسه منشرش كورسات</h3>
            <p className="mt-1 text-sm font-medium text-uf-ink-2">
              أول ما ينشر كورس هيظهر هنا تلقائيًا.
            </p>
            <Link
              href="/courses"
              className="mt-5 inline-flex h-11 items-center rounded-[14px] bg-uf-brand px-6 text-sm font-bold text-white shadow-[0_12px_26px_-14px_rgba(36,107,253,.75)] transition-colors hover:bg-uf-brand-hover"
            >
              تصفّح الكورسات المتاحة
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
