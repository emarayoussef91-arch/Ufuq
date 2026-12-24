import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getStudentAssignmentDetail } from "@/lib/queries";
import { formatCairoDateTime, formatNumber } from "@/lib/format";
import AssignmentSubmitForm from "@/components/AssignmentSubmitForm";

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
    <Link href={`/learn/${courseId}`} className="text-xs font-bold text-slate-400 hover:text-brand">
      ← رجوع للكورس
    </Link>
  );

  if (session.isDemo) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        {backLink}
        <div className="mt-6 text-5xl">📋</div>
        <h1 className="mt-4 text-2xl font-black text-slate-900">الواجبات والتاسكات</h1>
        <p className="mt-2 text-sm leading-7 text-slate-500">الواجبات بتتفعّل بعد ربط المنصة بقاعدة البيانات (Supabase).</p>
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
        <h1 className="mt-4 text-2xl font-black text-slate-900">الواجب ده مش متاح لحسابك</h1>
        <p className="mt-2 text-sm leading-7 text-slate-500">
          الواجبات متاحة للطلبة المشتركين في الكورس فقط. اشترِ الكورس وهيقفل الواجب تلقائيًا أول ما الدفع يتأكد.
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
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-5">
        {backLink}
        <p className="mt-2 text-xs font-bold text-brand">{courseTitle}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-black text-slate-900">📋 {assignment.title}</h1>
          {reviewed ? (
            <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800">
              ✓ متصحح
            </span>
          ) : submission ? (
            <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-800">
              ⏳ مستني تصحيح المدرس
            </span>
          ) : (
            <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-extrabold text-brand">لم يتم التسليم بعد</span>
          )}
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500">
          <span>الدرجة العظمى: {formatNumber(maxGrade)} درجة</span>
          <span>•</span>
          {assignment.due_at ? (
            <span className={duePassed ? "text-rose-600" : "text-slate-500"}>
              آخر موعد للتسليم: {formatCairoDateTime(assignment.due_at)} (بتوقيت القاهرة)
              {duePassed ? " — انتهى الموعد" : ""}
            </span>
          ) : (
            <span>من غير موعد تسليم محدد</span>
          )}
        </p>
      </div>

      {/* تعليمات الواجب */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-black text-slate-900">📌 المطلوب في الواجب</h2>
        {assignment.description ? (
          <p className="mt-3 whitespace-pre-wrap text-sm leading-8 text-slate-700">{assignment.description}</p>
        ) : (
          <p className="mt-2 text-sm font-semibold text-slate-400">المدرس ماضافش تعليمات إضافية للواجب ده.</p>
        )}
        {attachmentUrl && (
          <a
            href={attachmentUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-extrabold text-brand hover:bg-indigo-100"
          >
            📎 فتح ملف/مرفق الواجب
          </a>
        )}
      </section>

      {isOwnerPreview && (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold leading-6 text-amber-800">
          👀 دي معاينة للمدرس/الإدارة — الطلبة المشتركين هم اللي بيسلّموا الواجب، وتسليماتهم بتظهرلك في صفحة إدارة الواجب من
          لوحة المدرس.
        </p>
      )}

      {/* نتيجة التصحيح */}
      {reviewed && submission ? (
        <section className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-emerald-900">✅ نتيجة تصحيح الواجب</h2>
              {submission.reviewed_at && (
                <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                  اتصحح: {formatCairoDateTime(submission.reviewed_at)}
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-white px-5 py-3 text-center">
              <div className="text-2xl font-black text-emerald-700" dir="ltr">
                {formatNumber(Number(submission.grade ?? 0))} / {formatNumber(maxGrade)}
              </div>
              <div className="mt-0.5 text-[11px] font-extrabold text-emerald-600">الدرجة</div>
            </div>
          </div>

          {submission.feedback ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-white px-4 py-3">
              <div className="mb-1 text-[11px] font-extrabold text-emerald-700">💬 تقييم المدرس</div>
              <p className="whitespace-pre-wrap text-sm font-semibold leading-7 text-slate-700">{submission.feedback}</p>
            </div>
          ) : (
            <p className="mt-4 text-xs font-semibold text-slate-400">المدرس ماضافش ملاحظات مكتوبة.</p>
          )}

          <div className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-slate-400">
                تسليمك بتاريخ {formatCairoDateTime(submission.submitted_at)}
              </span>
              {submittedLate && (
                <span className="rounded bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-600">
                  تم التسليم بعد الموعد
                </span>
              )}
            </div>
            {submission.answer_text ? (
              <p className="whitespace-pre-wrap text-sm leading-7 text-slate-700">{submission.answer_text}</p>
            ) : (
              <p className="text-xs font-semibold text-slate-400">مفيش إجابة مكتوبة — التسليم كان بملف.</p>
            )}
            {fileUrl && (
              <a
                href={fileUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-extrabold text-brand hover:bg-indigo-100"
              >
                📎 فتح الملف المسلّم
              </a>
            )}
          </div>
          <p className="mt-3 text-[11px] font-semibold text-slate-500">
            🔒 الواجب اتصحح — مش متاح تعدّل التسليم بعد التصحيح.
          </p>
        </section>
      ) : (
        /* تسليم الواجب أو تعديل التسليم قبل التصحيح */
        !isOwnerPreview && (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-black text-slate-900">
              {submission ? "✏️ تعديل التسليم" : "📤 تسليم الواجب"}
            </h2>
            {submission ? (
              <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-semibold leading-6 text-amber-800">
                تم تسليم الواجب بتاريخ {formatCairoDateTime(submission.submitted_at)} — مستني تصحيح المدرس ⏳. تقدر تعدّل
                إجابتك/ترفع ملف تاني لحد ما المدرس يصحح.
                {submittedLate ? " (تسليم متأخر عن الموعد)" : ""}
              </p>
            ) : duePassed ? (
              <p className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold leading-6 text-rose-700">
                موعد التسليم عدّى — تقدر تسلّم بس هيتسجل إنه متأخر.
              </p>
            ) : (
              <p className="mt-1 text-xs font-semibold leading-6 text-slate-400">
                اكتب إجابتك و/أو ارفع صورة أو PDF للحل، وبعد ما تسلّم هيتسجل إنك سلّمت ومستني تصحيح المدرس.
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
  );
}
