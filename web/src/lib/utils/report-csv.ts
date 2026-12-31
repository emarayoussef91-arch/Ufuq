import {
  FOLLOW_UP_PERCENT,
  courseCellCsvValue,
  type AssignmentReport,
  type CourseReport,
  type QuizReport,
} from "./report-utils.ts";

// ============================================================
//  تصدير التقارير CSV (بيفتح مباشرة في Excel — مع BOM عشان العربي)
//  - كل الخلايا النصية بتتهرب ضد CSV Injection (بداية بـ = + - @)
// ============================================================

export type ReportCsvMeta = {
  courseTitle: string;
  generatedAt: string;
  warnings?: string[];
  isDemo?: boolean;
};

/** تهريب خلية CSV + حماية من حقن الصيغ في Excel */
export function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let text = value;
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function csvRow(values: Array<string | number | null | undefined>): string {
  return values.map(csvEscape).join(",");
}

/** تاريخ ووقت بتوقيت القاهرة بصيغة مفهومة لـ Excel: YYYY-MM-DD HH:mm */
export function csvDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(d);
    const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    const hour = pick("hour") === "24" ? "00" : pick("hour");
    return `${pick("year")}-${pick("month")}-${pick("day")} ${hour}:${pick("minute")}`;
  } catch {
    return value;
  }
}

function percentOrBlank(value: number | null): string {
  return value === null ? "" : `${value}%`;
}

function numberOrBlank(value: number | null): string {
  return value === null ? "" : String(value);
}

function metaLines(
  meta: ReportCsvMeta,
  reportTitle: string,
  extra: Array<[string, string | number]>,
): string[] {
  const lines: string[] = [
    csvRow(["تقرير", reportTitle]),
    csvRow(["الكورس", meta.courseTitle]),
    csvRow(["تاريخ إصدار التقرير", csvDateTime(meta.generatedAt)]),
  ];
  for (const [k, v] of extra) lines.push(csvRow([k, v]));
  if (meta.isDemo) lines.push(csvRow(["تنبيه", "بيانات تجريبية للعرض فقط"]));
  for (const w of meta.warnings ?? []) lines.push(csvRow(["تحذير", w]));
  return lines;
}

export function buildQuizReportCsv(args: {
  meta: ReportCsvMeta;
  quiz: {
    title: string;
    pass_percent: number;
    is_published: boolean;
    max_attempts?: number | null;
  };
  report: QuizReport;
}): string {
  const { meta, quiz, report } = args;
  const { summary } = report;
  const lines: string[] = [];

  lines.push(
    ...metaLines(meta, `امتحان: ${quiz.title}`, [
      ["نوع التقرير", "تقرير امتحان"],
      ["حالة الامتحان", quiz.is_published ? "منشور للطلبة" : "مسودة (غير منشور)"],
      [
        "حالة النتائج",
        report.isDraft
          ? "مبدئي — توجد نتائج مُسلّمة بانتظار الاعتماد"
          : "نهائي — النتائج المعروضة معتمدة",
      ],
      ["نسبة النجاح", `${quiz.pass_percent}%`],
      ["إجمالي الدرجات", report.totalPoints],
      ["عدد الأسئلة", report.questions.length],
      ["عدد الطلبة المشتركين", summary.totalStudents],
      ["سلّموا الامتحان", summary.submittedCount],
      ["نتائج معتمدة", summary.releasedCount],
      ["بانتظار الاعتماد", summary.pendingCount],
      ["لم يبدأوا", summary.notStartedCount],
      ["بدأوا ولم يسلّموا", summary.inProgressCount],
      ["ناجحون (معتمد)", summary.passedCount],
      ["راسبون (معتمد)", summary.failedCount],
      ["متوسط النسبة المعتمدة", percentOrBlank(summary.avgPercent)],
      ["أعلى نسبة معتمدة", percentOrBlank(summary.highestPercent)],
      ["أقل نسبة معتمدة", percentOrBlank(summary.lowestPercent)],
      ["نسبة النجاح بين المعتمدين", percentOrBlank(summary.passRate)],
      [
        "ملاحظة",
        "الإحصائيات محسوبة على النتائج المعتمدة فقط. لو للطالب أكثر من محاولة مُسلّمة تُحتسب آخر محاولة.",
      ],
    ]),
  );
  lines.push("");

  lines.push(
    csvRow([
      "م",
      "اسم الطالب",
      "البريد الإلكتروني",
      "الحالة",
      "النسبة المعتمدة %",
      "الدرجة المعتمدة",
      "من",
      "النتيجة",
      "النسبة المبدئية %",
      "الدرجة المبدئية",
      "تاريخ التسليم",
      "تاريخ الاعتماد",
      "عدد المحاولات المسلّمة",
      "رقم المحاولة المحتسبة",
      "الترتيب بين المعتمدين",
      "ملاحظات المتابعة",
    ]),
  );
  report.rows.forEach((row, i) => {
    lines.push(
      csvRow([
        i + 1,
        row.student.full_name,
        row.student.email ?? "",
        row.statusLabel,
        percentOrBlank(row.percent),
        numberOrBlank(row.score),
        numberOrBlank(row.maxScore),
        row.passed === null ? "" : row.passed ? "ناجح" : "راسب",
        percentOrBlank(row.tentativePercent),
        numberOrBlank(row.tentativeScore),
        csvDateTime(row.submittedAt),
        csvDateTime(row.releasedAt),
        row.attemptsCount,
        row.attemptNumber ?? "",
        row.rank ?? "",
        row.followUpReasons.join(" | "),
      ]),
    );
  });

  if (report.questions.length > 0) {
    lines.push("");
    lines.push(csvRow(["تحليل الأسئلة"]));
    lines.push(
      csvRow([
        "م",
        "نص السؤال",
        "النوع",
        "الدرجة",
        "الإجابة الصحيحة",
        "عدد المحاولات المحتسبة",
        "أجوبة صحيحة",
        "أجوبة خاطئة",
        "أجوبة فارغة",
        "تم تصحيحه (مقالي)",
        "متوسط الدرجة المحققة",
        "نسبة النجاح في السؤال %",
        "يحتاج مراجعة؟",
      ]),
    );
    report.questions.forEach((q) => {
      const typeLabel =
        q.questionType === "essay"
          ? "مقالي"
          : q.questionType === "true_false"
            ? "صح / خطأ"
            : "اختيار من متعدد";
      lines.push(
        csvRow([
          q.index,
          q.questionText,
          typeLabel,
          q.points,
          q.correctOptionText ?? "تصحيح يدوي",
          q.submittedCount,
          q.questionType === "essay" ? "" : q.correctCount,
          q.questionType === "essay" ? "" : q.wrongCount,
          q.blankCount,
          q.questionType === "essay" ? `${q.gradedCount} من ${q.submittedCount}` : "",
          numberOrBlank(q.avgEarned),
          percentOrBlank(q.successRate),
          q.needsAttention ? "نعم" : "لا",
        ]),
      );
    });
  }

  return lines.join("\r\n");
}

export function buildAssignmentReportCsv(args: {
  meta: ReportCsvMeta;
  assignment: { title: string; max_grade: number; due_at: string | null; is_published: boolean };
  report: AssignmentReport;
}): string {
  const { meta, assignment, report } = args;
  const { summary } = report;
  const lines: string[] = [];

  lines.push(
    ...metaLines(meta, `واجب: ${assignment.title}`, [
      ["نوع التقرير", "تقرير واجب"],
      ["حالة الواجب", assignment.is_published ? "منشور للطلبة" : "مسودة (غير منشور)"],
      [
        "حالة التقرير",
        report.isDraft ? "مبدئي — توجد تسليمات بانتظار التصحيح" : "نهائي — كل التسليمات مُصححة",
      ],
      ["الدرجة العظمى", assignment.max_grade],
      ["آخر موعد للتسليم", assignment.due_at ? csvDateTime(assignment.due_at) : "غير محدد"],
      ["عدد الطلبة المشتركين", summary.totalStudents],
      ["سلّموا", summary.submittedCount],
      ["لم يسلّموا", summary.notSubmittedCount],
      ["مُصحح ومعتمد", summary.gradedCount],
      ["قيد التصحيح", summary.pendingCount],
      ["تسليم متأخر", summary.lateCount],
      ["أقل من 50%", summary.belowFollowUpCount],
      ["متوسط النسبة المعتمدة", percentOrBlank(summary.avgPercent)],
      ["أعلى نسبة معتمدة", percentOrBlank(summary.highestPercent)],
      ["أقل نسبة معتمدة", percentOrBlank(summary.lowestPercent)],
      ["ملاحظة", "الإحصائيات محسوبة على الدرجات المعتمدة (المُصححة) فقط."],
    ]),
  );
  lines.push("");

  lines.push(
    csvRow([
      "م",
      "اسم الطالب",
      "البريد الإلكتروني",
      "الحالة",
      "الدرجة المعتمدة",
      "من",
      "النسبة المعتمدة %",
      "تسليم متأخر؟",
      "تاريخ التسليم",
      "تاريخ التصحيح",
      "التقييم / الملاحظات",
      "الترتيب بين المعتمدين",
      "ملاحظات المتابعة",
    ]),
  );
  report.rows.forEach((row, i) => {
    lines.push(
      csvRow([
        i + 1,
        row.student.full_name,
        row.student.email ?? "",
        row.statusLabel,
        numberOrBlank(row.grade),
        report.maxGrade,
        percentOrBlank(row.percent),
        row.submittedAt === null ? "" : row.isLate ? "نعم" : "لا",
        csvDateTime(row.submittedAt),
        csvDateTime(row.reviewedAt),
        row.feedback ?? "",
        row.rank ?? "",
        row.followUpReasons.join(" | "),
      ]),
    );
  });

  return lines.join("\r\n");
}

export function buildCourseReportCsv(args: {
  meta: ReportCsvMeta;
  quizzes: Array<{ title: string; pass_percent: number }>;
  assignments: Array<{ title: string; max_grade: number }>;
  report: CourseReport;
}): string {
  const { meta, quizzes, assignments, report } = args;
  const { summary } = report;
  const lines: string[] = [];

  lines.push(
    ...metaLines(meta, "تقرير الكورس الشامل", [
      ["نوع التقرير", "مصفوفة الطلبة × التقييمات المنشورة"],
      [
        "حالة التقرير",
        report.isDraft
          ? "مبدئي — توجد نتائج بانتظار الاعتماد/التصحيح"
          : "نهائي — كل النتائج معتمدة",
      ],
      ["عدد الطلبة", summary.totalStudents],
      ["عدد الامتحانات المنشورة", quizzes.length],
      ["عدد الواجبات المنشورة", assignments.length],
      ["متوسط الصف (المعتمد)", percentOrBlank(summary.classAvg)],
      ["طلبة في المسار", summary.onTrackCount],
      ["طلبة يحتاجون متابعة", summary.followUpCount],
      ["طلبة بدون نتائج معتمدة", summary.noApprovedCount],
      ["خلية بانتظار الاعتماد/التصحيح", summary.pendingCount],
      ["خلية لم تبدأ/لم تسلّم", summary.missingCount],
      [
        "ملاحظة",
        "المتوسط المعتمد = متوسط نسب النتائج المعتمدة فقط. الطالب يُعتبر «يحتاج متابعة» لو متوسطه المعتمد أقل من 50% أو راسب في امتحان معتمد أو ليس لديه نتائج معتمدة.",
      ],
    ]),
  );
  lines.push("");

  const header = ["م", "اسم الطالب", "البريد الإلكتروني"];
  quizzes.forEach((q, i) => header.push(`امتحان ${i + 1}: ${q.title} (النجاح ${q.pass_percent}%)`));
  assignments.forEach((a, i) => header.push(`واجب ${i + 1}: ${a.title} (من ${a.max_grade})`));
  header.push(
    "عدد النتائج المعتمدة",
    "بانتظار الاعتماد/التصحيح",
    "لم يبدأ/لم يسلّم",
    "المتوسط المعتمد %",
    "الترتيب",
    "الحالة",
    "ملاحظات المتابعة",
  );
  lines.push(csvRow(header));

  report.rows.forEach((row, i) => {
    const values: Array<string | number | null | undefined> = [
      i + 1,
      row.student.full_name,
      row.student.email ?? "",
    ];
    row.quizCells.forEach((c) => values.push(courseCellCsvValue(c)));
    row.assignmentCells.forEach((c) => values.push(courseCellCsvValue(c)));
    values.push(
      row.approvedCount,
      row.pendingCount,
      row.missingCount,
      numberOrBlank(row.approvedAvg),
      row.rank ?? "",
      row.needsFollowUp ? "يحتاج متابعة" : "في المسار",
      row.followUpReasons.join(" | "),
    );
    lines.push(csvRow(values));
  });

  if (report.rows.length > 0) {
    lines.push("");
    lines.push(csvRow(["# ملخص التقييمات"]));
    lines.push(
      csvRow([
        "التقييم",
        "النوع",
        "متوسط المعتمدين %",
        "عدد المعتمدين",
        "بانتظار الاعتماد/التصحيح",
        "لم يبدأ/لم يسلّم",
      ]),
    );
    quizzes.forEach((q, i) => {
      lines.push(
        csvRow([
          q.title,
          "امتحان",
          percentOrBlank(summary.quizAverages[i] ?? null),
          summary.quizApprovedCounts[i] ?? 0,
          summary.quizPendingCounts[i] ?? 0,
          summary.quizMissingCounts[i] ?? 0,
        ]),
      );
    });
    assignments.forEach((a, i) => {
      lines.push(
        csvRow([
          a.title,
          "واجب",
          percentOrBlank(summary.assignmentAverages[i] ?? null),
          summary.assignmentApprovedCounts[i] ?? 0,
          summary.assignmentPendingCounts[i] ?? 0,
          summary.assignmentMissingCounts[i] ?? 0,
        ]),
      );
    });
  }

  lines.push("");
  lines.push(
    csvRow([`# حد المتابعة: متوسط معتمد أقل من ${FOLLOW_UP_PERCENT}% أو رسوب في امتحان معتمد`]),
  );

  return lines.join("\r\n");
}
