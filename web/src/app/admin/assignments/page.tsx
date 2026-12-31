import { connection } from "next/server";
import Link from "next/link";
import { getAdminAssignmentsData } from "@/lib/services/dashboard-queries";
import { courseStatusLabels, formatCairoDateTime, formatNumber } from "@/lib/utils/format";
import { adminCreateAssignmentAction, adminDeleteAssignmentAction } from "@/app/admin/actions";
import AssignmentFormFields from "@/components/learning/AssignmentFormFields";
import ConfirmButton from "@/components/shared/ConfirmButton";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type Search = Promise<{ msg?: string; err?: string; course?: string }>;

export default async function AdminAssignmentsPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const { msg, err, course: courseFilter } = await searchParams;
  const { assignments, courses } = await getAdminAssignmentsData();
  const configured = isSupabaseConfigured();

  const filtered = courseFilter
    ? assignments.filter((a) => a.course_id === courseFilter)
    : assignments;
  const courseTitle = new Map(courses.map((c) => [c.id, c.title]));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-uf-ink">📋 الواجبات والتسليمات</h2>
        <p className="mt-1 text-sm leading-6 text-uf-ink-2">
          إدارة كاملة لكل واجبات المنصة: أنشئ واجب لأي كورس، عدّل المواعيد والدرجات والمرفقات، صحّح
          تسليمات الطلبة، أو احذف واجب نهائيًا. المدرس بيشوف نفس الواجبات في لوحته.
        </p>
      </div>

      {msg && (
        <p
          role="status"
          className="rounded-xl bg-uf-teal-soft px-4 py-3 text-sm font-semibold text-uf-teal-ink"
        >
          {msg}
        </p>
      )}
      {err && (
        <p
          role="alert"
          className="rounded-xl bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger"
        >
          {err}
        </p>
      )}

      {/* إنشاء واجب جديد */}
      <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-6">
        <h3 className="text-base font-black text-uf-ink">+ إنشاء واجب جديد</h3>
        <p className="mt-1 text-xs font-semibold leading-6 text-uf-ink-3">
          اختار الكورس واملأ بيانات الواجب. الواجب المنشور بيظهر للطلبة المشتركين في الكورس على طول،
          وبيوصلهم إشعار بيه.
        </p>
        <form action={adminCreateAssignmentAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-uf-ink-2">الكورس *</label>
            <select
              name="courseId"
              required
              defaultValue={courseFilter ?? ""}
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
            >
              <option value="">— اختار الكورس —</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({courseStatusLabels[c.status]?.label ?? c.status})
                </option>
              ))}
            </select>
            {courses.length === 0 && (
              <p className="mt-1 text-[11px] font-semibold text-uf-warning">
                مفيش كورسات على المنصة لسه — لازم مدرس ينشئ كورس الأول.
              </p>
            )}
          </div>
          <AssignmentFormFields />
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-xl bg-uf-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover"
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
            <h3 className="text-base font-black text-uf-ink">كل الواجبات ({filtered.length})</h3>
            <p className="mt-1 text-xs font-semibold text-uf-ink-3">
              اضغط على أي واجب عشان تفتح تسليمات الطلبة وتصححها.
            </p>
          </div>
          <form
            action="/admin/assignments"
            method="get"
            className="flex flex-wrap items-center gap-2"
          >
            <select
              name="course"
              defaultValue={courseFilter ?? ""}
              className="rounded-xl border border-uf-border bg-uf-surface px-3 py-2 text-xs font-semibold outline-none focus:border-uf-brand"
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
              className="rounded-xl border border-uf-border bg-uf-surface px-4 py-2 text-xs font-extrabold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
            >
              تصفية
            </button>
          </form>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-4 rounded-uf-xl border border-dashed border-uf-border bg-uf-surface p-10 text-center">
            <div className="text-3xl">📭</div>
            <p className="mt-2 text-sm font-semibold text-uf-ink-3">
              {courseFilter
                ? "مفيش واجبات في الكورس ده."
                : "لسه مفيش واجبات على المنصة — أنشئ أول واجب من الفورم فوق."}
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {filtered.map((a) => {
              const pending = Math.max(0, a.submissions_count - a.reviewed_count);
              return (
                <li key={a.id} className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/assignments/${a.id}`}
                          className="font-extrabold text-uf-ink hover:text-uf-brand-ink"
                        >
                          {a.title}
                        </Link>
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                            a.is_published
                              ? "bg-uf-teal-soft text-uf-teal-ink"
                              : "bg-uf-surface-muted text-uf-ink-2"
                          }`}
                        >
                          {a.is_published ? "منشور للطلبة" : "مسودة"}
                        </span>
                        {!configured && (
                          <span className="rounded-lg bg-uf-gold-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-warning">
                            تجريبي
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-uf-ink-3">
                        <span>📚 {courseTitle.get(a.course_id) ?? a.course_title}</span>
                        <span>•</span>
                        <span>الدرجة من {formatNumber(a.max_grade)}</span>
                        <span>•</span>
                        <span>
                          {a.due_at
                            ? `آخر موعد: ${formatCairoDateTime(a.due_at)}`
                            : "من غير موعد تسليم"}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-uf-ink-3">
                        <span>
                          {a.submissions_count} تسليم ({a.reviewed_count} متصحح)
                        </span>
                        {pending > 0 && (
                          <span className="rounded-lg bg-uf-warning-soft px-2 py-0.5 text-[11px] font-extrabold text-uf-warning">
                            ⏳ {pending} مستني تصحيح
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/reports/assignment/${a.id}`}
                        className="rounded-xl border border-uf-brand/25 bg-uf-brand-soft px-4 py-2 text-xs font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
                      >
                        📊 التقرير
                      </Link>
                      <Link
                        href={`/admin/assignments/${a.id}`}
                        className="rounded-xl border border-uf-border px-4 py-2 text-xs font-bold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
                      >
                        إدارة التسليمات والتصحيح ←
                      </Link>
                      <form action={adminDeleteAssignmentAction}>
                        <input type="hidden" name="assignmentId" value={a.id} />
                        <ConfirmButton
                          message={`متأكد إنك عايز تحذف الواجب "${a.title}"؟ هيتم حذف كل تسليمات الطلبة والدرجات المرتبطة بيه نهائيًا، ومش هينفع التراجع.`}
                          className="rounded-xl border border-uf-danger/25 px-3 py-2 text-xs font-bold text-uf-danger hover:bg-uf-danger-soft disabled:opacity-60"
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
