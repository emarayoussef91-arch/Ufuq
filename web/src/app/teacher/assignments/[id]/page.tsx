import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getTeacherAssignmentDetail } from "@/lib/dashboard-queries";
import { formatCairoDateTime, formatNumber, toCairoLocalInput } from "@/lib/format";
import {
  deleteAssignmentAction,
  gradeAssignmentSubmissionAction,
  updateAssignmentAction,
} from "@/app/teacher/actions";

type Params = Promise<{ id: string }>;
type Search = Promise<{ msg?: string; err?: string }>;

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white";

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
      <Link href={`/teacher/courses/${course.id}`} className="text-xs font-bold text-slate-400 hover:text-brand">
        ← رجوع لإدارة الكورس
      </Link>

      {msg && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{err}</p>}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-brand">{course.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-black text-slate-900">📋 {assignment.title}</h2>
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                assignment.is_published ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"
              }`}
            >
              {assignment.is_published ? "منشور للطلبة" : "مسودة"}
            </span>
          </div>
          <p className="mt-1 text-xs font-semibold text-slate-500">
            الدرجة العظمى {formatNumber(maxGrade)} درجة •{" "}
            {assignment.due_at
              ? `آخر موعد للتسليم: ${formatCairoDateTime(assignment.due_at)} (بتوقيت القاهرة)`
              : "من غير موعد تسليم محدد"}
          </p>
          <p className="mt-1 text-xs font-semibold text-slate-400">
            {submissions.length} تسليم ({reviewedCount} متصحح
            {waitingCount > 0 ? ` • ${waitingCount} مستني تصحيحك` : ""})
          </p>
        </div>
        <form action={deleteAssignmentAction}>
          <input type="hidden" name="assignmentId" value={assignment.id} />
          <button
            type="submit"
            className="rounded-xl border border-rose-200 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"
          >
            حذف الواجب
          </button>
        </form>
      </div>

      {!assignment.is_published && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold leading-6 text-amber-800">
          الواجب لسه مسودة — الطلبة مش هيشوفوه ولا هيقدروا يسلّموه لحد ما تعلّم «نشر الواجب للطلبة» من الإعدادات تحت.
        </p>
      )}

      {/* إعدادات الواجب */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-black text-slate-900">إعدادات الواجب</h3>
        <form action={updateAssignmentAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="assignmentId" value={assignment.id} />
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">عنوان الواجب *</label>
            <input
              name="title"
              required
              maxLength={200}
              defaultValue={assignment.title}
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">تعليمات / وصف الواجب</label>
            <textarea
              name="description"
              rows={4}
              maxLength={5000}
              defaultValue={assignment.description ?? ""}
              placeholder="اكتب للطلبة المطلوب منهم في الواجب ده بالتفصيل..."
              className={`${inputCls} leading-7`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              آخر موعد للتسليم — بتوقيت القاهرة (اختياري)
            </label>
            <input
              name="dueAt"
              type="datetime-local"
              defaultValue={toCairoLocalInput(assignment.due_at)}
              dir="ltr"
              className={inputCls}
            />
            <p className="mt-1 text-[11px] font-semibold text-slate-400">سيبه فاضي = من غير موعد تسليم.</p>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">الدرجة العظمى (من كام) *</label>
            <input
              name="maxGrade"
              type="number"
              min={1}
              max={1000}
              step="0.5"
              required
              defaultValue={maxGrade}
              dir="ltr"
              className={inputCls}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-600">
              مرفق الواجب (اختياري) — PDF/صورة (أقصى حجم 10 ميجا) أو رابط خارجي
            </label>
            {assignment.attachment_url && (
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-3 py-2">
                {attachmentUrl ? (
                  <a
                    href={attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-extrabold text-brand hover:underline"
                  >
                    📎 فتح المرفق الحالي {/^https?:\/\//i.test(assignment.attachment_url) ? "(رابط خارجي)" : "(ملف)"}
                  </a>
                ) : (
                  <span className="text-xs font-semibold text-slate-500">📎 فيه مرفق محفوظ حاليًا</span>
                )}
                <label className="flex items-center gap-2 text-xs font-bold text-rose-600">
                  <input type="checkbox" name="removeAttachment" className="h-4 w-4 accent-rose-600" />
                  حذف المرفق الحالي
                </label>
              </div>
            )}
            <input
              type="file"
              name="attachmentFile"
              accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              className="block w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 file:ml-0 file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:bg-indigo-50 file:px-4 file:py-2.5 file:text-xs file:font-extrabold file:text-brand hover:file:bg-indigo-100"
            />
            <input
              name="attachmentLink"
              type="url"
              maxLength={1000}
              dir="ltr"
              placeholder="أو حط رابط مرفق جديد https://... (استبدل المرفق الحالي)"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
            />
            <p className="mt-1 text-[11px] font-semibold text-slate-400">
              ارفع ملف أو حط رابط — مش الاتنين مع بعض. أي ملف/رابط جديد بيستبدل المرفق الحالي، والطلبة المشتركين بس هيعرفوا
              يفتحوه. سيبه فاضي لو مش عايز تغيّر المرفق.
            </p>
          </div>

          <label className="flex items-center gap-2 text-xs font-bold text-slate-600 sm:col-span-2">
            <input
              type="checkbox"
              name="isPublished"
              defaultChecked={assignment.is_published}
              className="h-4 w-4 accent-indigo-600"
            />
            نشر الواجب للطلبة (لو شلتها الواجب بيرجع مسودة ومش هيظهر للطلبة)
          </label>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-xl bg-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-brand-dark"
            >
              حفظ الإعدادات
            </button>
          </div>
        </form>
      </section>

      {/* تسليمات الطلبة */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-slate-900">تسليمات الطلبة ({submissions.length})</h3>
          {waitingCount > 0 && (
            <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-700">
              ⏳ {waitingCount} تسليم مستني تصحيحك
            </span>
          )}
        </div>
        <p className="mt-1 text-xs font-semibold leading-6 text-slate-400">
          افتح تسليم الطالب، شوف إجابته (المكتوبة و/أو الملف المرفوع)، اكتب الدرجة والتقييم بتاعك، وبعدها اضغط «حفظ الدرجة
          والتقييم» — الطالب هيشوف الدرجة والتقييم على طول. تقدر تعدّل الدرجة/التقييم في أي وقت.
        </p>

        {submissions.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
            لسه محدش سلّم الواجب ده. أول ما طالب يسلّم هتلاقي تسليمه هنا.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {submissions.map((s) => {
              const reviewed = Boolean(s.reviewed_at);
              const late =
                Boolean(assignment.due_at) && new Date(s.submitted_at).getTime() > new Date(assignment.due_at as string).getTime();
              return (
                <div
                  key={s.id}
                  className={`rounded-2xl border p-4 ${
                    reviewed ? "border-emerald-200 bg-emerald-50/30" : "border-amber-200 bg-amber-50/30"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-black text-slate-900">{s.student_name}</div>
                      {s.student_email && (
                        <div className="text-[11px] font-normal text-slate-400" dir="ltr">
                          {s.student_email}
                        </div>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-400">
                        <span>سلّم: {formatCairoDateTime(s.submitted_at)}</span>
                        {late && <span className="rounded bg-rose-50 px-1.5 py-0.5 font-extrabold text-rose-600">متأخر عن الموعد</span>}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs font-extrabold">
                      {reviewed ? (
                        <>
                          <span className="rounded-lg bg-white px-2.5 py-1 text-slate-700" dir="ltr">
                            {formatNumber(Number(s.grade ?? 0))} / {formatNumber(maxGrade)}
                          </span>
                          <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-emerald-800">
                            ✓ متصحح وظاهر للطالب
                          </span>
                        </>
                      ) : (
                        <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-amber-800">مستني تصحيحك ⏳</span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 grid gap-3 lg:grid-cols-2">
                    {/* إجابة الطالب */}
                    <div className="space-y-2">
                      {s.answer_text ? (
                        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                          <div className="mb-1 text-[10px] font-extrabold text-slate-400">إجابة الطالب المكتوبة</div>
                          <p className="whitespace-pre-wrap text-sm font-semibold leading-7 text-slate-700">
                            {s.answer_text}
                          </p>
                        </div>
                      ) : (
                        <p className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-400">
                          الطالب مكتبش إجابة نصية.
                        </p>
                      )}
                      {s.fileUrl ? (
                        <a
                          href={s.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-extrabold text-brand hover:bg-indigo-100"
                        >
                          📎 فتح ملف الإجابة المرفوع (PDF / صورة)
                        </a>
                      ) : s.file_url ? (
                        <p className="text-[11px] font-semibold text-amber-600">
                          📎 فيه ملف إجابة مرفوع بس الرابط مش متاح حاليًا — حدّث الصفحة.
                        </p>
                      ) : (
                        <p className="text-[11px] font-semibold text-slate-400">الطالب مرفعش ملف.</p>
                      )}
                    </div>

                    {/* التصحيح */}
                    <form action={gradeAssignmentSubmissionAction} className="rounded-xl border border-slate-200 bg-white p-3.5">
                      <input type="hidden" name="assignmentId" value={assignment.id} />
                      <input type="hidden" name="submissionId" value={s.id} />
                      <div className="grid gap-3 sm:grid-cols-[150px_1fr]">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-600">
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
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-600">التقييم / ملاحظات للطالب</label>
                          <textarea
                            name="feedback"
                            rows={3}
                            maxLength={2000}
                            defaultValue={s.feedback ?? ""}
                            placeholder="مثال: حل ممتاز، بس راجع الخطوة الأخيرة..."
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm leading-6 outline-none focus:border-brand focus:bg-white"
                          />
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md shadow-emerald-500/20 hover:bg-emerald-700"
                        >
                          {reviewed ? "تحديث الدرجة والتقييم" : "✅ حفظ الدرجة والتقييم"}
                        </button>
                        {reviewed && s.reviewed_at && (
                          <span className="text-[11px] font-semibold text-slate-400">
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
