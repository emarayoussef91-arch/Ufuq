import Link from "next/link";
import { courseStatusLabels, formatNumber } from "@/lib/utils/format";
import type { ReportCourseList } from "@/lib/types/report-types";

/**
 * صفحة فهرس التقارير (للمدرس أو الأدمن): كل كورس وليه لينك للتقرير الشامل
 * + لينكات مباشرة لتقارير الامتحانات والواجبات.
 */
export default function ReportIndex({
  basePath,
  data,
}: {
  basePath: "/teacher" | "/admin";
  data: ReportCourseList;
}) {
  const { courses, demoMode } = data;
  const isAdmin = basePath === "/admin";
  const roleLabel = isAdmin ? "الإدارة" : "المدرس";

  return (
    <div className="space-y-5">
      <div className="rounded-uf-xl border border-uf-brand/25 bg-uf-brand-soft/60 p-5">
        <h2 className="text-xl font-black text-uf-ink">📊 تقارير الدرجات والنتائج</h2>
        <p className="mt-1.5 text-sm font-semibold leading-7 text-uf-ink-2">
          تقارير جاهزة للطباعة (أو حفظها PDF) وتصدير Excel — لكل امتحان، لكل واجب، وكشف شامل للكورس
          كله في مصفوفة واحدة. التقارير دي سرية ومتاحة{" "}
          {isAdmin ? "للإدارة" : "لك كمدرس مالِك الكورس"} وللإدارة فقط، ومفيش أي روابط مشاركة عامة.
        </p>
        <ul className="mt-3 grid gap-1.5 text-xs font-semibold leading-6 text-uf-ink-2 sm:grid-cols-2">
          <li>
            📝 <b>تقرير الامتحان:</b> ملخص أداء، توزيع درجات، طلبة محتاجين متابعة، تحليل كل سؤال،
            وكشف بكل الطلبة المشتركين.
          </li>
          <li>
            📋 <b>تقرير الواجب:</b> ملخص التسليمات، توزيع الدرجات المعتمدة، قائمة متابعة (لم يسلّم /
            قيد التصحيح / أقل من 50%)، وكشف كامل.
          </li>
          <li>
            🗂️ <b>تقرير الكورس الشامل:</b> مصفوفة كل الطلبة × كل الامتحانات والواجبات المنشورة —
            متوسطات وترتيب وحالة كل طالب (في المسار / يحتاج متابعة).
          </li>
          <li>
            🔒 <b>حماية بوابة الاعتماد:</b> أي نتيجة لسه بانتظار اعتمادك (أو تسليم لسه قيد التصحيح)
            بتظهر بوضوح كـ«مبدئي» ومش داخلة في الإحصائيات ولا المتوسطات ولا الترتيب.
          </li>
        </ul>
      </div>

      {demoMode && (
        <p className="rounded-xl border border-dashed border-uf-brand/25 bg-uf-brand-soft px-4 py-3 text-xs font-bold leading-6 text-uf-brand-ink">
          🧪 وضع تجريبي (من غير Supabase) — الكورسات والتقارير اللي تحت ببيانات تجريبية للعرض فقط
          (حوالي ١٢٠ طالب في الكورس الأول بكل حالات النتائج: معتمد / بانتظار الاعتماد / جاري / لم
          يبدأ / قيد التصحيح / لم يسلّم).
        </p>
      )}

      {courses.length === 0 ? (
        <div className="rounded-uf-xl border border-dashed border-uf-border bg-uf-surface p-10 text-center text-sm font-semibold text-uf-ink-3">
          {demoMode
            ? "مفيش كورسات تجريبية متاحة لحساب المدرس ده — جرّب حساب المدرس التجريبي الأساسي."
            : "لسه مفيش كورسات مرتبطة بحسابك — أول ما يكون عندك كورس فيه طلبة وتقييمات هتلاقي تقاريره هنا."}
        </div>
      ) : (
        <ul className="space-y-4">
          {courses.map((course) => {
            const st = courseStatusLabels[course.status] ?? courseStatusLabels.draft;
            return (
              <li
                key={course.id}
                className="rounded-uf-xl border border-uf-border bg-uf-surface p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-black text-uf-ink">{course.title}</h3>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${st.cls}`}
                      >
                        {st.label}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-uf-ink-3">
                      👥 {formatNumber(course.studentsCount)} طالب مشترك • 📝{" "}
                      {formatNumber(course.quizzesCount)} امتحان منشور • 📋{" "}
                      {formatNumber(course.assignmentsCount)} واجب منشور
                    </p>
                  </div>
                  <Link
                    href={`${basePath}/reports/course/${course.id}`}
                    className="rounded-xl bg-uf-brand px-4 py-2.5 text-xs font-extrabold text-white shadow-uf-xs transition hover:bg-uf-brand-hover"
                  >
                    🗂️ تقرير الكورس الشامل ←
                  </Link>
                </div>

                {course.quizzes.length > 0 && (
                  <div className="mt-4">
                    <div className="mb-1.5 text-[11px] font-extrabold text-uf-ink-3">
                      📝 تقارير الامتحانات
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {course.quizzes.map((q) => (
                        <Link
                          key={q.id}
                          href={`${basePath}/reports/quiz/${q.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-uf-brand/25 bg-uf-brand-soft/60 px-3 py-2 text-xs font-bold text-uf-brand-ink transition hover:border-uf-brand hover:bg-uf-brand-soft"
                        >
                          <span className="truncate" style={{ maxWidth: 260 }}>
                            {q.title}
                          </span>
                          {!q.is_published && (
                            <span className="rounded bg-uf-gold-soft px-1.5 py-0.5 text-[10px] font-extrabold text-uf-warning">
                              مسودة
                            </span>
                          )}
                          <span aria-hidden="true">←</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {course.assignments.length > 0 && (
                  <div className="mt-3">
                    <div className="mb-1.5 text-[11px] font-extrabold text-uf-ink-3">
                      📋 تقارير الواجبات
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {course.assignments.map((a) => (
                        <Link
                          key={a.id}
                          href={`${basePath}/reports/assignment/${a.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-uf-teal/30 bg-uf-teal-soft/60 px-3 py-2 text-xs font-bold text-uf-teal-ink transition hover:border-uf-teal/30 hover:bg-uf-teal-soft"
                        >
                          <span className="truncate" style={{ maxWidth: 260 }}>
                            {a.title}
                          </span>
                          {!a.is_published && (
                            <span className="rounded bg-uf-gold-soft px-1.5 py-0.5 text-[10px] font-extrabold text-uf-warning">
                              مسودة
                            </span>
                          )}
                          <span aria-hidden="true">←</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {course.quizzes.length === 0 && course.assignments.length === 0 && (
                  <p className="mt-3 rounded-xl bg-uf-surface-muted px-3 py-2.5 text-[11px] font-semibold text-uf-ink-3">
                    لسه مفيش امتحانات أو واجبات في الكورس ده — تقرير الكورس الشامل هيفضل فاضي لحد ما
                    تضيف تقييمات.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-[11px] font-semibold leading-6 text-uf-ink-3">
        ملاحظة: كل صفحة تقرير بتعيد التحقق من صلاحيتك ({roleLabel}) وملكية الكورس قبل عرض أي بيانات
        — ومش ممكن حد يوصل لتقرير كورس مش بتاعه عن طريق تغيير الرابط.
      </p>
    </div>
  );
}
