import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getCategories } from "@/lib/services/queries";
import {
  getTeacherAssignments,
  getTeacherCourseForEdit,
  getTeacherLiveSessions,
  getTeacherQuizzes,
} from "@/lib/services/dashboard-queries";
import {
  courseStatusLabels,
  formatCairoDateTime,
  formatDuration,
  formatLessonsCount,
  formatNumber,
  formatPrice,
  formatSectionsCount,
  getCourseQualityIssues,
  lessonTypeLabels,
} from "@/lib/utils/format";
import CourseForm from "../new/CourseForm";
import LiveSessionsManager from "@/components/courses/LiveSessionsManager";
import ConfirmButton from "@/components/shared/ConfirmButton";
import {
  addLessonAction,
  addSectionAction,
  createAssignmentAction,
  createQuizAction,
  deleteAssignmentAction,
  deleteCourseAction,
  deleteLessonAction,
  deleteQuizAction,
  deleteSectionAction,
  submitCourseAction,
} from "@/app/teacher/actions";

type Params = Promise<{ id: string }>;
type Search = Promise<{ msg?: string; err?: string }>;

export default async function TeacherCoursePage({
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

  const [data, categories, quizzes, liveSessions, assignments] = await Promise.all([
    getTeacherCourseForEdit(id, session.userId),
    getCategories(),
    getTeacherQuizzes(id),
    getTeacherLiveSessions(id),
    getTeacherAssignments(id),
  ]);
  if (!data) notFound();

  const { course, sections } = data;
  const allLessons = sections.flatMap((s) => s.lessons);
  const st = courseStatusLabels[course.status] ?? courseStatusLabels.draft;
  // المدرس يقدر يعدّل بيانات الكورس ويضيف/يحذف أقسام ودروس وواجبات في أي وقت (حتى بعد النشر)
  const canEditContent = course.status !== "archived";
  const canSubmit = course.status === "draft" || course.status === "rejected";
  const qualityIssues = getCourseQualityIssues({
    description: course.description,
    thumbnail_url: course.thumbnail_url,
    price: Number(course.price),
    sections,
    teacherName: session.profile.full_name,
  });
  const hasBlocker = qualityIssues.some((i) => i.severity === "blocker");

  return (
    <div className="space-y-6">
      <Link href="/teacher" className="text-xs font-bold text-uf-ink-3 hover:text-uf-brand-ink">
        ← رجوع لكورساتي
      </Link>

      {msg && (
        <p className="rounded-xl bg-uf-teal-soft px-4 py-3 text-sm font-semibold text-uf-teal-ink">
          {msg}
        </p>
      )}
      {err && (
        <p className="rounded-xl bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger">
          {err}
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-black text-uf-ink">{course.title}</h2>
            <span className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${st.cls}`}>
              {st.label}
            </span>
          </div>
          <p className="mt-1 text-xs font-semibold text-uf-ink-2">
            {formatPrice(Number(course.price))} • {formatSectionsCount(sections.length)} •{" "}
            {formatLessonsCount(allLessons.length)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/teacher/courses/${course.id}/students`}
            className="rounded-xl border border-uf-brand/25 bg-uf-brand-soft px-4 py-2 text-xs font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
          >
            👥 متابعة الطلبة
          </Link>
          <Link
            href={`/teacher/reports/course/${course.id}`}
            className="rounded-xl border border-uf-brand/25 bg-uf-brand-soft px-4 py-2 text-xs font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
          >
            📊 تقرير الكورس الشامل
          </Link>
          {canSubmit && (
            <form action={submitCourseAction}>
              <input type="hidden" name="courseId" value={course.id} />
              <button
                type="submit"
                disabled={hasBlocker}
                title={hasBlocker ? "أضف درسًا واحدًا على الأقل قبل الإرسال للمراجعة" : undefined}
                className="rounded-xl bg-uf-gold px-4 py-2 text-xs font-extrabold text-white hover:bg-uf-gold/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                إرسال للمراجعة
              </button>
            </form>
          )}
          {canEditContent && (
            <form action={deleteCourseAction}>
              <input type="hidden" name="courseId" value={course.id} />
              <ConfirmButton
                message={`⚠️ متأكد إنك عايز تحذف الكورس "${course.title}" نهائيًا؟\n\nهيتم حذف الكورس بكل محتواه (الأقسام والدروس والامتحانات والواجبات والشهادات وتسجيلات الطلبة)، وكمان كل طلبات الشراء المرتبطة بيه — يعني سجل الطلبات والأرباح المرتبطة بالكورس ده هيضيع ومش هيرجع. التحويلات اللي اتعملت قبل كده هتفضل محفوظة.\n\nمش هينفع التراجع.`}
                className="rounded-xl border border-uf-danger/25 px-4 py-2 text-xs font-bold text-uf-danger hover:bg-uf-danger-soft disabled:opacity-60"
                pendingText="جاري حذف الكورس..."
              >
                حذف الكورس
              </ConfirmButton>
            </form>
          )}
          {course.status === "published" && (
            <Link
              href={`/courses/${course.slug}`}
              className="rounded-xl border border-uf-teal/30 bg-uf-teal-soft px-4 py-2 text-xs font-extrabold text-uf-teal-ink hover:bg-uf-teal-soft"
            >
              عرض الصفحة العامة ←
            </Link>
          )}
        </div>
      </div>

      {course.status === "rejected" && course.rejection_reason && (
        <p className="rounded-xl border border-uf-danger/25 bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger">
          سبب الرفض: {course.rejection_reason} — عدّل المطلوب وابعت الكورس للمراجعة تاني.
        </p>
      )}
      {course.status === "pending_review" && (
        <p className="rounded-xl border border-uf-warning/25 bg-uf-warning-soft px-4 py-3 text-sm font-semibold text-uf-warning">
          الكورس قيد المراجعة من الإدارة — هيظهر للطلبة أول ما يتم اعتماده.
        </p>
      )}

      {qualityIssues.length > 0 && canEditContent && (
        <div className="rounded-uf-xl border border-uf-warning/25 bg-uf-warning-soft p-4">
          <h3 className="text-sm font-extrabold text-uf-warning">مراجعة جاهزية الكورس قبل النشر</h3>
          <ul className="mt-2 space-y-1.5 text-xs font-semibold text-uf-warning">
            {qualityIssues.map((issue) => (
              <li key={issue.code} className="flex items-start gap-2">
                <span aria-hidden="true">{issue.severity === "blocker" ? "⛔" : "⚠️"}</span>
                <span>{issue.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <CourseForm
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        course={course}
      />

      {/* Sections & lessons */}
      <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-uf-ink">الأقسام والدروس</h2>
            <p className="mt-1 text-xs font-semibold text-uf-ink-3">
              نظّم الكورس لأقسام، وضيف جوه كل قسم دروس (فيديو / PDF / نص). تقدر تعدّل بيانات الكورس
              وتضيف أو تحذف أقسام ودروس في أي وقت — حتى بعد نشر الكورس، والتعديلات بتظهر للطلبة
              المشتركين على طول.
            </p>
          </div>
        </div>

        {sections.length === 0 && (
          <p className="mt-4 rounded-xl bg-uf-surface-muted px-4 py-3 text-sm text-uf-ink-3">
            لسه مفيش أقسام — ابدأ بإضافة أول قسم.
          </p>
        )}

        <div className="mt-5 space-y-4">
          {sections.map((sec, si) => (
            <div key={sec.id} className="overflow-hidden rounded-uf-xl border border-uf-border">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-uf-surface-muted px-4 py-3">
                <h3 className="text-sm font-extrabold text-uf-ink">
                  <span className="ml-1 text-uf-brand-ink">{String(si + 1).padStart(2, "0")}</span>{" "}
                  {sec.title}
                </h3>
                {canEditContent && (
                  <form action={deleteSectionAction}>
                    <input type="hidden" name="courseId" value={course.id} />
                    <input type="hidden" name="sectionId" value={sec.id} />
                    <button
                      type="submit"
                      className="text-xs font-bold text-uf-danger hover:underline"
                    >
                      حذف القسم
                    </button>
                  </form>
                )}
              </div>

              {sec.lessons.length > 0 && (
                <ul className="divide-y divide-uf-border">
                  {sec.lessons.map((l) => (
                    <li
                      key={l.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span>{l.type === "video" ? "▶️" : l.type === "pdf" ? "📄" : "📝"}</span>
                        <span className="truncate font-semibold text-uf-ink-2">{l.title}</span>
                        <span className="rounded bg-uf-surface-muted px-1.5 py-0.5 text-[10px] font-bold text-uf-ink-3">
                          {lessonTypeLabels[l.type]}
                        </span>
                        {l.is_free_preview && (
                          <span className="rounded bg-uf-teal-soft px-1.5 py-0.5 text-[10px] font-extrabold text-uf-teal-ink">
                            معاينة مجانية
                          </span>
                        )}
                      </span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="text-xs font-semibold text-uf-ink-3">
                          {l.duration_seconds ? formatDuration(l.duration_seconds) : ""}
                        </span>
                        {canEditContent && (
                          <form action={deleteLessonAction}>
                            <input type="hidden" name="courseId" value={course.id} />
                            <input type="hidden" name="lessonId" value={l.id} />
                            <button
                              type="submit"
                              className="text-xs font-bold text-uf-danger hover:underline"
                            >
                              حذف
                            </button>
                          </form>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {canEditContent && (
                <details className="border-t border-uf-border bg-uf-surface">
                  <summary className="cursor-pointer select-none px-4 py-3 text-xs font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft/40">
                    + إضافة درس في «{sec.title}»
                  </summary>
                  <form action={addLessonAction} className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
                    <input type="hidden" name="courseId" value={course.id} />
                    <input type="hidden" name="sectionId" value={sec.id} />
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                        عنوان الدرس *
                      </label>
                      <input
                        name="title"
                        required
                        placeholder="مثال: مقدمة في النهايات"
                        className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                        نوع الدرس
                      </label>
                      <select
                        name="type"
                        className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
                      >
                        <option value="video">فيديو</option>
                        <option value="pdf">ملف PDF</option>
                        <option value="text">نص</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                        المدة (بالدقائق)
                      </label>
                      <input
                        name="durationMinutes"
                        type="number"
                        min={0}
                        placeholder="مثال: 25"
                        dir="ltr"
                        className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                        رابط الفيديو (لو النوع فيديو) — YouTube / Vimeo / رابط mp4
                      </label>
                      <input
                        name="videoUrl"
                        placeholder="https://www.youtube.com/watch?v=..."
                        dir="ltr"
                        className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                        ملف PDF (لو النوع PDF) — ارفع ملف من جهازك أو حط رابط
                      </label>
                      <input
                        type="file"
                        name="pdfFile"
                        accept="application/pdf,.pdf"
                        className="mb-2 block w-full cursor-pointer rounded-xl border border-uf-border bg-uf-surface-muted text-xs font-semibold text-uf-ink-3 file:ml-0 file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:bg-uf-brand-soft file:px-4 file:py-2.5 file:text-xs file:font-extrabold file:text-uf-brand-ink hover:file:bg-uf-brand-soft"
                      />
                      <input
                        name="contentUrl"
                        placeholder="أو الصق رابط ملف PDF https://..."
                        dir="ltr"
                        className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm outline-none focus:border-uf-brand focus:bg-uf-surface"
                      />
                      <p className="mt-1 text-[11px] font-semibold text-uf-ink-3">
                        أقصى حجم للملف المرفوع 20 ميجا — والملف المرفوع بيظهر للطلبة المشتركين بس.
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                        محتوى الدرس النصي (لو النوع نص)
                      </label>
                      <textarea
                        name="textContent"
                        rows={3}
                        placeholder="اكتب شرح الدرس أو الملخص..."
                        className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-sm leading-6 outline-none focus:border-uf-brand focus:bg-uf-surface"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-bold text-uf-ink-2 sm:col-span-2">
                      <input
                        type="checkbox"
                        name="isFreePreview"
                        className="h-4 w-4 accent-uf-brand"
                      />
                      اعمل الدرس ده معاينة مجانية للطلبة قبل الشراء
                    </label>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="rounded-xl bg-uf-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover"
                      >
                        إضافة الدرس
                      </button>
                    </div>
                  </form>
                </details>
              )}
            </div>
          ))}
        </div>

        {canEditContent && (
          <form
            action={addSectionAction}
            className="mt-5 flex flex-wrap items-end gap-2 rounded-uf-xl border border-dashed border-uf-border bg-uf-surface-muted p-4"
          >
            <input type="hidden" name="courseId" value={course.id} />
            <div className="min-w-[220px] flex-1">
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                عنوان القسم الجديد *
              </label>
              <input
                name="title"
                required
                placeholder="مثال: الوحدة الأولى — المقدمة"
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-uf-navy-950 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-navy-800"
            >
              + إضافة القسم
            </button>
          </form>
        )}
      </div>

      {/* البث المباشر (جلسات Zoom) */}
      <LiveSessionsManager
        courseId={course.id}
        sessions={liveSessions}
        serverNow={new Date().toISOString()}
      />

      {/* الواجبات والتاسكات */}
      <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-6">
        <div>
          <h2 className="text-lg font-black text-uf-ink">📋 الواجبات والتاسكات</h2>
          <p className="mt-1 text-xs font-semibold leading-6 text-uf-ink-3">
            ضيف واجبات/تاسكات لطلبة الكورس (تعليمات + موعد تسليم اختياري + مرفق). الطالب يسلّم إجابة
            مكتوبة و/أو صورة/PDF، وإنت تراجع وتكتب الدرجة والتقييم.
          </p>
        </div>

        {assignments.length === 0 ? (
          <p className="mt-4 rounded-xl bg-uf-surface-muted px-4 py-3 text-sm text-uf-ink-3">
            لسه مفيش واجبات — ضيف أول واجب من تحت.
          </p>
        ) : (
          <ul className="mt-5 space-y-3">
            {assignments.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-uf-xl border border-uf-border p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-uf-ink">{a.title}</span>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                        a.is_published
                          ? "bg-uf-teal-soft text-uf-teal-ink"
                          : "bg-uf-surface-muted text-uf-ink-2"
                      }`}
                    >
                      {a.is_published ? "منشور للطلبة" : "مسودة"}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-uf-ink-3">
                    <span>الدرجة من {formatNumber(Number(a.max_grade))}</span>
                    <span>•</span>
                    <span>
                      {a.due_at
                        ? `آخر موعد: ${formatCairoDateTime(a.due_at)}`
                        : "من غير موعد تسليم"}
                    </span>
                    <span>•</span>
                    <span>
                      {a.submissions_count} تسليم ({a.reviewed_count} متصحح)
                    </span>
                  </div>
                  {a.submissions_count > a.reviewed_count && (
                    <p className="mt-1.5 text-[11px] font-bold text-uf-warning">
                      فيه {a.submissions_count - a.reviewed_count} تسليم مستني تصحيحك.
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/teacher/assignments/${a.id}`}
                    className="rounded-xl border border-uf-border px-4 py-2 text-xs font-bold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
                  >
                    إدارة التسليمات والتصحيح ←
                  </Link>
                  <form action={deleteAssignmentAction}>
                    <input type="hidden" name="assignmentId" value={a.id} />
                    <ConfirmButton
                      message={`متأكد إنك عايز تحذف الواجب "${a.title}"؟ هيتم حذف ${a.submissions_count} تسليم ودرجاتهم نهائيًا، ومش هينفع التراجع.`}
                      className="rounded-xl border border-uf-danger/25 px-3 py-2 text-xs font-bold text-uf-danger hover:bg-uf-danger-soft disabled:opacity-60"
                      pendingText="جاري الحذف..."
                    >
                      حذف
                    </ConfirmButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}

        <details className="mt-5 border-t border-uf-border pt-4" open={assignments.length === 0}>
          <summary className="cursor-pointer select-none text-xs font-extrabold text-uf-brand-ink hover:underline">
            + إنشاء واجب / تاسك جديد
          </summary>
          <form
            action={createAssignmentAction}
            className="mt-4 grid gap-3 rounded-uf-xl border border-uf-border bg-uf-surface-muted p-4 sm:grid-cols-2"
          >
            <input type="hidden" name="courseId" value={course.id} />
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">عنوان الواجب *</label>
              <input
                name="title"
                required
                maxLength={200}
                placeholder="مثال: واجب الوحدة الأولى — تمارين الكتاب"
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                تعليمات / وصف الواجب
              </label>
              <textarea
                name="description"
                rows={3}
                maxLength={5000}
                placeholder="اكتب للطلبة المطلوب منهم في الواجب ده..."
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm leading-6 outline-none focus:border-uf-brand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                آخر موعد للتسليم — بتوقيت القاهرة (اختياري)
              </label>
              <input
                name="dueAt"
                type="datetime-local"
                dir="ltr"
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                الدرجة العظمى (من كام) *
              </label>
              <input
                name="maxGrade"
                type="number"
                min={1}
                max={1000}
                step="0.5"
                defaultValue={100}
                required
                dir="ltr"
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                مرفق الواجب (اختياري) — PDF/صورة (أقصى حجم 10 ميجا) أو رابط خارجي
              </label>
              <input
                type="file"
                name="attachmentFile"
                accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                className="block w-full cursor-pointer rounded-xl border border-uf-border bg-uf-surface text-xs font-semibold text-uf-ink-3 file:ml-0 file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:bg-uf-brand-soft file:px-4 file:py-2.5 file:text-xs file:font-extrabold file:text-uf-brand-ink hover:file:bg-uf-brand-soft"
              />
              <input
                name="attachmentLink"
                type="url"
                maxLength={1000}
                dir="ltr"
                placeholder="أو حط رابط المرفق https://... (مثال: Google Drive)"
                className="mt-2 w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand"
              />
              <p className="mt-1 text-[11px] font-semibold text-uf-ink-3">
                ارفع ملف أو حط رابط — مش الاتنين مع بعض. المرفق بيظهر للطلبة المشتركين بس.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-uf-ink-2 sm:col-span-2">
              <input
                type="checkbox"
                name="isPublished"
                defaultChecked
                className="h-4 w-4 accent-uf-brand"
              />
              نشر الواجب للطلبة فورًا (سيبه فاضي لو لسه بتجهز التعليمات)
            </label>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="rounded-xl bg-uf-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover"
              >
                إنشاء الواجب
              </button>
            </div>
          </form>
        </details>
      </div>

      {/* الامتحانات والكويزات */}
      <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-6">
        <div>
          <h2 className="text-lg font-black text-uf-ink">📝 الامتحانات والكويزات</h2>
          <p className="mt-1 text-xs font-semibold leading-6 text-uf-ink-3">
            اعمل امتحانات لطلبة الكورس (اختيار من متعدد / صح أو خطأ / مقالي) — حدد عدد المحاولات
            والوقت ونسبة النجاح، والتصحيح التلقائي بيحصل على السيرفر، والنتيجة متظهرلوش غير لما
            تراجعها وتعتمدها من هنا.
          </p>
        </div>

        {quizzes.length === 0 ? (
          <p className="mt-4 rounded-xl bg-uf-surface-muted px-4 py-3 text-sm text-uf-ink-3">
            لسه مفيش امتحانات — اعمل أول امتحان من تحت، وبعدها ضيف الأسئلة.
          </p>
        ) : (
          <ul className="mt-5 space-y-3">
            {quizzes.map((q) => (
              <li
                key={q.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-uf-xl border border-uf-border p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-uf-ink">{q.title}</span>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                        q.is_published
                          ? "bg-uf-teal-soft text-uf-teal-ink"
                          : "bg-uf-surface-muted text-uf-ink-2"
                      }`}
                    >
                      {q.is_published ? "منشور للطلبة" : "مسودة"}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-uf-ink-3">
                    <span>{q.questions_count} سؤال</span>
                    <span>•</span>
                    <span>النجاح {q.pass_percent}%</span>
                    {q.time_limit_minutes ? (
                      <>
                        <span>•</span>
                        <span>{q.time_limit_minutes} دقيقة</span>
                      </>
                    ) : null}
                    <span>•</span>
                    <span>
                      {q.attempts_count} محاولة ({q.pass_count} ناجح)
                    </span>
                    <span>•</span>
                    <span>{q.max_attempts ?? 1} محاولة/طالب</span>
                  </div>
                  {q.questions_count === 0 && (
                    <p className="mt-1.5 text-[11px] font-bold text-uf-warning">
                      ضيف أسئلة للامتحان عشان الطلبة يقدروا يحلوه.
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/teacher/quizzes/${q.id}`}
                    className="rounded-xl border border-uf-border px-4 py-2 text-xs font-bold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
                  >
                    إدارة الأسئلة والنتائج ←
                  </Link>
                  <form action={deleteQuizAction}>
                    <input type="hidden" name="quizId" value={q.id} />
                    <ConfirmButton
                      message={`متأكد إنك عايز تحذف الامتحان "${q.title}"؟ هيتم حذف أسئلته ومحاولات الطلبة ونتائجهم عليه نهائيًا، ومش هينفع التراجع.`}
                      className="rounded-xl border border-uf-danger/25 px-3 py-2 text-xs font-bold text-uf-danger hover:bg-uf-danger-soft disabled:opacity-60"
                      pendingText="جاري الحذف..."
                    >
                      حذف
                    </ConfirmButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}

        <details className="mt-5 border-t border-uf-border pt-4">
          <summary className="cursor-pointer select-none text-xs font-extrabold text-uf-brand-ink hover:underline">
            + إنشاء امتحان جديد
          </summary>
          <form
            action={createQuizAction}
            className="mt-4 grid gap-3 rounded-uf-xl border border-uf-border bg-uf-surface-muted p-4 sm:grid-cols-2"
          >
            <input type="hidden" name="courseId" value={course.id} />
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">عنوان الامتحان *</label>
              <input
                name="title"
                required
                placeholder="مثال: امتحان التفاضل — الوحدة الأولى"
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                وصف قصير (اختياري)
              </label>
              <textarea
                name="description"
                rows={2}
                placeholder="تعليمات أو ملاحظات للطلبة قبل الامتحان..."
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm leading-6 outline-none focus:border-uf-brand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">نسبة النجاح % *</label>
              <input
                name="passPercent"
                type="number"
                min={0}
                max={100}
                defaultValue={60}
                required
                dir="ltr"
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                وقت الامتحان بالدقائق (اختياري)
              </label>
              <input
                name="timeLimit"
                type="number"
                min={1}
                placeholder="سيبه فاضي = بدون مؤقّت"
                dir="ltr"
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                أقصى عدد محاولات للطالب *
              </label>
              <input
                name="maxAttempts"
                type="number"
                min={1}
                max={20}
                defaultValue={1}
                required
                dir="ltr"
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-uf-ink-2">
                ربط بدرس معين (اختياري)
              </label>
              <select
                name="lessonId"
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand"
              >
                <option value="">بدون ربط بدرس معين</option>
                {allLessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-uf-ink-2 sm:col-span-2">
              <input type="checkbox" name="showAnswers" className="h-4 w-4 accent-uf-brand" />
              إظهار الإجابات الصحيحة للطالب بعد اعتماد النتيجة
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-uf-ink-2 sm:col-span-2">
              <input type="checkbox" name="isPublished" className="h-4 w-4 accent-uf-brand" />
              نشر الامتحان للطلبة فورًا (سيبه فاضي لو لسه بتجهز الأسئلة)
            </label>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="rounded-xl bg-uf-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover"
              >
                إنشاء الامتحان
              </button>
            </div>
          </form>
        </details>
      </div>
    </div>
  );
}
