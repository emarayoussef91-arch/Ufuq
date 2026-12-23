import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { getTeachers } from "@/lib/queries";
import { formatCoursesCount, formatInstructorName, formatYearsCount } from "@/lib/format";
import { SITE_NAME } from "@/lib/site-url";

export const metadata: Metadata = {
  title: `المدرسون | ${SITE_NAME}`,
  description: "تعرّف على نخبة المدرسين المعتمدين على منصة أُفُق وتصفّح كورساتهم.",
  alternates: { canonical: "/teachers" },
};

export default async function TeachersPage() {
  await connection();
  const teachers = await getTeachers();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <h1 className="text-3xl font-black text-slate-900">المدرسون</h1>
      <p className="mt-2 text-sm text-slate-600">تعرّف على نخبة المدرسين المعتمدين في أُفُق</p>

      {teachers.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div aria-hidden="true" className="text-4xl">👨‍🏫</div>
          <h2 className="mt-3 text-lg font-extrabold text-slate-900">لسه مفيش مدرسين معتمدين</h2>
          <p className="mt-1 text-sm text-slate-600">سجّل كمدرس وفريق أُفُق هيراجع حسابك.</p>
          <Link href="/register?role=teacher" className="mt-5 inline-block rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">
            سجّل كمدرس
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {teachers.map((t) => {
            const name = formatInstructorName(t.full_name);
            return (
              <Link
                key={t.id}
                href={`/teachers/${t.id}`}
                className="card-hover rounded-2xl border border-slate-200 bg-white p-5 text-center"
              >
                <div aria-hidden="true" className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand to-violet-600 text-2xl font-black text-white">
                  {name.slice(0, 1)}
                </div>
                <h2 className="mt-3 break-words font-extrabold text-slate-900"><bdi>{name}</bdi></h2>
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
  );
}
