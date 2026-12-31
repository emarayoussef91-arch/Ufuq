import type { AssignmentReportPayload } from "@/lib/types/report-types";
import type { AssignmentStudentReportRow } from "@/lib/utils/report-utils";
import { FOLLOW_UP_PERCENT } from "@/lib/utils/report-utils";
import ReportShell from "./ReportShell";
import {
  DistributionBars,
  EmptyBox,
  KpiGrid,
  ReportBanner,
  ReportFooter,
  ReportHeader,
  ReportSection,
  type KpiTone,
} from "./ReportBits";
import {
  assignmentRowBadge,
  fmtDateTime,
  fmtNum,
  fmtPercent,
  fmtScore,
  pctClass,
  percentToneOf,
  studentContactLine,
} from "./report-format";

function truncate(text: string, max = 110): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function FollowUpTable({ rows }: { rows: AssignmentStudentReportRow[] }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="rpt-table">
        <thead>
          <tr>
            <th className="rpt-center" style={{ width: 34 }}>
              م
            </th>
            <th>الطالب</th>
            <th>الحالة</th>
            <th className="rpt-center">النسبة المعتمدة</th>
            <th>سبب المتابعة</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const badge = assignmentRowBadge(row);
            const contact = studentContactLine(row.student);
            return (
              <tr
                key={row.student.student_id}
                className={row.status === "pending_grading" ? "rpt-row-amber" : ""}
              >
                <td className="rpt-center rpt-num">{fmtNum(i + 1)}</td>
                <td>
                  <div className="rpt-name">{row.student.full_name}</div>
                  {contact && (
                    <span className="rpt-subline" dir="ltr">
                      {contact}
                    </span>
                  )}
                </td>
                <td className="rpt-nowrap">
                  <span className={badge.cls}>{badge.label}</span>
                </td>
                <td className="rpt-center">
                  {row.percent !== null ? (
                    <span className={pctClass(percentToneOf(row.percent))}>
                      {fmtPercent(row.percent)}
                    </span>
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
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

function StudentsTable({ rows }: { rows: AssignmentStudentReportRow[] }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="rpt-table">
        <thead>
          <tr>
            <th className="rpt-center" style={{ width: 34 }}>
              م
            </th>
            <th>اسم الطالب</th>
            <th>الحالة</th>
            <th className="rpt-center">الدرجة المعتمدة</th>
            <th className="rpt-center">النسبة المعتمدة</th>
            <th className="rpt-center">التسليم</th>
            <th className="rpt-center">تاريخ التسليم</th>
            <th className="rpt-center">تاريخ التصحيح</th>
            <th>التقييم / الملاحظات</th>
            <th className="rpt-center">الترتيب</th>
            <th>ملاحظات المتابعة</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const badge = assignmentRowBadge(row);
            const contact = studentContactLine(row.student);
            const rowCls =
              row.status === "graded" && row.percent !== null && row.percent < FOLLOW_UP_PERCENT
                ? "rpt-row-rose"
                : row.status === "pending_grading"
                  ? "rpt-row-amber"
                  : row.status === "not_submitted"
                    ? "rpt-row-muted"
                    : "";
            return (
              <tr key={row.student.student_id} className={rowCls}>
                <td className="rpt-center rpt-num">{fmtNum(i + 1)}</td>
                <td>
                  <div className="rpt-name">{row.student.full_name}</div>
                  {contact && (
                    <span className="rpt-subline" dir="ltr">
                      {contact}
                    </span>
                  )}
                </td>
                <td className="rpt-nowrap">
                  <span className={badge.cls}>{badge.label}</span>
                </td>
                <td className="rpt-center rpt-num">
                  {row.status === "graded" ? (
                    fmtScore(row.grade, row.maxGrade)
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
                </td>
                <td className="rpt-center">
                  {row.percent !== null ? (
                    <span className={pctClass(percentToneOf(row.percent))}>
                      {fmtPercent(row.percent)}
                    </span>
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
                </td>
                <td className="rpt-center rpt-nowrap">
                  {row.status === "not_submitted" ? (
                    <span className="rpt-muted">—</span>
                  ) : row.isLate ? (
                    <span className="rpt-badge rpt-badge-rose">متأخر</span>
                  ) : (
                    <span className="rpt-badge rpt-badge-green">في الموعد</span>
                  )}
                </td>
                <td className="rpt-center rpt-nowrap">
                  {row.submittedAt ? (
                    fmtDateTime(row.submittedAt)
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
                </td>
                <td className="rpt-center rpt-nowrap">
                  {row.reviewedAt ? (
                    fmtDateTime(row.reviewedAt)
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
                </td>
                <td style={{ maxWidth: 190 }}>
                  {row.feedback ? (
                    <span
                      className="rpt-subline"
                      style={{ fontSize: 10, color: "#475569" }}
                      title={row.feedback}
                    >
                      {truncate(row.feedback)}
                    </span>
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
                </td>
                <td className="rpt-center rpt-num">
                  {row.rank !== null ? fmtNum(row.rank) : <span className="rpt-muted">—</span>}
                </td>
                <td className="rpt-reasons">
                  {row.followUpReasons.length > 0 ? (
                    row.followUpReasons.map((reason, ri) => (
                      <span key={ri}>
                        {ri > 0 && <span className="rpt-reason-sep">•</span>}
                        {reason}
                      </span>
                    ))
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={11}>
              الإجمالي: {fmtNum(rows.length)} طالب — سلّموا:{" "}
              {fmtNum(rows.filter((r) => r.status !== "not_submitted").length)} • مُصحح ومعتمد:{" "}
              {fmtNum(rows.filter((r) => r.status === "graded").length)} • قيد التصحيح:{" "}
              {fmtNum(rows.filter((r) => r.status === "pending_grading").length)} • لم يسلّم:{" "}
              {fmtNum(rows.filter((r) => r.status === "not_submitted").length)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default function AssignmentReportView({
  payload,
  basePath,
  backHref,
  backLabel,
}: {
  payload: AssignmentReportPayload;
  basePath: "/teacher" | "/admin";
  backHref: string;
  backLabel: string;
}) {
  const { assignment, course, report, source, warnings, generatedAt } = payload;
  const { summary, rows, maxGrade } = report;
  const isAdmin = basePath === "/admin";
  const audience = isAdmin ? "للإدارة" : "للمدرس والإدارة";
  const followUpRows = rows.filter((r) => r.needsFollowUp);
  const csvHref = `${basePath}/reports/export?type=assignment&id=${encodeURIComponent(assignment.id)}`;

  const avgTone: KpiTone =
    summary.avgPercent === null
      ? "slate"
      : summary.avgPercent >= 65
        ? "green"
        : summary.avgPercent >= 50
          ? "amber"
          : "rose";
  const lowTone: KpiTone = summary.belowFollowUpCount > 0 ? "rose" : "green";
  const deadlineValue = !assignment.due_at
    ? "غير محدد"
    : summary.deadlinePassed
      ? "عدّى الموعد"
      : "لسه مفتوح";
  const deadlineSub = assignment.due_at
    ? `${fmtDateTime(assignment.due_at)}${summary.deadlinePassed ? "" : " — الطلبة لسه يقدروا يسلّموا"}`
    : "الواجب من غير موعد تسليم";

  return (
    <ReportShell
      orientation="portrait"
      backHref={backHref}
      backLabel={backLabel}
      secondaryHref={`${basePath}/reports/course/${course.id}`}
      secondaryLabel="تقرير الكورس الشامل"
      csvHref={csvHref}
      isDemo={source === "demo"}
    >
      <ReportHeader
        kicker="تقرير واجب"
        title={assignment.title}
        subtitle={course.title}
        chips={[
          { label: `الدرجة العظمى: ${fmtNum(maxGrade, 2)}`, tone: "indigo" },
          {
            label: assignment.due_at
              ? `آخر موعد: ${fmtDateTime(assignment.due_at)}`
              : "من غير موعد تسليم",
            tone: "indigo",
          },
          { label: `حد المتابعة: أقل من ${fmtPercent(FOLLOW_UP_PERCENT, 0)}`, tone: "indigo" },
          assignment.is_published
            ? { label: "منشور للطلبة", tone: "green" as const }
            : { label: "مسودة (غير منشور)", tone: "amber" as const },
        ]}
        isDraft={report.isDraft}
        draftLabel="تقرير مبدئي — فيه تسليمات قيد التصحيح"
        finalLabel="تقرير نهائي — كل التسليمات مُصححة"
        meta={[
          { label: "الكورس", value: course.title },
          { label: "عدد الطلبة المشتركين", value: `${fmtNum(summary.totalStudents)} طالب` },
          { label: "تاريخ إصدار التقرير", value: fmtDateTime(generatedAt) },
        ]}
        audience={audience}
      />

      {warnings.length > 0 && <ReportBanner tone="rose">⚠️ {warnings.join(" — ")}</ReportBanner>}

      {!assignment.is_published && (
        <ReportBanner tone="amber">
          ⚠️ الواجب نفسه لسه مسودة (مش منشور للطلبة) — الطلبة مش هيشوفوه ولا يقدروا يسلّموه لحد ما
          تنشره.
        </ReportBanner>
      )}

      {report.isDraft ? (
        <ReportBanner tone="amber">
          ⚠️ <b>تقرير مبدئي:</b> فيه {fmtNum(summary.pendingCount)} تسليم لسه <b>قيد التصحيح</b> —
          الدرجات دي مش داخلة في الإحصائيات والتوزيع والترتيب. صحّح التسليمات من صفحة الواجب، وبعدين
          حدّث التقرير ده تاني.
        </ReportBanner>
      ) : summary.gradedCount > 0 ? (
        <ReportBanner tone="green">
          ✅ <b>تقرير نهائي:</b> كل التسليمات ({fmtNum(summary.gradedCount)}) اتصححت ودرجاتها معتمدة
          وظاهرة للطلبة.
        </ReportBanner>
      ) : (
        <ReportBanner tone="slate">
          ℹ️ لسه مفيش تسليمات متصححة للواجب ده — التقرير هيتحدّث تلقائيًا أول ما تصحح التسليمات.
        </ReportBanner>
      )}

      <ReportSection
        title="ملخص الأداء"
        sub="الإحصائيات محسوبة على الدرجات المعتمدة (بعد التصحيح) فقط"
      >
        <KpiGrid
          items={[
            {
              label: "الطلبة المشتركين",
              value: fmtNum(summary.totalStudents),
              sub: `${fmtNum(summary.submittedCount)} سلّموا • ${fmtNum(summary.notSubmittedCount)} لم يسلّموا`,
              tone: "indigo",
            },
            {
              label: "سلّموا الواجب",
              value: fmtNum(summary.submittedCount),
              sub: `${fmtNum(summary.lateCount)} تسليم متأخر عن الموعد`,
              tone: "slate",
            },
            {
              label: "مُصحح ومعتمد",
              value: fmtNum(summary.gradedCount),
              sub: `من ${fmtNum(summary.submittedCount)} تسليم`,
              tone: "green",
            },
            {
              label: "قيد التصحيح",
              value: fmtNum(summary.pendingCount),
              sub: summary.pendingCount > 0 ? "تسليمات بانتظار تصحيحك" : "مفيش تسليمات معلّقة",
              tone: summary.pendingCount > 0 ? "amber" : "slate",
            },
            {
              label: "متوسط النسبة (معتمد)",
              value: fmtPercent(summary.avgPercent),
              sub: `الوسيط ${fmtPercent(summary.medianPercent)}`,
              tone: avgTone,
            },
            {
              label: "أعلى نسبة (معتمد)",
              value: fmtPercent(summary.highestPercent),
              sub: `أقل نسبة ${fmtPercent(summary.lowestPercent)}`,
              tone: "green",
            },
            {
              label: `أقل من ${fmtPercent(FOLLOW_UP_PERCENT, 0)} (معتمد)`,
              value: fmtNum(summary.belowFollowUpCount),
              sub: `طالب من ${fmtNum(summary.gradedCount)} درجة معتمدة`,
              tone: lowTone,
            },
            {
              label: "الموعد النهائي",
              value: deadlineValue,
              sub: deadlineSub,
              tone: summary.deadlinePassed ? "slate" : assignment.due_at ? "green" : "slate",
            },
          ]}
        />
      </ReportSection>

      <ReportSection
        title="توزيع النسب المعتمدة"
        sub={`على ${fmtNum(summary.gradedCount)} درجة معتمدة من إجمالي ${fmtNum(summary.totalStudents)} طالب`}
      >
        {summary.gradedCount > 0 ? (
          <DistributionBars buckets={summary.distribution} />
        ) : (
          <EmptyBox>لسه مفيش درجات معتمدة — التوزيع هيظهر أول ما تصحح التسليمات.</EmptyBox>
        )}
      </ReportSection>

      <ReportSection
        title="الطلبة اللي محتاجين متابعة"
        sub={`${fmtNum(followUpRows.length)} من ${fmtNum(summary.totalStudents)} طالب (لم يسلّم / تسليم بانتظار التصحيح / درجة معتمدة أقل من ${fmtPercent(FOLLOW_UP_PERCENT, 0)})`}
      >
        {followUpRows.length > 0 ? (
          <FollowUpTable rows={followUpRows} />
        ) : (
          <ReportBanner tone="green">
            ✅ مفيش طلبة محتاجين متابعة — كل الطلبة سلّموا ودرجاتهم معتمدة ومستواهم{" "}
            {fmtPercent(FOLLOW_UP_PERCENT, 0)} أو أكتر.
          </ReportBanner>
        )}
      </ReportSection>

      <ReportSection
        title="كشف درجات الطلبة الكامل"
        sub={`${fmtNum(summary.totalStudents)} طالب — مرتبين: المعتمدون (الأعلى نسبة أولًا) ثم قيد التصحيح (الأقدم تسليمًا أولًا) ثم لم يسلّم`}
      >
        {rows.length === 0 ? (
          <EmptyBox>لسه مفيش طلبة مشتركين في الكورس — التقرير هيتحدّث أول ما يشترك طلبة.</EmptyBox>
        ) : (
          <StudentsTable rows={rows} />
        )}
      </ReportSection>

      <ReportFooter
        notes={[
          `تاريخ إصدار التقرير: ${fmtDateTime(generatedAt)} (بتوقيت القاهرة)`,
          "الإحصائيات والتوزيع والترتيب محسوبة على الدرجات المعتمدة (المُصححة) فقط — التسليمات اللي لسه قيد التصحيح مش داخلة في الحسابات.",
          "التسليم المتأخر = تسليم بعد الموعد المحدد للواجب. الطالب اللي تسليمه لسه قيد التصحيح مش بيتحسب له ترتيب.",
          `تقرير سري ${audience} — مش متاح للطلبة ولا بيتم مشاركته بروابط عامة.`,
        ]}
      />
    </ReportShell>
  );
}
