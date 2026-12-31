import Link from "next/link";
import { CourseCardData } from "@/lib/types";
import {
  formatInstructorName,
  formatLessonsCount,
  formatMinutes,
  formatPrice,
  getCoursePurchaseEligibility,
} from "@/lib/utils/format";
import CategoryIcon from "@/components/shared/CategoryIcon";
import CourseThumbnail from "@/components/courses/CourseThumbnail";
import TeacherAvatar from "@/components/shared/TeacherAvatar";
import TiltCard from "@/components/shared/TiltCard";

export default function CourseCard({ course }: { course: CourseCardData }) {
  const eligibility = getCoursePurchaseEligibility(course);
  const teacherName = course.teacher ? formatInstructorName(course.teacher.full_name) : null;
  const teacherPhoto = course.teacher_avatar_url || course.teacher?.avatar_url || null;

  return (
    <TiltCard>
      <Link
        href={`/courses/${course.slug}`}
        className="uf-card-glow group flex h-full flex-col overflow-hidden rounded-uf-xl border border-uf-border bg-uf-surface shadow-uf-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-uf-brand"
      >
        <div className="relative overflow-hidden">
          <div className="transition-transform duration-500 ease-uf group-hover:scale-[1.03]">
            <CourseThumbnail
              src={course.thumbnail_url}
              alt={course.title}
              seed={course.id + course.title}
              categoryIcon={course.category?.icon}
              categorySlug={course.category?.slug}
            />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081224]/55 via-transparent to-transparent"
          />
          {course.category && (
            <span className="absolute start-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#081224]/60 px-2.5 py-1 text-[11px] font-bold text-white shadow-uf-xs backdrop-blur-md">
              <CategoryIcon
                icon={course.category.icon}
                slug={course.category.slug}
                className="h-3.5 w-3.5 text-[#8ab4ff]"
              />
              <span>{course.category.name}</span>
            </span>
          )}
          {!eligibility.eligible && (
            <span className="absolute end-3 top-3 rounded-full border border-uf-gold/40 bg-uf-gold-soft px-2.5 py-1 text-[11px] font-extrabold text-uf-gold-ink shadow-uf-xs backdrop-blur">
              {eligibility.shortLabel}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col p-5">
          <span className="text-[11.5px] font-bold text-uf-brand-ink">
            {course.teacher?.subject ?? course.category?.name ?? "كورس تعليمي"}
          </span>
          <h3 className="mt-1.5 line-clamp-2 min-h-[48px] break-words text-[17px] font-extrabold leading-[1.5] text-uf-ink transition-colors group-hover:text-uf-brand-ink">
            <bdi>{course.title}</bdi>
          </h3>
          {course.description && (
            <p className="mt-2 line-clamp-2 break-words text-[13px] font-medium leading-[1.8] text-uf-ink-2">
              <bdi>{course.description}</bdi>
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] font-semibold text-uf-ink-3">
            {teacherName && (
              <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-uf-ink-2">
                <TeacherAvatar
                  src={teacherPhoto}
                  name={teacherName}
                  sizeClass="h-6 w-6"
                  textClass="text-[10px]"
                  roundedClass="rounded-full"
                />
                <span className="truncate">
                  <bdi>{teacherName}</bdi>
                </span>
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
                <span className="text-uf-warning">قريبًا</span>
              </>
            )}
            {course.total_minutes > 0 && (
              <>
                <span aria-hidden="true">•</span>
                <span>{formatMinutes(course.total_minutes)}</span>
              </>
            )}
          </div>

          <div className="mt-auto">
            <div className="mt-4 flex items-end justify-between gap-3 border-t border-uf-border pt-4">
              <div>
                <span className="block text-[10.5px] font-semibold text-uf-ink-3">سعر الكورس</span>
                <span className="block text-[19px] font-extrabold leading-tight text-uf-ink">
                  {eligibility.eligible ? formatPrice(Number(course.price)) : "قريبًا"}
                </span>
              </div>
              <span className="inline-flex h-9 items-center gap-1.5 rounded-[11px] bg-uf-brand-soft px-3.5 text-xs font-bold text-uf-brand-ink transition-colors duration-200 group-hover:bg-uf-brand group-hover:text-white">
                التفاصيل
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 ease-uf group-hover:-translate-x-0.5 rtl:-scale-x-100"
                >
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </span>
            </div>
          </div>
        </div>
      </Link>
    </TiltCard>
  );
}
