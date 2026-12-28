import Link from "next/link";
import { CourseCardData } from "@/lib/types";
import {
  formatInstructorName,
  formatLessonsCount,
  formatMinutes,
  formatPrice,
  getCoursePurchaseEligibility,
} from "@/lib/format";
import CategoryIcon from "@/components/CategoryIcon";
import CourseThumbnail from "@/components/CourseThumbnail";
import TeacherAvatar from "@/components/TeacherAvatar";

export default function CourseCard({ course }: { course: CourseCardData }) {
  const eligibility = getCoursePurchaseEligibility(course);
  const teacherName = course.teacher ? formatInstructorName(course.teacher.full_name) : null;
  const teacherPhoto = course.teacher_avatar_url || course.teacher?.avatar_url || null;

  return (
    <Link
      href={`/courses/${course.slug}`}
      className="card-hover group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <div className="relative">
        <CourseThumbnail
          src={course.thumbnail_url}
          alt={course.title}
          seed={course.id + course.title}
          categoryIcon={course.category?.icon}
          categorySlug={course.category?.slug}
        />
        {course.category && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-800 shadow-sm">
            <CategoryIcon icon={course.category.icon} slug={course.category.slug} className="h-3.5 w-3.5 text-brand" />
            <span>{course.category.name}</span>
          </span>
        )}
        {!eligibility.eligible && (
          <span className="absolute left-3 top-3 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-900 shadow-sm">
            {eligibility.shortLabel}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <span className="mb-1.5 text-xs font-bold text-brand">{course.teacher?.subject ?? course.category?.name ?? "كورس تعليمي"}</span>
        <h3 className="line-clamp-2 min-h-[48px] break-words text-base font-extrabold leading-6 text-slate-900 transition group-hover:text-brand">
          <bdi>{course.title}</bdi>
        </h3>
        {course.description && (
          <p className="mt-2 line-clamp-2 break-words text-sm leading-6 text-slate-600">
            <bdi>{course.description}</bdi>
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-600">
          {teacherName && (
            <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-slate-800">
              <TeacherAvatar
                src={teacherPhoto}
                name={teacherName}
                sizeClass="h-6 w-6"
                textClass="text-[11px]"
                roundedClass="rounded-full"
              />
              <span className="truncate"><bdi>{teacherName}</bdi></span>
            </span>
          )}
          {course.lessons_count > 0 ? (
            <>
              <span aria-hidden="true">•</span>
              <span>{formatLessonsCount(course.lessons_count)}</span>
            </>
          ) : (
            <>
              <span aria-hidden="true">•</span>
              <span className="text-amber-800">قريبًا</span>
            </>
          )}
          {course.total_minutes > 0 && (
            <>
              <span aria-hidden="true">•</span>
              <span>{formatMinutes(course.total_minutes)}</span>
            </>
          )}
        </div>

        <div className="mt-auto flex items-end justify-between border-t border-slate-100 pt-3 mt-4">
          <span className="text-lg font-black text-slate-900">
            {eligibility.eligible ? formatPrice(Number(course.price)) : "قريبًا"}
          </span>
          <span className="text-xs font-bold text-brand">التفاصيل ←</span>
        </div>
      </div>
    </Link>
  );
}
