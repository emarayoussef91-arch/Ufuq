import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import CourseCard from "@/components/CourseCard";
import JsonLd from "@/components/JsonLd";
import TeacherAvatar from "@/components/TeacherAvatar";
import { getTeacherById } from "@/lib/queries";
import { formatCoursesCount, formatInstructorName, formatNumber, formatYearsCount } from "@/lib/format";
import { SITE_NAME, absoluteUrl } from "@/lib/site-url";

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
    teacher.avatar_url ||
    courses.find((c) => c.teacher_avatar_url)?.teacher_avatar_url ||
    null;

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "الرئيسية", item: absoluteUrl("/") },
      { "@type": "ListItem", position: 2, name: "المدرسون", item: absoluteUrl("/teachers") },
      { "@type": "ListItem", position: 3, name: teacherName, item: absoluteUrl(`/teachers/${encodeURIComponent(teacher.id)}`) },
    ],
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <JsonLd data={breadcrumbLd} />

      <div className="rounded-3xl bg-slate-900 p-6 text-white sm:p-8">
        <div className="flex flex-wrap items-center gap-5">
          <TeacherAvatar
            src={teacherPhoto}
            name={teacherName}
            sizeClass="h-20 w-20"
            textClass="text-3xl"
            roundedClass="rounded-2xl"
          />
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-2xl font-black md:text-3xl"><bdi>{teacherName}</bdi></h1>
            <p className="mt-1 text-sm font-bold text-indigo-200">{teacher.subject ?? "مدرس معتمد"}</p>
            {teacher.bio?.trim() && (
              <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-200">{teacher.bio.trim()}</p>
            )}
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/15 pt-6 text-center">
          <div>
            <div className="text-xl font-black">
              {teacher.experience_years ? formatYearsCount(teacher.experience_years) : "غير محددة"}
            </div>
            <div className="mt-0.5 text-xs text-slate-200">الخبرة</div>
          </div>
          <div>
            <div className="text-xl font-black">{formatNumber(teacher.courses_count)}</div>
            <div className="mt-0.5 text-xs text-slate-200">كورس منشور</div>
          </div>
        </div>
      </div>

      <div className="mb-6 mt-10 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-slate-900">كورسات <bdi>{teacherName}</bdi></h2>
          <p className="mt-1 text-sm text-slate-600">{formatCoursesCount(courses.length)}</p>
        </div>
        <Link href="/teachers" className="text-sm font-bold text-brand hover:underline">
          كل المدرسين ←
        </Link>
      </div>

      {courses.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
          المدرس لسه منشرش كورسات.
        </p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      )}
    </div>
  );
}
