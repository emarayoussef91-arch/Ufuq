import Link from "next/link";
import { CourseCardData } from "@/lib/types";
import { formatMinutes, formatPrice, gradientFor } from "@/lib/format";

export default function CourseCard({ course }: { course: CourseCardData }) {
  const gradient = gradientFor(course.id + course.title);

  return (
    <Link
      href={`/courses/${course.slug}`}
      className="card-hover group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white"
    >
      <div className={`relative flex h-40 items-center justify-center bg-gradient-to-br ${gradient}`}>
        {course.thumbnail_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={course.thumbnail_url} alt={course.title} className="h-full w-full object-cover" />
        ) : (
          <span className="text-4xl font-black text-white/25">{course.title.slice(0, 1)}</span>
        )}
        {course.category && (
          <span className="absolute right-3 top-3 rounded-lg bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-700">
            {course.category.icon} {course.category.name}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <span className="mb-2 text-xs font-bold text-brand">{course.teacher?.subject ?? "كورس تعليمي"}</span>
        <h3 className="line-clamp-2 min-h-[48px] text-base font-extrabold leading-6 text-slate-900 transition group-hover:text-brand">
          {course.title}
        </h3>
        <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-500">{course.description}</p>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
          {course.teacher && <span className="font-bold text-slate-700">{course.teacher.full_name}</span>}
          {course.lessons_count > 0 && (
            <>
              <span>•</span>
              <span>{course.lessons_count} درس</span>
            </>
          )}
          {course.total_minutes > 0 && (
            <>
              <span>•</span>
              <span>{formatMinutes(course.total_minutes)}</span>
            </>
          )}
        </div>

        <div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-3">
          <span className="text-lg font-black text-slate-900">{formatPrice(Number(course.price))}</span>
          <span className="text-xs font-bold text-brand">التفاصيل ←</span>
        </div>
      </div>
    </Link>
  );
}
