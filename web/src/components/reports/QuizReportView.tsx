import type { QuizReportPayload } from "@/lib/types/report-types";
import type { QuestionAnalysisRow, QuizStudentReportRow } from "@/lib/utils/report-utils";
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
  OPTION_LETTERS,
  fmtDateTime,
  fmtNum,
  fmtPercent,
  fmtScore,
  pctClass,
  quizRowBadge,
  resultTone,
  studentContactLine,
} from "./report-format";

function questionTypeBadge(type: QuestionAnalysisRow["questionType"]): {
  label: string;
  cls: string;
} {
  if (type === "essay") return { label: "مقالي", cls: "rpt-badge rpt-badge-violet" };
  if (type === "true_false") return { label: "صح / خطأ", cls: "rpt-badge rpt-badge-green" };
  return { label: "اختيار من متعدد", cls: "rpt-badge rpt-badge-indigo" };
}

function questionRowClass(q: QuestionAnalysisRow): string {
  if (q.needsAttention) return "rpt-attn";
  return "";
}

function QuestionAnalysisTable({ questions }: { questions: QuestionAnalysisRow[] }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="rpt-table">
        <thead>
          <tr>
            <th className="rpt-center" style={{ width: 34 }}>
              م
            </th>
            <th>السؤال وتوزيع الإجابات</th>
            <th>النوع</th>
            <th className="rpt-center">الدرجة</th>
            <th>التحليل</th>
            <th className="rpt-center">متوسط المحصلة</th>
            <th style={{ width: 170 }}>نسبة النجاح في السؤال</th>
          </tr>
        </thead>
        <tbody>
          {questions.map((q) => {
            const badge = questionTypeBadge(q.questionType);
            const isEssay = q.questionType === "essay";
            const success = q.successRate;
            const fillCls =
              success === null ? "" : success < 50 ? " is-low" : success < 70 ? " is-mid" : "";
            return (
              <tr key={q.questionId} className={questionRowClass(q)}>
                <td className="rpt-center rpt-num">{fmtNum(q.index)}</td>
                <td>
                  <div className="rpt-q">{q.questionText}</div>
                  {!isEssay && q.options.length > 0 && (
                    <div className="rpt-q-opts">
                      {q.options.map((opt, oi) => {
                        const isCorrect = oi === q.correctOption;
                        const count = q.optionCounts[oi] ?? 0;
                        return (
                          <span key={oi}>
                            {oi > 0 ? " • " : ""}
                            <span className={isCorrect ? "is-correct" : undefined}>
                              {OPTION_LETTERS[oi] ?? `${oi + 1})`}) {opt} <b>({fmtNum(count)})</b>
                              {isCorrect ? " ✓" : ""}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </td>
                <td className="rpt-nowrap">
                  <span className={badge.cls}>{badge.label}</span>
                </td>
                <td className="rpt-center rpt-num">{fmtNum(q.points, 2)}</td>
                <td>
                  {isEssay ? (
                    <>
                      <div>
                        تم تصحيحه: <b>{fmtNum(q.gradedCount)}</b> من {fmtNum(q.submittedCount)}{" "}
                        محاولة
                      </div>
                      <div className="rpt-subline">
                        فيه إجابة مكتوبة: {fmtNum(q.answeredCount)} • بدون إجابة:{" "}
                        {fmtNum(q.blankCount)}
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        صح: <b>{fmtNum(q.correctCount)}</b> • خطأ: <b>{fmtNum(q.wrongCount)}</b> •
                        فارغ: <b>{fmtNum(q.blankCount)}</b>
                      </div>
                      <div className="rpt-subline">
                        الإجابة الصحيحة: {q.correctOptionText ?? "—"} • من{" "}
                        {fmtNum(q.submittedCount)} محاولة
                      </div>
                    </>
                  )}
                </td>
                <td className="rpt-center rpt-num">
                  {q.avgEarned === null ? (
                    <span className="rpt-muted">—</span>
                  ) : (
                    <>
                      {fmtNum(q.avgEarned, 2)}{" "}
                      <span className="rpt-muted">/ {fmtNum(q.points, 2)}</span>
                    </>
                  )}
                </td>
                <td>
                  {success === null ? (
                    <span className="rpt-muted">{isEssay ? "لسه محتاج تصحيح" : "—"}</span>
                  ) : (
                    <>
                      <div className="rpt-mini">
                        <div className="rpt-mini-track">
                          <div
                            className={`rpt-mini-fill${fillCls}`}
                            style={{ width: `${Math.max(0, Math.min(100, success))}%` }}
                          />
                        </div>
                        <span
                          className={`rpt-pct ${success < 50 ? "rpt-pct-rose" : success < 70 ? "rpt-pct-amber" : "rpt-pct-green"}`}
                        >
                          {fmtPercent(success)}
                        </span>
                      </div>
                      {q.needsAttention && <span className="rpt-q-flag">⚠️ يحتاج مراجعة</span>}
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function FollowUpTable({ rows }: { rows: QuizStudentReportRow[] }) {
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
            <th className="rpt-center">النسبة</th>
            <th>سبب المتابعة</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const badge = quizRowBadge(row);
            const contact = studentContactLine(row.student);
            return (
              <tr
                key={row.student.student_id}
                className={row.status === "pending_approval" ? "rpt-row-amber" : ""}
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
                  {row.status === "released" && row.percent !== null ? (
                    <span className={pctClass(resultTone(row.passed))}>
                      {fmtPercent(row.percent)}
                    </span>
                  ) : row.status === "pending_approval" && row.tentativePercent !== null ? (
                    <>
                      <span className="rpt-pct rpt-pct-amber">
                        {fmtPercent(row.tentativePercent)}
                      </span>{" "}
                      <span className="rpt-note-inline">مبدئي</span>
                    </>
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

function StudentsTable({ rows }: { rows: QuizStudentReportRow[] }) {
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
            <th className="rpt-center">النتيجة</th>
            <th className="rpt-center">نسبة مبدئية (غير معتمدة)</th>
            <th className="rpt-center">تاريخ التسليم</th>
            <th className="rpt-center">الترتيب</th>
            <th>ملاحظات المتابعة</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const badge = quizRowBadge(row);
            const contact = studentContactLine(row.student);
            const rowCls =
              row.status === "released" && row.passed === false
                ? "rpt-row-rose"
                : row.status === "pending_approval"
                  ? "rpt-row-amber"
                  : row.status === "not_started" || row.status === "in_progress"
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
                  {row.attemptsCount > 1 && (
                    <span className="rpt-subline">
                      المحاولة المحتسبة: {fmtNum(row.attemptNumber ?? 1)} من{" "}
                      {fmtNum(row.attemptsCount)} مُسلّمة
                    </span>
                  )}
                  {row.inProgressCount > 0 && (
                    <span className="rpt-subline">
                      فيه {fmtNum(row.inProgressCount)} محاولة لسه شغّالة
                    </span>
                  )}
                </td>
                <td className="rpt-center rpt-num">
                  {row.status === "released" ? (
                    fmtScore(row.score, row.maxScore)
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
                </td>
                <td className="rpt-center">
                  {row.status === "released" && row.percent !== null ? (
                    <span className={pctClass(resultTone(row.passed))}>
                      {fmtPercent(row.percent)}
                    </span>
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
                </td>
                <td className="rpt-center rpt-nowrap">
                  {row.status === "released" ? (
                    <span
                      className={
                        row.passed ? "rpt-badge rpt-badge-green" : "rpt-badge rpt-badge-rose"
                      }
                    >
                      {row.passed ? "ناجح" : "راسب"}
                    </span>
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
                </td>
                <td className="rpt-center rpt-nowrap">
                  {row.status === "pending_approval" && row.tentativePercent !== null ? (
                    <>
                      <span className="rpt-pct rpt-pct-amber">
                        {fmtPercent(row.tentativePercent)}
                      </span>{" "}
                      <span className="rpt-note-inline">مبدئي</span>
                    </>
                  ) : (
                    <span className="rpt-muted">—</span>
                  )}
                </td>
                <td className="rpt-center rpt-nowrap">
                  {row.submittedAt ? (
                    fmtDateTime(row.submittedAt)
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
            <td colSpan={10}>
              الإجمالي: {fmtNum(rows.length)} طالب — معتمد:{" "}
              {fmtNum(rows.filter((r) => r.status === "released").length)} • بانتظار الاعتماد:{" "}
              {fmtNum(rows.filter((r) => r.status === "pending_approval").length)} • لم يبدأ:{" "}
              {fmtNum(rows.filter((r) => r.status === "not_started").length)} • بدأ ولم يسلّم:{" "}
              {fmtNum(rows.filter((r) => r.status === "in_progress").length)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default function QuizReportView({
  payload,
  basePath,
  backHref,
  backLabel,
}: {
  payload: QuizReportPayload;
  basePath: "/teacher" | "/admin";
  backHref: string;
  backLabel: string;
}) {
  const { quiz, course, report, source, warnings, generatedAt } = payload;
  const { summary, rows, questions, passPercent, totalPoints } = report;
  const isAdmin = basePath === "/admin";
  const audience = isAdmin ? "للإدارة" : "للمدرس والإدارة";
  const followUpRows = rows.filter((r) => r.needsFollowUp);
  const csvHref = `${basePath}/reports/export?type=quiz&id=${encodeURIComponent(quiz.id)}`;

  const avgTone: KpiTone =
    summary.avgPercent === null
      ? "slate"
      : summary.avgPercent >= 65
        ? "green"
        : summary.avgPercent >= 50
          ? "amber"
          : "rose";
  const passTone: KpiTone =
    summary.passRate === null
      ? "slate"
      : summary.passRate >= 65
        ? "green"
        : summary.passRate >= 50
          ? "amber"
          : "rose";
  const partTone: KpiTone =
    summary.participationRate >= 80 ? "green" : summary.participationRate >= 50 ? "amber" : "rose";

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
        kicker="تقرير امتحان"
        title={quiz.title}
        subtitle={course.title}
        chips={[
          { label: `النجاح من ${fmtPercent(passPercent, 0)}`, tone: "indigo" },
          { label: `إجمالي الدرجات: ${fmtNum(totalPoints, 2)}`, tone: "indigo" },
          { label: `${fmtNum(questions.length)} سؤال`, tone: "indigo" },
          { label: `حتى ${fmtNum(quiz.max_attempts)} محاولة`, tone: "indigo" },
          ...(quiz.time_limit_minutes
            ? [
                {
                  label: `المدة: ${fmtNum(quiz.time_limit_minutes)} دقيقة`,
                  tone: "indigo" as const,
                },
              ]
            : []),
          quiz.is_published
            ? { label: "منشور للطلبة", tone: "green" as const }
            : { label: "مسودة (غير منشور)", tone: "amber" as const },
        ]}
        isDraft={report.isDraft}
        draftLabel="تقرير مبدئي — فيه نتائج بانتظار الاعتماد"
        finalLabel="تقرير نهائي — النتائج المعروضة معتمدة"
        meta={[
          { label: "الكورس", value: course.title },
          { label: "عدد الطلبة المشتركين", value: `${fmtNum(summary.totalStudents)} طالب` },
          { label: "تاريخ إصدار التقرير", value: fmtDateTime(generatedAt) },
        ]}
        audience={audience}
      />

      {warnings.length > 0 && <ReportBanner tone="rose">⚠️ {warnings.join(" — ")}</ReportBanner>}

      {!quiz.is_published && (
        <ReportBanner tone="amber">
          ⚠️ الامتحان نفسه لسه مسودة (مش منشور للطلبة) — أي محاولات موجودة هنا ممكن تكون من تجارب
          قديمة أو قبل إرجاعه مسودة.
        </ReportBanner>
      )}

      {report.isDraft ? (
        <ReportBanner tone="amber">
          ⚠️ <b>تقرير مبدئي:</b> فيه {fmtNum(summary.pendingCount)} طالب نتيجتهم مُسلّمة ولسه{" "}
          <b>بانتظار اعتمادك</b> — النتائج دي مش داخلة في الإحصائيات والتوزيع والترتيب، ولسه مش
          ظاهرة للطالب. اعتمد النتائج من صفحة الامتحان (فيها {fmtNum(summary.pendingCount)} محاولة
          مستنية مراجعتك)، وبعدين حدّث التقرير ده تاني.
        </ReportBanner>
      ) : summary.releasedCount > 0 ? (
        <ReportBanner tone="green">
          ✅ <b>تقرير نهائي:</b> كل النتائج المُسلّمة ({fmtNum(summary.releasedCount)}) معتمدة وظاهرة
          للطلبة، ومفيش محاولات مُسلّمة مستنية الاعتماد.
        </ReportBanner>
      ) : (
        <ReportBanner tone="slate">
          ℹ️ لسه مفيش نتائج معتمدة للامتحان ده — التقرير هيتحدّث تلقائيًا أول ما الطلبة تسلّم وتعتمد
          النتائج.
        </ReportBanner>
      )}

      <ReportSection
        title="ملخص الأداء"
        sub="الإحصائيات محسوبة على النتائج المعتمدة فقط (آخر محاولة مُسلّمة لكل طالب)"
      >
        <KpiGrid
          items={[
            {
              label: "الطلبة المشتركين",
              value: fmtNum(summary.totalStudents),
              sub: `${fmtNum(summary.releasedCount)} معتمد • ${fmtNum(summary.pendingCount)} بانتظار الاعتماد`,
              tone: "indigo",
            },
            {
              label: "سلّموا الامتحان",
              value: fmtNum(summary.submittedCount),
              sub: `${fmtNum(summary.notStartedCount)} لم يبدأ • ${fmtNum(summary.inProgressCount)} بدأ ولم يسلّم`,
              tone: "slate",
            },
            {
              label: "متوسط النسبة (معتمد)",
              value: fmtPercent(summary.avgPercent),
              sub: `الوسيط ${fmtPercent(summary.medianPercent)}`,
              tone: avgTone,
            },
            {
              label: "نسبة النجاح (معتمد)",
              value: fmtPercent(summary.passRate),
              sub: `ناجح ${fmtNum(summary.passedCount)} • راسب ${fmtNum(summary.failedCount)}`,
              tone: passTone,
            },
            {
              label: "أعلى نسبة (معتمد)",
              value: fmtPercent(summary.highestPercent),
              sub: `أقل نسبة ${fmtPercent(summary.lowestPercent)}`,
              tone: "green",
            },
            {
              label: "نسبة المشاركة",
              value: fmtPercent(summary.participationRate),
              sub: `${fmtNum(summary.submittedCount)} من ${fmtNum(summary.totalStudents)} طالب سلّموا`,
              tone: partTone,
            },
            {
              label: "الدرجة الكاملة",
              value: fmtNum(totalPoints, 2),
              sub: `${fmtNum(questions.length)} سؤال`,
              tone: "indigo",
            },
            {
              label: "نسبة النجاح المطلوبة",
              value: fmtPercent(passPercent, 0),
              sub: `حتى ${fmtNum(quiz.max_attempts)} محاولة للطالب`,
              tone: "slate",
            },
          ]}
        />
      </ReportSection>

      <ReportSection
        title="توزيع النسب المعتمدة"
        sub={`على ${fmtNum(summary.releasedCount)} نتيجة معتمدة من إجمالي ${fmtNum(summary.totalStudents)} طالب`}
      >
        {summary.releasedCount > 0 ? (
          <DistributionBars buckets={summary.distribution} />
        ) : (
          <EmptyBox>لسه مفيش نتائج معتمدة — التوزيع هيظهر أول ما تعتمد النتائج.</EmptyBox>
        )}
      </ReportSection>

      <ReportSection
        title="الطلبة اللي محتاجين متابعة"
        sub={`${fmtNum(followUpRows.length)} من ${fmtNum(summary.totalStudents)} طالب (لم يبدأ / بدأ ولم يسلّم / بانتظار الاعتماد / راسب)`}
      >
        {followUpRows.length > 0 ? (
          <FollowUpTable rows={followUpRows} />
        ) : (
          <ReportBanner tone="green">
            ✅ مفيش طلبة محتاجين متابعة — كل الطلبة المعتمدين ناجحين ومفيش حالات معلّقة.
          </ReportBanner>
        )}
      </ReportSection>

      <ReportSection
        title="تحليل الأسئلة"
        sub={
          questions.length > 0
            ? `محسوب على آخر محاولة مُسلّمة لكل طالب (${fmtNum(rows.filter((r) => r.effectiveAttempt !== null).length)} محاولة — المعتمدة والمعلّقة) • السؤال اللي نسبة نجاحه أقل من 50% معلّم «يحتاج مراجعة»`
            : undefined
        }
      >
        {questions.length === 0 ? (
          <EmptyBox>مفيش أسئلة مسجّلة للامتحان ده — تحليل الأسئلة غير متاح.</EmptyBox>
        ) : (
          <QuestionAnalysisTable questions={questions} />
        )}
      </ReportSection>

      <ReportSection
        title="كشف درجات الطلبة الكامل"
        sub={`${fmtNum(summary.totalStudents)} طالب — مرتبين: المعتمدون (الأعلى نسبة أولًا) ثم بانتظار الاعتماد ثم بدأ ولم يسلّم ثم لم يبدأ`}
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
          "الإحصائيات والتوزيع والترتيب محسوبة على النتائج المعتمدة فقط — والمحتسبة هي آخر محاولة مُسلّمة لكل طالب.",
          "الطلبة المشتركين اللي بدأوا الامتحان أو سلّموه ولسه النتيجة مش معتمدة ظاهرين بحالتهم من غير ما يدخلوا في الإحصائيات.",
          `تقرير سري ${audience} — مش متاح للطلبة ولا بيتم مشاركته بروابط عامة.`,
        ]}
      />
    </ReportShell>
  );
}
