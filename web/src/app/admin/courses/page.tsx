import { connection } from "next/server";
import Link from "next/link";
import { getAdminCourses } from "@/lib/services/dashboard-queries";
import {
  courseStatusLabels,
  formatDate,
  formatLessonsCount,
  formatPrice,
  formatSectionsCount,
  looksLikeEmailHandle,
} from "@/lib/utils/format";
import { deleteCourseAction, publishCourseAction, rejectCourseAction } from "@/app/admin/actions";
import ConfirmButton from "@/components/shared/ConfirmButton";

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
        <h2 className="text-xl font-black text-uf-ink">مراجعة الكورسات</h2>
        <p className="mt-1 text-sm text-uf-ink-2">
          راجع المحتوى والأسعار قبل النشر. الكورسات التي لا تحتوي على دروس أو بها ملاحظات جودة يتم
          تمييزها تلقائيًا للمراجعة اليدوية.
          {pendingCount > 0 && (
            <span className="mr-2 rounded-lg bg-uf-brand-soft px-2 py-0.5 text-xs font-extrabold text-uf-brand-ink">
              {pendingCount} مستني مراجعة
            </span>
          )}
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

      {sorted.length === 0 ? (
        <div className="rounded-uf-xl border border-dashed border-uf-border bg-uf-surface p-10 text-center text-sm text-uf-ink-2">
          لسه مفيش كورسات على المنصة.
        </div>
      ) : (
        <ul className="space-y-3">
          {sorted.map((c) => {
            const st = courseStatusLabels[c.status] ?? courseStatusLabels.draft;
            const flags: string[] = [];
            if (c.lessons_count === 0) flags.push("كورس فارغ (0 دروس) — غير صالح للنشر");
            if (c.empty_sections_count > 0)
              flags.push(`${formatSectionsCount(c.empty_sections_count)} بدون دروس`);
            if ((c.description ?? "").trim().length < 30) flags.push("وصف قصير جدًا");
            if (!c.thumbnail_url?.trim()) flags.push("بدون صورة غلاف");
            if (c.missing_duration_count > 0)
              flags.push(`${formatLessonsCount(c.missing_duration_count)} فيديو بدون مدة`);
            if (looksLikeEmailHandle(c.teacher_name)) flags.push("اسم المدرس يحتاج مراجعة");

            return (
              <li key={c.id} className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {c.status === "published" ? (
                        <Link
                          href={`/courses/${c.slug}`}
                          className="font-extrabold text-uf-ink hover:text-uf-brand-ink"
                        >
                          {c.title}
                        </Link>
                      ) : (
                        <span className="font-extrabold text-uf-ink">{c.title}</span>
                      )}
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${st.cls}`}
                      >
                        {st.label}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-uf-ink-2">
                      المدرس:{" "}
                      <span className="font-bold text-uf-ink">
                        <bdi>{c.teacher_name ?? "—"}</bdi>
                      </span>{" "}
                      • السعر: <b className="text-uf-ink">{formatPrice(Number(c.price))}</b> •{" "}
                      {formatLessonsCount(c.lessons_count)}
                      {c.published_at
                        ? ` • نُشر: ${formatDate(c.published_at)}`
                        : ` • أُنشئ: ${formatDate(c.created_at)}`}
                    </div>
                    {c.description && (
                      <p className="mt-2 line-clamp-2 max-w-2xl text-xs leading-6 text-uf-ink-2">
                        {c.description}
                      </p>
                    )}
                    {flags.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {flags.map((flag) => (
                          <span
                            key={flag}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                              flag.includes("فارغ")
                                ? "bg-uf-danger-soft text-uf-danger ring-1 ring-uf-danger/30"
                                : "bg-uf-warning-soft text-uf-warning ring-1 ring-uf-warning/30"
                            }`}
                          >
                            ⚠️ {flag}
                          </span>
                        ))}
                      </div>
                    )}
                    {c.status === "rejected" && c.rejection_reason && (
                      <p className="mt-2 text-xs font-semibold text-uf-danger">
                        سبب الرفض: {c.rejection_reason}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      href={`/admin/reports/course/${c.id}`}
                      className="rounded-xl border border-uf-brand/25 bg-uf-brand-soft px-4 py-2 text-xs font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
                    >
                      📊 تقرير الكورس
                    </Link>
                    <form action={deleteCourseAction} className="shrink-0">
                      <input type="hidden" name="courseId" value={c.id} />
                      <ConfirmButton
                        message={`⚠️ متأكد إنك عايز تحذف الكورس "${c.title}" نهائيًا؟\n\nهيتم حذف الكورس بكل محتواه (الأقسام والدروس والامتحانات والواجبات والشهادات وتسجيلات الطلبة)، وكمان كل طلبات الشراء المرتبطة بيه — يعني سجل الطلبات والأرباح المرتبطة بالكورس ده هيضيع ومش هيرجع. التحويلات اللي اتعملت قبل كده هتفضل محفوظة.\n\nمش هينفع التراجع.`}
                        className="rounded-xl border border-uf-danger/25 px-4 py-2 text-xs font-bold text-uf-danger hover:bg-uf-danger-soft disabled:opacity-60"
                        pendingText="جاري حذف الكورس..."
                      >
                        🗑️ حذف الكورس
                      </ConfirmButton>
                    </form>
                  </div>
                </div>

                {c.status === "pending_review" && (
                  <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-uf-border pt-4">
                    <form action={publishCourseAction}>
                      <input type="hidden" name="courseId" value={c.id} />
                      <button
                        type="submit"
                        disabled={c.lessons_count === 0}
                        className="rounded-xl bg-uf-teal px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-teal disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        ✅ نشر الكورس
                      </button>
                    </form>
                    <form
                      action={rejectCourseAction}
                      className="flex flex-1 flex-wrap items-end gap-2"
                    >
                      <input type="hidden" name="courseId" value={c.id} />
                      <div className="min-w-[200px] flex-1">
                        <label
                          htmlFor={`reject-${c.id}`}
                          className="mb-1 block text-xs font-bold text-uf-ink-2"
                        >
                          سبب الرفض (لو هترفض)
                        </label>
                        <input
                          id={`reject-${c.id}`}
                          name="reason"
                          placeholder="مثال: محتوى ناقص / صورة الغلاف غير مناسبة"
                          className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2 text-xs outline-none focus:border-uf-brand focus:bg-uf-surface"
                        />
                      </div>
                      <button
                        type="submit"
                        className="rounded-xl border border-uf-danger/25 px-4 py-2 text-xs font-bold text-uf-danger hover:bg-uf-danger-soft"
                      >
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
