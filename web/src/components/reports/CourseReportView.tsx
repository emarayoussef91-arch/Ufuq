import type {
  CourseReportPayload,
  CourseReportQuizRef,
  CourseReportAssignmentRef,
} from "@/lib/types/report-types";
import type { CourseMatrixCell, CourseMatrixRow } from "@/lib/utils/report-utils";
import { FOLLOW_UP_PERCENT } from "@/lib/utils/report-utils";
import ReportShell from "./ReportShell";
import {
  EmptyBox,
  KpiGrid,
  ReportBanner,
  ReportFooter,
  ReportHeader,
  ReportSection,
  type KpiTone,
} from "./ReportBits";
import {
  fmtDateTime,
  fmtNum,
  fmtPercent,
  pctClass,
  percentToneOf,
  studentContactLine,
} from "./report-format";

function truncate(text: string, max = 26): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function cellClass(cell: CourseMatrixCell): string {
  if (cell.percent !== null) {
    return `rpt-cell ${cell.status === "failed" ? "rpt-cell-fail" : "rpt-cell-pass"}`;
  }
  if (cell.status === "pending") return "rpt-cell rpt-cell-pending";
  return "rpt-cell rpt-cell-missing";
}

function cellContent(cell: CourseMatrixCell): string {
  if (cell.percent !== null) return fmtPercent(cell.percent);
  if (cell.kind === "quiz" && cell.status === "pending" && cell.tentativePercent !== null) {
    return `${fmtPercent(cell.tentativePercent, 0)} مبدئي`;
  }
  if (cell.status === "pending") return cell.kind === "quiz" ? "بانتظار الاعتماد" : "قيد التصحيح";
  return cell.label;
}

function Cell({ cell }: { cell: CourseMatrixCell }) {
  return (
    <td className={cellClass(cell)} title={cell.detail}>
      {cellContent(cell)}
    </td>
  );
}

function MatrixLegend() {
  return (
    <div className="rpt-legend">
      <span className="rpt-badge rpt-badge-green">أخضر: نسبة معتمدة (ناجح / واجب مُصحح)</span>
      <span className="rpt-badge rpt-badge-rose">أحمر: راسب في امتحان معتمد</span>
      <span className="rpt-badge rpt-badge-amber">
        أصفر: بانتظار الاعتماد / قيد التصحيح (مش داخل في المتوسط)
      </span>
      <span className="rpt-badge rpt-badge-slate">رمادي: لم يبدأ / لم يسلّم</span>
    </div>
  );
}

function MatrixTable({
  rows,
  quizzes,
  assignments,
}: {
  rows: CourseMatrixRow[];
  quizzes: CourseReportQuizRef[];
  assignments: CourseReportAssignmentRef[];
}) {
  // # + الطالب + التقييمات + المعتمد/معلّق/ناقص/المتوسط + الترتيب + الحالة
  const fixedCols = 8 + quizzes.length + assignments.length;
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="rpt-table rpt-matrix">
        <thead>
          <tr>
            <th rowSpan={2} className="rpt-center" style={{ width: 28 }}>
              م
            </th>
            <th rowSpan={2} style={{ minWidth: 130 }}>
              الطالب
            </th>
            {quizzes.length > 0 && (
              <th colSpan={quizzes.length} className="rpt-col-quiz rpt-center">
                الامتحانات المنشورة ({fmtNum(quizzes.length)})
              </th>
            )}
            {assignments.length > 0 && (
              <th colSpan={assignments.length} className="rpt-col-asg rpt-center">
                الواجبات المنشورة ({fmtNum(assignments.length)})
              </th>
            )}
            <th colSpan={4} className="rpt-col-info rpt-center">
              المحصلة
            </th>
            <th rowSpan={2} className="rpt-center" style={{ minWidth: 74 }}>
              الحالة
            </th>
          </tr>
          <tr>
            {quizzes.map((q, i) => (
              <th
                key={q.id}
                className="rpt-col-quiz rpt-center"
                title={`${q.title} — النجاح من ${q.pass_percent}%`}
              >
                <span className="rpt-code is-quiz">امتحان {fmtNum(i + 1)}</span>
                <div style={{ fontSize: 8, fontWeight: 700, marginTop: 2 }}>
                  {truncate(q.title)}
                </div>
                <div style={{ fontSize: 7.5, fontWeight: 600, color: "#4338ca" }}>
                  النجاح {fmtPercent(q.pass_percent, 0)}
                </div>
              </th>
            ))}
            {assignments.map((a, i) => (
              <th
                key={a.id}
                className="rpt-col-asg rpt-center"
                title={`${a.title} — من ${a.max_grade}`}
              >
                <span className="rpt-code is-asg">واجب {fmtNum(i + 1)}</span>
                <div style={{ fontSize: 8, fontWeight: 700, marginTop: 2 }}>
                  {truncate(a.title)}
                </div>
                <div style={{ fontSize: 7.5, fontWeight: 600, color: "#0f766e" }}>
                  من {fmtNum(a.max_grade, 2)}
                </div>
              </th>
            ))}
            <th className="rpt-center">المعتمد</th>
            <th className="rpt-center">معلّق</th>
            <th className="rpt-center">ناقص</th>
            <th className="rpt-center">المتوسط المعتمد</th>
            <th className="rpt-center">الترتيب</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.student.student_id}>
              <td className="rpt-center rpt-num">{fmtNum(i + 1)}</td>
              <td>
                <div className="rpt-name">{row.student.full_name}</div>
                {row.student.email && (
                  <span className="rpt-subline" dir="ltr">
                    {row.student.email}
                  </span>
                )}
              </td>
              {row.quizCells.map((cell, ci) => (
                <Cell key={`q-${ci}`} cell={cell} />
              ))}
              {row.assignmentCells.map((cell, ci) => (
                <Cell key={`a-${ci}`} cell={cell} />
              ))}
              <td className="rpt-center rpt-num">{fmtNum(row.approvedCount)}</td>
              <td className="rpt-center rpt-num">
                {row.pendingCount > 0 ? (
                  <span style={{ color: "#b45309" }}>{fmtNum(row.pendingCount)}</span>
                ) : (
                  fmtNum(0)
                )}
              </td>
              <td className="rpt-center rpt-num">
                {row.missingCount > 0 ? (
                  <span style={{ color: "#64748b" }}>{fmtNum(row.missingCount)}</span>
                ) : (
                  fmtNum(0)
                )}
              </td>
              <td className="rpt-center">
                {row.approvedAvg !== null ? (
                  <span className={pctClass(percentToneOf(row.approvedAvg))}>
                    {fmtPercent(row.approvedAvg)}
                  </span>
                ) : (
                  <span className="rpt-muted">—</span>
                )}
              </td>
              <td className="rpt-center rpt-num">
                {row.rank !== null ? fmtNum(row.rank) : <span className="rpt-muted">—</span>}
              </td>
              <td className="rpt-center">
                {row.needsFollowUp ? (
                  <span className="rpt-badge rpt-badge-rose">يحتاج متابعة</span>
                ) : (
                  <span className="rpt-badge rpt-badge-green">في المسار</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={fixedCols}>
              الإجمالي: {fmtNum(rows.length)} طالب — في المسار:{" "}
              {fmtNum(rows.filter((r) => !r.needsFollowUp).length)} • يحتاجون متابعة:{" "}
              {fmtNum(rows.filter((r) => r.needsFollowUp).length)} • بدون نتائج معتمدة:{" "}
              {fmtNum(rows.filter((r) => r.approvedCount === 0).length)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function AssessmentSummaryTable({
  quizzes,
  assignments,
  summary,
}: {
  quizzes: CourseReportQuizRef[];
  assignments: CourseReportAssignmentRef[];
  summary: CourseReportPayload["report"]["summary"];
}) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="rpt-table">
        <thead>
          <tr>
            <th className="rpt-center" style={{ width: 34 }}>
              م
            </th>
            <th>التقييم</th>
            <th className="rpt-center">النوع</th>
            <th className="rpt-center">متوسط المعتمدين</th>
            <th className="rpt-center">عدد المعتمدين</th>
            <th className="rpt-center">بانتظار الاعتماد / التصحيح</th>
            <th className="rpt-center">لم يبدأ / لم يسلّم</th>
          </tr>
        </thead>
        <tbody>
          {quizzes.map((q, i) => (
            <tr key={q.id}>
              <td className="rpt-center rpt-num">{fmtNum(i + 1)}</td>
              <td>
                <div className="rpt-name">{q.title}</div>
                <span className="rpt-subline">
                  نسبة النجاح المطلوبة: {fmtPercent(q.pass_percent, 0)}
                </span>
              </td>
              <td className="rpt-center rpt-nowrap">
                <span className="rpt-badge rpt-badge-indigo">امتحان</span>
              </td>
              <td className="rpt-center">
                {summary.quizAverages[i] !== null && summary.quizAverages[i] !== undefined ? (
                  <span className={pctClass(percentToneOf(summary.quizAverages[i] ?? null))}>
                    {fmtPercent(summary.quizAverages[i])}
                  </span>
                ) : (
                  <span className="rpt-muted">—</span>
                )}
              </td>
              <td className="rpt-center rpt-num">{fmtNum(summary.quizApprovedCounts[i] ?? 0)}</td>
              <td className="rpt-center rpt-num">
                {(summary.quizPendingCounts[i] ?? 0) > 0 ? (
                  <span style={{ color: "#b45309", fontWeight: 900 }}>
                    {fmtNum(summary.quizPendingCounts[i] ?? 0)}
                  </span>
                ) : (
                  fmtNum(0)
                )}
              </td>
              <td className="rpt-center rpt-num">{fmtNum(summary.quizMissingCounts[i] ?? 0)}</td>
            </tr>
          ))}
          {assignments.map((a, i) => (
            <tr key={a.id}>
              <td className="rpt-center rpt-num">{fmtNum(quizzes.length + i + 1)}</td>
              <td>
                <div className="rpt-name">{a.title}</div>
                <span className="rpt-subline">
                  الدرجة العظمى: {fmtNum(a.max_grade, 2)}
                  {a.due_at ? ` • آخر موعد: ${fmtDateTime(a.due_at)}` : " • من غير موعد"}
                </span>
              </td>
              <td className="rpt-center rpt-nowrap">
                <span className="rpt-badge rpt-badge-green">واجب</span>
              </td>
              <td className="rpt-center">
                {summary.assignmentAverages[i] !== null &&
                summary.assignmentAverages[i] !== undefined ? (
                  <span className={pctClass(percentToneOf(summary.assignmentAverages[i] ?? null))}>
                    {fmtPercent(summary.assignmentAverages[i])}
                  </span>
                ) : (
                  <span className="rpt-muted">—</span>
                )}
              </td>
              <td className="rpt-center rpt-num">
                {fmtNum(summary.assignmentApprovedCounts[i] ?? 0)}
              </td>
              <td className="rpt-center rpt-num">
                {(summary.assignmentPendingCounts[i] ?? 0) > 0 ? (
                  <span style={{ color: "#b45309", fontWeight: 900 }}>
                    {fmtNum(summary.assignmentPendingCounts[i] ?? 0)}
                  </span>
                ) : (
                  fmtNum(0)
                )}
              </td>
              <td className="rpt-center rpt-num">
                {fmtNum(summary.assignmentMissingCounts[i] ?? 0)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FollowUpTable({ rows }: { rows: CourseMatrixRow[] }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="rpt-table">
        <thead>
          <tr>
            <th className="rpt-center" style={{ width: 34 }}>
              م
            </th>
            <th>الطالب</th>
            <th className="rpt-center">المتوسط المعتمد</th>
            <th className="rpt-center">معتمد / معلّق / ناقص</th>
            <th>أسباب المتابعة</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const contact = studentContactLine(row.student);
            return (
              <tr key={row.student.student_id}>
                <td className="rpt-center rpt-num">{fmtNum(i + 1)}</td>
                <td>
                  <div className="rpt-name">{row.student.full_name}</div>
                  {contact && (
                    <span className="rpt-subline" dir="ltr">
                      {contact}
                    </span>
                  )}
                </td>
                <td className="rpt-center">
                  {row.approvedAvg !== null ? (
                    <span className={pctClass(percentToneOf(row.approvedAvg))}>
                      {fmtPercent(row.approvedAvg)}
                    </span>
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
                </td>
                <td className="rpt-center rpt-num rpt-nowrap">
                  {fmtNum(row.approvedCount)} / {fmtNum(row.pendingCount)} /{" "}
                  {fmtNum(row.missingCount)}
                </td>
                <td className="rpt-reasons">
                  {row.followUpReasons.map((reason, ri) => (
                    <span key={ri}>
                      {ri > 0 && <span className="rpt-reason-sep">•</span>}
                      {reason}
                    </span>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function CourseReportView({
  payload,
  basePath,
  backHref,
  backLabel,
}: {
  payload: CourseReportPayload;
  basePath: "/teacher" | "/admin";
  backHref: string;
  backLabel: string;
}) {
  const { course, quizzes, assignments, report, source, warnings, generatedAt } = payload;
  const { summary, rows } = report;
  const isAdmin = basePath === "/admin";
  const audience = isAdmin ? "للإدارة" : "للمدرس والإدارة";
  const csvHref = `${basePath}/reports/export?type=course&id=${encodeURIComponent(course.id)}`;
  const assessmentsCount = quizzes.length + assignments.length;
  const hasAssessments = assessmentsCount > 0;

  const followUpRows = rows
    .filter((r) => r.needsFollowUp)
    .sort((a, b) => {
      if (a.approvedAvg === null && b.approvedAvg !== null) return -1;
      if (a.approvedAvg !== null && b.approvedAvg === null) return 1;
      if (a.approvedAvg !== null && b.approvedAvg !== null) {
        const diff = a.approvedAvg - b.approvedAvg;
        if (diff !== 0) return diff;
      }
      return a.student.full_name.localeCompare(b.student.full_name, "ar");
    });

  const classAvgTone: KpiTone =
    summary.classAvg === null
      ? "slate"
      : summary.classAvg >= 65
        ? "green"
        : summary.classAvg >= 50
          ? "amber"
          : "rose";

  return (
    <ReportShell
      orientation="landscape"
      backHref={backHref}
      backLabel={backLabel}
      secondaryHref={`${basePath}/reports`}
      secondaryLabel="كل التقارير"
      csvHref={csvHref}
      isDemo={source === "demo"}
    >
      <ReportHeader
        kicker="تقرير الكورس الشامل — مصفوفة الطلبة × التقييمات"
        title={course.title}
        subtitle="كل الطلبة المشتركين في الكورس (بما فيهم اللي لم يبدأ / لم يسلّم) × كل الامتحانات والواجبات المنشورة"
        chips={[
          { label: `${fmtNum(quizzes.length)} امتحان منشور`, tone: "indigo" },
          { label: `${fmtNum(assignments.length)} واجب منشور`, tone: "indigo" },
          { label: `متوسط الصف: ${fmtPercent(summary.classAvg)}`, tone: "indigo" },
          { label: `حد المتابعة: أقل من ${fmtPercent(FOLLOW_UP_PERCENT, 0)}`, tone: "indigo" },
          summary.followUpCount > 0
            ? {
                label: `${fmtNum(summary.followUpCount)} طالب يحتاجون متابعة`,
                tone: "rose" as const,
              }
            : { label: "مفيش طلبة محتاجين متابعة", tone: "green" as const },
        ]}
        isDraft={report.isDraft}
        draftLabel="تقرير مبدئي — فيه نتائج بانتظار الاعتماد أو التصحيح"
        finalLabel="تقرير نهائي — مفيش نتائج معلّقة"
        meta={[
          { label: "الكورس", value: course.title },
          { label: "عدد الطلبة", value: `${fmtNum(summary.totalStudents)} طالب` },
          { label: "عدد التقييمات المنشورة", value: `${fmtNum(assessmentsCount)} تقييم` },
          { label: "تاريخ إصدار التقرير", value: fmtDateTime(generatedAt) },
        ]}
        audience={audience}
      />

      {warnings.length > 0 && <ReportBanner tone="rose">⚠️ {warnings.join(" — ")}</ReportBanner>}

      {!hasAssessments ? (
        <ReportBanner tone="amber">
          ⚠️ مفيش امتحانات أو واجبات <b>منشورة</b> في الكورس ده لسه — المصفوفة هتظهر أول ما تنشر
          تقييمات. (المسودات مش بتظهر في التقرير الشامل.)
        </ReportBanner>
      ) : report.isDraft ? (
        <ReportBanner tone="amber">
          ⚠️ <b>تقرير مبدئي:</b> فيه {fmtNum(summary.pendingCount)} خلية{" "}
          <b>بانتظار الاعتماد / قيد التصحيح</b> (نتائج امتحانات مستنية اعتمادك أو تسليمات واجبات
          مستنية تصحيحك) — الخلايا دي مش داخلة في المتوسطات ولا الترتيب ولا حالة «في المسار»، ولسه
          مش ظاهرة للطالب. اعتمد النتائج والتصحيح وبعدين حدّث التقرير.
        </ReportBanner>
      ) : (
        <ReportBanner tone="green">
          ✅ <b>تقرير نهائي:</b> مفيش أي نتائج معلّقة — كل الخلايا إما معتمدة أو الطالب لسه ما بدأش /
          ما سلّمش.
        </ReportBanner>
      )}

      <ReportSection
        title="ملخص الكورس"
        sub={`${fmtNum(summary.totalStudents)} طالب • ${fmtNum(assessmentsCount)} تقييم منشور`}
      >
        <KpiGrid
          items={[
            {
              label: "عدد الطلبة المشتركين",
              value: fmtNum(summary.totalStudents),
              sub: `${fmtNum(summary.onTrackCount)} في المسار • ${fmtNum(summary.followUpCount)} يحتاجون متابعة`,
              tone: "indigo",
            },
            {
              label: "متوسط الصف (معتمد)",
              value: fmtPercent(summary.classAvg),
              sub: "متوسط متوسطات الطلبة المعتمدة",
              tone: classAvgTone,
            },
            {
              label: "طلبة في المسار",
              value: fmtNum(summary.onTrackCount),
              sub: "لهم نتائج معتمدة بمتوسط ≥ 50% ومفيش رسوب في امتحان",
              tone: "green",
            },
            {
              label: "طلبة يحتاجون متابعة",
              value: fmtNum(summary.followUpCount),
              sub: `من إجمالي ${fmtNum(summary.totalStudents)} طالب`,
              tone: summary.followUpCount > 0 ? "rose" : "green",
            },
            {
              label: "لسه مالهمش نتائج معتمدة",
              value: fmtNum(summary.noApprovedCount),
              sub: "مشتركين بس لسه مفيش لهم نتيجة معتمدة",
              tone: summary.noApprovedCount > 0 ? "amber" : "slate",
            },
            {
              label: "خلايا بانتظار الاعتماد / التصحيح",
              value: fmtNum(summary.pendingCount),
              sub: "مش داخلة في المتوسطات — اعتمدها عشان تتحسب",
              tone: summary.pendingCount > 0 ? "amber" : "slate",
            },
            {
              label: "خلايا لم تبدأ / لم تسلّم",
              value: fmtNum(summary.missingCount),
              sub: "امتحانات وواجبات من غير تسليم من الطلبة",
              tone: summary.missingCount > 0 ? "amber" : "green",
            },
            {
              label: "التقييمات المنشورة",
              value: fmtNum(assessmentsCount),
              sub: `${fmtNum(quizzes.length)} امتحان • ${fmtNum(assignments.length)} واجب`,
              tone: "slate",
            },
          ]}
        />
      </ReportSection>

      <ReportSection
        title="مصفوفة الطلبة × التقييمات"
        sub={
          hasAssessments
            ? "الصفوف مرتبة أبجديًا باسم الطالب — عمود «الترتيب» بيوضح ترتيب كل طالب حسب متوسطه المعتمد"
            : undefined
        }
      >
        {!hasAssessments ? (
          <EmptyBox>
            لسه مفيش امتحانات أو واجبات منشورة — انشر أول تقييم وبعدين ارجع للتقرير.
          </EmptyBox>
        ) : rows.length === 0 ? (
          <EmptyBox>لسه مفيش طلبة مشتركين في الكورس — التقرير هيتحدّث أول ما يشترك طلبة.</EmptyBox>
        ) : (
          <>
            <MatrixLegend />
            <MatrixTable rows={rows} quizzes={quizzes} assignments={assignments} />
          </>
        )}
      </ReportSection>

      {hasAssessments && (
        <ReportSection
          title="ملخص كل تقييم"
          sub="متوسط المعتمدين محسوب على الطلبة اللي ليهم نتيجة معتمدة في التقييم ده فقط"
        >
          <AssessmentSummaryTable quizzes={quizzes} assignments={assignments} summary={summary} />
        </ReportSection>
      )}

      <ReportSection
        title="الطلبة اللي محتاجين متابعة"
        sub={
          followUpRows.length > 0
            ? `${fmtNum(followUpRows.length)} من ${fmtNum(summary.totalStudents)} طالب — مرتبين: بدون نتائج معتمدة أولًا ثم الأقل متوسطًا`
            : undefined
        }
      >
        {followUpRows.length > 0 ? (
          <FollowUpTable rows={followUpRows} />
        ) : hasAssessments ? (
          <ReportBanner tone="green">
            ✅ مفيش طلبة محتاجين متابعة — كل الطلبة عندهم نتائج معتمدة بمتوسط 50% أو أكتر ومفيش رسوب
            في امتحان معتمد.
          </ReportBanner>
        ) : (
          <EmptyBox>مفيش بيانات كفاية لتحديد طلبة محتاجين متابعة.</EmptyBox>
        )}
      </ReportSection>

      <ReportFooter
        notes={[
          `تاريخ إصدار التقرير: ${fmtDateTime(generatedAt)} (بتوقيت القاهرة)`,
          "المتوسط المعتمد = متوسط نسب النتائج المعتمدة فقط (نتائج الامتحانات بعد الاعتماد + درجات الواجبات بعد التصحيح) — النتائج المعلّقة والطلبة اللي لم يبدأوا/لم يسلّموا مش داخلين فيه.",
          "الطالب «يحتاج متابعة» لو: لسه مفيش له أي نتيجة معتمدة، أو متوسطه المعتمد أقل من 50%، أو راسب في امتحان معتمد. غير كده «في المسار».",
          "المصفوفة بتعرض التقييمات المنشورة فقط — الامتحانات والواجبات اللي لسه مسودة مش ظاهرة. التقرير بيتطبع بعرض الصفحة (A4 أفقي)، ولو المصفوفة كبيرة استخدم تصدير Excel للفلترة.",
          `تقرير سري ${audience} — مش متاح للطلبة ولا بيتم مشاركته بروابط عامة.`,
        ]}
      />
    </ReportShell>
  );
}
