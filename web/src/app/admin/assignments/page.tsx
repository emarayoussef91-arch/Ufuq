import { connection } from "next/server";
import Link from "next/link";
import { getAdminAssignmentsData } from "@/lib/dashboard-queries";
import { courseStatusLabels, formatCairoDateTime, formatNumber } from "@/lib/format";
import { adminCreateAssignmentAction, adminDeleteAssignmentAction } from "@/app/admin/actions";
import AssignmentFormFields from "@/components/AssignmentFormFields";
import ConfirmButton from "@/components/ConfirmButton";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type Search = Promise<{ msg?: string; err?: string; course?: string }>;

export default async function AdminAssignmentsPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const { msg, err, course: courseFilter } = await searchParams;
  const { assignments, courses } = await getAdminAssignmentsData();
  const configured = isSupabaseConfigured();

  const filtered = courseFilter ? assignments.filter((a) => a.course_id === courseFilter) : assignments;
  const courseTitle = new Map(courses.map((c) => [c.id, c.title]));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-slate-900">📋 الواجبات والتسليمات</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          إدارة كاملة لكل واجبات المنصة: أنشئ واجب لأي كورس، عدّل المواعيد والدرجات والمرفقات، صحّح تسليمات الطلبة، أو احذف
          واجب نهائيًا. المدرس بيشوف نفس الواجبات في لوحته.
        </p>
      </div>

      {msg && (
        <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          {msg}
        </p>
      )}
      {err && (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {err}
        </p>
      )}

      {/* إنشاء واجب جديد */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-black text-slate-900">+ إنشاء واجب جديد</h3>
        <p className="mt-1 text-xs font-semibold leading-6 text-slate-400">
          اختار الكورس واملأ بيانات الواجب. الواجب المنشور بيظهر للطلبة المشتركين في الكورس على طول، وبيوصلهم إشعار بيه.
        </p>
        <form action={adminCreateAssignmentAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">الكورس *</label>
            <select
              name="courseId"
              required
              defaultValue={courseFilter ?? ""}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
            >
              <option value="">— اختار الكورس —</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({courseStatusLabels[c.status]?.label ?? c.status})
                </option>
              ))}
            </select>
            {courses.length === 0 && (
              <p className="mt-1 text-[11px] font-semibold text-amber-600">
                مفيش كورسات على المنصة لسه — لازم مدرس ينشئ كورس الأول.
              </p>
            )}
          </div>
          <AssignmentFormFields />
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-xl bg-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-brand-dark"
            >
              إنشاء الواجب
            </button>
          </div>
        </form>
      </section>

      {/* قائمة الواجبات */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900">كل الواجبات ({filtered.length})</h3>
            <p className="mt-1 text-xs font-semibold text-slate-400">
              اضغط على أي واجب عشان تفتح تسليمات الطلبة وتصححها.
            </p>
          </div>
          <form action="/admin/assignments" method="get" className="flex flex-wrap items-center gap-2">
            <select
              name="course"
              defaultValue={courseFilter ?? ""}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-brand"
            >
              <option value="">كل الكورسات</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-slate-600 hover:border-brand hover:text-brand"
            >
              تصفية
            </button>
          </form>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <div className="text-3xl">📭</div>
            <p className="mt-2 text-sm font-semibold text-slate-500">
              {courseFilter ? "مفيش واجبات في الكورس ده." : "لسه مفيش واجبات على المنصة — أنشئ أول واجب من الفورم فوق."}
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {filtered.map((a) => {
              const pending = Math.max(0, a.submissions_count - a.reviewed_count);
              return (
                <li key={a.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/assignments/${a.id}`}
                          className="font-extrabold text-slate-900 hover:text-brand"
                        >
                          {a.title}
                        </Link>
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                            a.is_published ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {a.is_published ? "منشور للطلبة" : "مسودة"}
                        </span>
                        {!configured && (
                          <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                            تجريبي
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500">
                        <span>📚 {courseTitle.get(a.course_id) ?? a.course_title}</span>
                        <span>•</span>
                        <span>الدرجة من {formatNumber(a.max_grade)}</span>
                        <span>•</span>
                        <span>{a.due_at ? `آخر موعد: ${formatCairoDateTime(a.due_at)}` : "من غير موعد تسليم"}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                        <span>
                          {a.submissions_count} تسليم ({a.reviewed_count} متصحح)
                        </span>
                        {pending > 0 && (
                          <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-700">
                            ⏳ {pending} مستني تصحيح
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/reports/assignment/${a.id}`}
                        className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-extrabold text-brand hover:bg-indigo-100"
                      >
                        📊 التقرير
                      </Link>
                      <Link
                        href={`/admin/assignments/${a.id}`}
                        className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:border-brand hover:text-brand"
                      >
                        إدارة التسليمات والتصحيح ←
                      </Link>
                      <form action={adminDeleteAssignmentAction}>
                        <input type="hidden" name="assignmentId" value={a.id} />
                        <ConfirmButton
                          message={`متأكد إنك عايز تحذف الواجب "${a.title}"؟ هيتم حذف كل تسليمات الطلبة والدرجات المرتبطة بيه نهائيًا، ومش هينفع التراجع.`}
                          className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                        >
                          حذف
                        </ConfirmButton>
                      </form>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
