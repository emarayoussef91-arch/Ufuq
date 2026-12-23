import { connection } from "next/server";
import Link from "next/link";
import { getAdminCourses } from "@/lib/dashboard-queries";
import { courseStatusLabels, formatDate, formatPrice } from "@/lib/format";
import { publishCourseAction, rejectCourseAction } from "@/app/admin/actions";

type Search = Promise<{ msg?: string; err?: string }>;

export default async function AdminCoursesPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const { msg, err } = await searchParams;
  const courses = await getAdminCourses();
  const sorted = [...courses].sort((a, b) => {
    const rank = (s: string) => (s === "pending_review" ? 0 : s === "published" ? 1 : 2);
    const diff = rank(a.status) - rank(b.status);
    if (diff !== 0) return diff;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  const pendingCount = courses.filter((c) => c.status === "pending_review").length;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-black text-slate-900">مراجعة الكورسات</h2>
        <p className="mt-1 text-sm text-slate-500">
          راجع المحتوى والأسعار قبل النشر. الكورسات المرفوضة المدرس بيشوف سبب الرفض ويعدّل ويعيد الإرسال.
          {pendingCount > 0 && <span className="mr-2 rounded-lg bg-violet-100 px-2 py-0.5 text-xs font-extrabold text-violet-700">{pendingCount} مستني مراجعة</span>}
        </p>
      </div>

      {msg && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{err}</p>}

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          لسه مفيش كورسات على المنصة.
        </div>
      ) : (
        <ul className="space-y-3">
          {sorted.map((c) => {
            const st = courseStatusLabels[c.status] ?? courseStatusLabels.draft;
            return (
              <li key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {c.status === "published" ? (
                        <Link href={`/courses/${c.slug}`} className="font-extrabold text-slate-900 hover:text-brand">
                          {c.title}
                        </Link>
                      ) : (
                        <span className="font-extrabold text-slate-900">{c.title}</span>
                      )}
                      <span className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${st.cls}`}>{st.label}</span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-500">
                      المدرس: <span className="font-bold text-slate-700">{c.teacher_name ?? "—"}</span> • السعر: <b className="text-slate-900">{formatPrice(Number(c.price))}</b>
                      {c.published_at ? ` • نُشر: ${formatDate(c.published_at)}` : ` • أُنشئ: ${formatDate(c.created_at)}`}
                    </div>
                    {c.description && <p className="mt-2 line-clamp-2 max-w-2xl text-xs leading-6 text-slate-500">{c.description}</p>}
                    {c.status === "rejected" && c.rejection_reason && (
                      <p className="mt-1 text-xs font-semibold text-rose-500">سبب الرفض: {c.rejection_reason}</p>
                    )}
                  </div>
                </div>

                {c.status === "pending_review" && (
                  <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
                    <form action={publishCourseAction}>
                      <input type="hidden" name="courseId" value={c.id} />
                      <button type="submit" className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-600">
                        ✅ نشر الكورس
                      </button>
                    </form>
                    <form action={rejectCourseAction} className="flex flex-1 flex-wrap items-end gap-2">
                      <input type="hidden" name="courseId" value={c.id} />
                      <div className="min-w-[200px] flex-1">
                        <label className="mb-1 block text-[11px] font-bold text-slate-500">سبب الرفض (لو هترفض)</label>
                        <input name="reason" placeholder="مثال: جودة الفيديو ضعيفة / محتوى ناقص" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand focus:bg-white" />
                      </div>
                      <button type="submit" className="rounded-xl border border-rose-200 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50">
                        رفض
                      </button>
                    </form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
