import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import CourseCard from "@/components/CourseCard";
import { getTeacherById } from "@/lib/queries";

type Params = Promise<{ id: string }>;

export default async function TeacherPage({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const data = await getTeacherById(id);
  if (!data) notFound();

  const { teacher, courses } = data;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="rounded-3xl bg-slate-900 p-8 text-white">
        <div className="flex flex-wrap items-center gap-5">
          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-violet-600 text-3xl font-black">
            {teacher.full_name.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-black md:text-3xl">{teacher.full_name}</h1>
            <p className="mt-1 text-sm font-bold text-indigo-300">{teacher.subject ?? "مدرس"}</p>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300">{teacher.bio}</p>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-6 text-center">
          <div>
            <div className="text-xl font-black">{teacher.experience_years ? `${teacher.experience_years}+` : "—"}</div>
            <div className="mt-0.5 text-xs text-slate-400">سنة خبرة</div>
          </div>
          <div>
            <div className="text-xl font-black">{teacher.courses_count}</div>
            <div className="mt-0.5 text-xs text-slate-400">كورس منشور</div>
          </div>
        </div>
      </div>

      <div className="mb-6 mt-10 flex items-end justify-between">
        <div>
          <h2 className="text-2xl font-black text-slate-900">كورسات {teacher.full_name}</h2>
          <p className="mt-1 text-sm text-slate-500">{courses.length} كورس متاح</p>
        </div>
        <Link href="/teachers" className="text-sm font-bold text-brand hover:underline">
          كل المدرسين ←
        </Link>
      </div>

      {courses.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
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
