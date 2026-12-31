import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getTeacherAssignmentDetail } from "@/lib/services/dashboard-queries";
import { formatCairoDateTime, formatNumber } from "@/lib/utils/format";
import {
  deleteAssignmentAction,
  gradeAssignmentSubmissionAction,
  updateAssignmentAction,
} from "@/app/teacher/actions";
import AssignmentFormFields from "@/components/learning/AssignmentFormFields";
import ConfirmButton from "@/components/shared/ConfirmButton";

type Params = Promise<{ id: string }>;
type Search = Promise<{ msg?: string; err?: string }>;

export default async function TeacherAssignmentPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  await connection();
  const { id } = await params;
  const { msg, err } = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login");

  const detail = await getTeacherAssignmentDetail(id, session.userId);
  if (!detail) notFound();
  const { assignment, course, attachmentUrl, submissions } = detail;

  const maxGrade = Number(assignment.max_grade ?? 100);
  const reviewedCount = submissions.filter((s) => Boolean(s.reviewed_at)).length;
  const waitingCount = submissions.length - reviewedCount;

  return (
    <div className="space-y-6">
      <Link
        href={`/teacher/courses/${course.id}`}
        className="text-xs font-bold text-uf-ink-3 hover:text-uf-brand-ink"
      >
        ← رجوع لإدارة الكورس
      </Link>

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

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-uf-brand-ink">{course.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-black text-uf-ink">📋 {assignment.title}</h2>
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                assignment.is_published
                  ? "bg-uf-teal-soft text-uf-teal-ink"
                  : "bg-uf-surface-muted text-uf-ink-2"
              }`}
            >
              {assignment.is_published ? "منشور للطلبة" : "مسودة"}
            </span>
          </div>
          <p className="mt-1 text-xs font-semibold text-uf-ink-3">
            الدرجة العظمى {formatNumber(maxGrade)} درجة •{" "}
            {assignment.due_at
              ? `آخر موعد للتسليم: ${formatCairoDateTime(assignment.due_at)} (بتوقيت القاهرة)`
              : "من غير موعد تسليم محدد"}
          </p>
          <p className="mt-1 text-xs font-semibold text-uf-ink-3">
            {submissions.length} تسليم ({reviewedCount} متصحح
            {waitingCount > 0 ? ` • ${waitingCount} مستني تصحيحك` : ""})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/teacher/reports/assignment/${assignment.id}`}
            className="rounded-xl border border-uf-brand/25 bg-uf-brand-soft px-4 py-2 text-xs font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
          >
            📊 تقرير الواجب للطباعة
          </Link>
          <form action={deleteAssignmentAction}>
            <input type="hidden" name="assignmentId" value={assignment.id} />
            <ConfirmButton
              message={`متأكد إنك عايز تحذف الواجب "${assignment.title}"؟ هيتم حذف ${submissions.length} تسليم ودرجاتهم نهائيًا، ومش هينفع التراجع.`}
              className="rounded-xl border border-uf-danger/25 px-4 py-2 text-xs font-bold text-uf-danger hover:bg-uf-danger-soft disabled:opacity-60"
              pendingText="جاري الحذف..."
            >
              حذف الواجب
            </ConfirmButton>
          </form>
        </div>
      </div>

      {!assignment.is_published && (
        <p className="rounded-xl border border-uf-warning/25 bg-uf-warning-soft px-4 py-3 text-xs font-semibold leading-6 text-uf-warning">
          الواجب لسه مسودة — الطلبة مش هيشوفوه ولا هيقدروا يسلّموه لحد ما تعلّم «نشر الواجب للطلبة» من
          الإعدادات تحت.
        </p>
      )}

      {/* إعدادات الواجب */}
      <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-6">
        <h3 className="text-base font-black text-uf-ink">إعدادات الواجب</h3>
        <form action={updateAssignmentAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="assignmentId" value={assignment.id} />
          <AssignmentFormFields
            defaults={{
              title: assignment.title,
              description: assignment.description,
              dueAt: assignment.due_at,
              maxGrade,
              isPublished: assignment.is_published,
              attachment_url: assignment.attachment_url,
            }}
            existingAttachment
            attachmentOpenHref={attachmentUrl}
          />
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-xl bg-uf-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover"
            >
              حفظ الإعدادات
            </button>
          </div>
        </form>
      </section>

      {/* تسليمات الطلبة */}
      <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-uf-ink">
            تسليمات الطلبة ({submissions.length})
          </h3>
          {waitingCount > 0 && (
            <span className="rounded-lg bg-uf-warning-soft px-2.5 py-1 text-[11px] font-extrabold text-uf-warning">
              ⏳ {waitingCount} تسليم مستني تصحيحك
            </span>
          )}
        </div>
        <p className="mt-1 text-xs font-semibold leading-6 text-uf-ink-3">
          افتح تسليم الطالب، شوف إجابته (المكتوبة و/أو الملف المرفوع)، اكتب الدرجة والتقييم بتاعك،
          وبعدها اضغط «حفظ الدرجة والتقييم» — الطالب هيشوف الدرجة والتقييم على طول. تقدر تعدّل
          الدرجة/التقييم في أي وقت.
        </p>

        {submissions.length === 0 ? (
          <p className="mt-4 rounded-xl bg-uf-surface-muted px-4 py-3 text-sm text-uf-ink-3">
            لسه محدش سلّم الواجب ده. أول ما طالب يسلّم هتلاقي تسليمه هنا.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {submissions.map((s) => {
              const reviewed = Boolean(s.reviewed_at);
              const late =
                Boolean(assignment.due_at) &&
                new Date(s.submitted_at).getTime() >
                  new Date(assignment.due_at as string).getTime();
              return (
                <div
                  key={s.id}
                  className={`rounded-uf-xl border p-4 ${
                    reviewed
                      ? "border-uf-teal/30 bg-uf-teal-soft/30"
                      : "border-uf-warning/25 bg-uf-warning-soft/30"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-black text-uf-ink">{s.student_name}</div>
                      {s.student_email && (
                        <div className="text-[11px] font-normal text-uf-ink-3" dir="ltr">
                          {s.student_email}
                        </div>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-uf-ink-3">
                        <span>سلّم: {formatCairoDateTime(s.submitted_at)}</span>
                        {late && (
                          <span className="rounded bg-uf-danger-soft px-1.5 py-0.5 font-extrabold text-uf-danger">
                            متأخر عن الموعد
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs font-extrabold">
                      {reviewed ? (
                        <>
                          <span
                            className="rounded-lg bg-uf-surface px-2.5 py-1 text-uf-ink-2"
                            dir="ltr"
                          >
                            {formatNumber(Number(s.grade ?? 0))} / {formatNumber(maxGrade)}
                          </span>
                          <span className="rounded-lg bg-uf-teal-soft px-2.5 py-1 text-uf-teal-ink">
                            ✓ متصحح وظاهر للطالب
                          </span>
                        </>
                      ) : (
                        <span className="rounded-lg bg-uf-gold-soft px-2.5 py-1 text-uf-warning">
                          مستني تصحيحك ⏳
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 grid gap-3 lg:grid-cols-2">
                    {/* إجابة الطالب */}
                    <div className="space-y-2">
                      {s.answer_text ? (
                        <div className="rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5">
                          <div className="mb-1 text-[10px] font-extrabold text-uf-ink-3">
                            إجابة الطالب المكتوبة
                          </div>
                          <p className="whitespace-pre-wrap text-sm font-semibold leading-7 text-uf-ink-2">
                            {s.answer_text}
                          </p>
                        </div>
                      ) : (
                        <p className="rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-xs font-semibold text-uf-ink-3">
                          الطالب مكتبش إجابة نصية.
                        </p>
                      )}
                      {s.fileUrl ? (
                        <a
                          href={s.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-uf-brand/25 bg-uf-brand-soft px-3 py-2 text-xs font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
                        >
                          📎 فتح ملف الإجابة المرفوع (PDF / صورة)
                        </a>
                      ) : s.file_url ? (
                        <p className="text-[11px] font-semibold text-uf-warning">
                          📎 فيه ملف إجابة مرفوع بس الرابط مش متاح حاليًا — حدّث الصفحة.
                        </p>
                      ) : (
                        <p className="text-[11px] font-semibold text-uf-ink-3">الطالب مرفعش ملف.</p>
                      )}
                    </div>

                    {/* التصحيح */}
                    <form
                      action={gradeAssignmentSubmissionAction}
                      className="rounded-xl border border-uf-border bg-uf-surface p-3.5"
                    >
                      <input type="hidden" name="assignmentId" value={assignment.id} />
                      <input type="hidden" name="submissionId" value={s.id} />
                      <div className="grid gap-3 sm:grid-cols-[150px_1fr]">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                            الدرجة (من {formatNumber(maxGrade)})
                          </label>
                          <input
                            name="grade"
                            type="number"
                            required
                            min={0}
                            max={maxGrade}
                            step="0.5"
                            defaultValue={s.grade ?? ""}
                            placeholder="0"
                            dir="ltr"
                            className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                            التقييم / ملاحظات للطالب
                          </label>
                          <textarea
                            name="feedback"
                            rows={3}
                            maxLength={2000}
                            defaultValue={s.feedback ?? ""}
                            placeholder="مثال: حل ممتاز، بس راجع الخطوة الأخيرة..."
                            className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm leading-6 outline-none focus:border-uf-brand focus:bg-uf-surface"
                          />
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          className="rounded-xl bg-uf-teal px-5 py-2.5 text-xs font-extrabold text-white shadow-uf-sm hover:bg-uf-teal"
                        >
                          {reviewed ? "تحديث الدرجة والتقييم" : "✅ حفظ الدرجة والتقييم"}
                        </button>
                        {reviewed && s.reviewed_at && (
                          <span className="text-[11px] font-semibold text-uf-ink-3">
                            اتصحح: {formatCairoDateTime(s.reviewed_at)}
                          </span>
                        )}
                      </div>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
