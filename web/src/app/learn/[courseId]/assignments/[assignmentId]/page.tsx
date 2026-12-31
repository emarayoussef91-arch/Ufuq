import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getStudentAssignmentDetail } from "@/lib/services/queries";
import { formatCairoDateTime, formatNumber } from "@/lib/utils/format";
import AssignmentSubmitForm from "@/components/learning/AssignmentSubmitForm";

type Params = Promise<{ courseId: string; assignmentId: string }>;

/** هل عدّى موعد التسليم؟ (برّه الكومبوننت عشان قاعدة النقاء في React) */
function isPastDue(dueAt: string | null): boolean {
  if (!dueAt) return false;
  const ms = new Date(dueAt).getTime();
  return Number.isFinite(ms) && Date.now() > ms;
}

export default async function StudentAssignmentPage({ params }: { params: Params }) {
  await connection();
  const { courseId, assignmentId } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=/learn/${courseId}/assignments/${assignmentId}`);

  const backLink = (
    <Link
      href={`/learn/${courseId}`}
      className="text-xs font-bold text-uf-ink-3 hover:text-uf-brand-ink"
    >
      ← رجوع للكورس
    </Link>
  );

  if (session.isDemo) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        {backLink}
        <div className="mt-6 text-5xl">📋</div>
        <h1 className="mt-4 text-2xl font-black text-uf-ink">الواجبات والتاسكات</h1>
        <p className="mt-2 text-sm leading-7 text-uf-ink-3">
          الواجبات بتتفعّل بعد ربط المنصة بقاعدة البيانات (Supabase).
        </p>
      </div>
    );
  }

  const data = await getStudentAssignmentDetail(courseId, assignmentId, session.userId);
  if (data.status === "notfound") notFound();
  if (data.status === "forbidden") {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        {backLink}
        <div className="mt-6 text-5xl">🔒</div>
        <h1 className="mt-4 text-2xl font-black text-uf-ink">الواجب ده مش متاح لحسابك</h1>
        <p className="mt-2 text-sm leading-7 text-uf-ink-3">
          الواجبات متاحة للطلبة المشتركين في الكورس فقط. اشترِ الكورس وهيقفل الواجب تلقائيًا أول ما
          الدفع يتأكد.
        </p>
      </div>
    );
  }

  const { assignment, courseTitle, submission, attachmentUrl, fileUrl, isOwnerPreview } = data;
  const maxGrade = Number(assignment.max_grade ?? 100);
  const reviewed = Boolean(submission?.reviewed_at);
  const dueMs = assignment.due_at ? new Date(assignment.due_at).getTime() : null;
  const duePassed = isPastDue(assignment.due_at);
  const submittedLate =
    Boolean(submission) && dueMs !== null && new Date(submission!.submitted_at).getTime() > dueMs;

  return (
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-3xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <nav
            aria-label="مسار التصفح"
            className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/dashboard" className="rounded transition-colors hover:text-white">
              لوحة التحكم
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              href={`/learn/${courseId}`}
              className="rounded transition-colors hover:text-white"
            >
              الكورس
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">واجب</span>
          </nav>
          <p className="mt-3 text-xs font-bold text-[#8ab4ff]">{courseTitle}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <h1 className="text-[clamp(1.5rem,3.2vw,2.2rem)] font-extrabold leading-[1.35] tracking-[-.01em] text-white">
              📋 {assignment.title}
            </h1>
            {reviewed ? (
              <span className="rounded-full bg-uf-teal-soft px-2.5 py-1 text-[11px] font-extrabold text-uf-teal-ink">
                ✓ متصحح
              </span>
            ) : submission ? (
              <span className="rounded-full bg-uf-gold-soft px-2.5 py-1 text-[11px] font-extrabold text-uf-warning">
                ⏳ مستني تصحيح المدرس
              </span>
            ) : (
              <span className="rounded-full bg-uf-brand-soft px-2.5 py-1 text-[11px] font-extrabold text-uf-brand-ink">
                لم يتم التسليم بعد
              </span>
            )}
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#b6c5db]">
            <span>الدرجة العظمى: {formatNumber(maxGrade)} درجة</span>
            <span>•</span>
            {assignment.due_at ? (
              <span className={duePassed ? "text-[#ff9a9a]" : "text-[#b6c5db]"}>
                آخر موعد للتسليم: {formatCairoDateTime(assignment.due_at)} (بتوقيت القاهرة)
                {duePassed ? " — انتهى الموعد" : ""}
              </span>
            ) : (
              <span>من غير موعد تسليم محدد</span>
            )}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-5 text-xs font-bold">{backLink}</div>

        {/* تعليمات الواجب */}
        <section className="rounded-uf-xl border border-uf-border bg-uf-surface p-6">
          <h2 className="text-base font-black text-uf-ink">📌 المطلوب في الواجب</h2>
          {assignment.description ? (
            <p className="mt-3 whitespace-pre-wrap text-sm leading-8 text-uf-ink-2">
              {assignment.description}
            </p>
          ) : (
            <p className="mt-2 text-sm font-semibold text-uf-ink-3">
              المدرس ماضافش تعليمات إضافية للواجب ده.
            </p>
          )}
          {attachmentUrl && (
            <a
              href={attachmentUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-xl border border-uf-brand/25 bg-uf-brand-soft px-4 py-2.5 text-xs font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
            >
              📎 فتح ملف/مرفق الواجب
            </a>
          )}
        </section>

        {isOwnerPreview && (
          <p className="mt-4 rounded-xl border border-uf-warning/25 bg-uf-warning-soft px-4 py-3 text-xs font-semibold leading-6 text-uf-warning">
            👀 دي معاينة للمدرس/الإدارة — الطلبة المشتركين هم اللي بيسلّموا الواجب، وتسليماتهم
            بتظهرلك في صفحة إدارة الواجب من لوحة المدرس.
          </p>
        )}

        {/* نتيجة التصحيح */}
        {reviewed && submission ? (
          <section className="mt-5 rounded-uf-xl border border-uf-teal/30 bg-uf-teal-soft/40 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-uf-teal-ink">✅ نتيجة تصحيح الواجب</h2>
                {submission.reviewed_at && (
                  <p className="mt-1 text-[11px] font-semibold text-uf-teal-ink">
                    اتصحح: {formatCairoDateTime(submission.reviewed_at)}
                  </p>
                )}
              </div>
              <div className="rounded-uf-xl border border-uf-teal/30 bg-uf-surface px-5 py-3 text-center">
                <div className="text-2xl font-black text-uf-teal-ink" dir="ltr">
                  {formatNumber(Number(submission.grade ?? 0))} / {formatNumber(maxGrade)}
                </div>
                <div className="mt-0.5 text-[11px] font-extrabold text-uf-teal-ink">الدرجة</div>
              </div>
            </div>

            {submission.feedback ? (
              <div className="mt-4 rounded-xl border border-uf-teal/30 bg-uf-surface px-4 py-3">
                <div className="mb-1 text-[11px] font-extrabold text-uf-teal-ink">
                  💬 تقييم المدرس
                </div>
                <p className="whitespace-pre-wrap text-sm font-semibold leading-7 text-uf-ink-2">
                  {submission.feedback}
                </p>
              </div>
            ) : (
              <p className="mt-4 text-xs font-semibold text-uf-ink-3">
                المدرس ماضافش ملاحظات مكتوبة.
              </p>
            )}

            <div className="mt-4 rounded-xl border border-uf-border bg-uf-surface px-4 py-3">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-uf-ink-3">
                  تسليمك بتاريخ {formatCairoDateTime(submission.submitted_at)}
                </span>
                {submittedLate && (
                  <span className="rounded bg-uf-danger-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-danger">
                    تم التسليم بعد الموعد
                  </span>
                )}
              </div>
              {submission.answer_text ? (
                <p className="whitespace-pre-wrap text-sm leading-7 text-uf-ink-2">
                  {submission.answer_text}
                </p>
              ) : (
                <p className="text-xs font-semibold text-uf-ink-3">
                  مفيش إجابة مكتوبة — التسليم كان بملف.
                </p>
              )}
              {fileUrl && (
                <a
                  href={fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-2 rounded-lg border border-uf-brand/25 bg-uf-brand-soft px-3 py-2 text-xs font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
                >
                  📎 فتح الملف المسلّم
                </a>
              )}
            </div>
            <p className="mt-3 text-[11px] font-semibold text-uf-ink-3">
              🔒 الواجب اتصحح — مش متاح تعدّل التسليم بعد التصحيح.
            </p>
          </section>
        ) : (
          /* تسليم الواجب أو تعديل التسليم قبل التصحيح */
          !isOwnerPreview && (
            <section className="mt-5 rounded-uf-xl border border-uf-border bg-uf-surface p-6">
              <h2 className="text-base font-black text-uf-ink">
                {submission ? "✏️ تعديل التسليم" : "📤 تسليم الواجب"}
              </h2>
              {submission ? (
                <p className="mt-2 rounded-xl border border-uf-warning/25 bg-uf-warning-soft px-3 py-2.5 text-xs font-semibold leading-6 text-uf-warning">
                  تم تسليم الواجب بتاريخ {formatCairoDateTime(submission.submitted_at)} — مستني
                  تصحيح المدرس ⏳. تقدر تعدّل إجابتك/ترفع ملف تاني لحد ما المدرس يصحح.
                  {submittedLate ? " (تسليم متأخر عن الموعد)" : ""}
                </p>
              ) : duePassed ? (
                <p className="mt-2 rounded-xl border border-uf-danger/25 bg-uf-danger-soft px-3 py-2.5 text-xs font-semibold leading-6 text-uf-danger">
                  موعد التسليم عدّى — تقدر تسلّم بس هيتسجل إنه متأخر.
                </p>
              ) : (
                <p className="mt-1 text-xs font-semibold leading-6 text-uf-ink-3">
                  اكتب إجابتك و/أو ارفع صورة أو PDF للحل، وبعد ما تسلّم هيتسجل إنك سلّمت ومستني تصحيح
                  المدرس.
                </p>
              )}
              <div className="mt-4">
                <AssignmentSubmitForm
                  courseId={courseId}
                  assignmentId={assignment.id}
                  initialText={submission?.answer_text ?? ""}
                  existingFileUrl={fileUrl}
                  alreadySubmitted={Boolean(submission)}
                />
              </div>
            </section>
          )
        )}
      </div>
    </div>
  );
}
