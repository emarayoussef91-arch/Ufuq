import type { QuestionType } from "../types/index.ts";

// ============================================================
//  منطق تقارير الدرجات (دوال خالصة — بدون أي اتصال بالسيرفر/قاعدة البيانات)
//  - تقرير امتحان (لكل طالب + تحليل الأسئلة)
//  - تقرير واجب (لكل طالب)
//  - تقرير الكورس (مصفوفة الطلبة × كل التقييمات المنشورة)
//  القاعدة الأساسية: أي نتيجة مش معتمدة (results_released = false للامتحان،
//  أو reviewed_at = null للواجب) بتتحسب «مبدئية/معلّقة» ومش داخلة في الإحصائيات.
// ============================================================

/** أقل نسبة معتمدة بتعتبر الطالب محتاج متابعة (في تقرير الكورس/الواجب) */
export const FOLLOW_UP_PERCENT = 50;

/* ------------------------------ أنواع عامة ------------------------------ */

export type ReportStudent = {
  student_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  guardian_phone: string | null;
  enrolled_at: string;
};

export type DistributionBucket = {
  key: string;
  label: string;
  min: number;
  max: number;
  count: number;
};

const GRADE_BUCKETS = [
  { key: "0-49", label: "0 – 49٪", min: 0, max: 49 },
  { key: "50-59", label: "50 – 59٪", min: 50, max: 59 },
  { key: "60-69", label: "60 – 69٪", min: 60, max: 69 },
  { key: "70-79", label: "70 – 79٪", min: 70, max: 79 },
  { key: "80-100", label: "80 – 100٪", min: 80, max: 100 },
] as const;

/* ------------------------------ حسابات رقمية ------------------------------ */

export function toNumber(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function roundTo(value: number, digits = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

export function averageOf(values: number[]): number | null {
  if (values.length === 0) return null;
  return roundTo(values.reduce((sum, v) => sum + v, 0) / values.length, 2);
}

export function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : roundTo((sorted[mid - 1] + sorted[mid]) / 2, 2);
}

export function maxOf(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((m, v) => (v > m ? v : m), values[0]);
}

export function minOf(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((m, v) => (v < m ? v : m), values[0]);
}

/** فهرس شريحة التوزيع: 0–49 / 50–59 / 60–69 / 70–79 / 80–100 */
export function percentBucketIndex(percent: number): number {
  if (percent < 50) return 0;
  if (percent < 60) return 1;
  if (percent < 70) return 2;
  if (percent < 80) return 3;
  return 4;
}

export function buildDistribution(percents: number[]): DistributionBucket[] {
  const counts = [0, 0, 0, 0, 0];
  for (const p of percents) {
    if (!Number.isFinite(p)) continue;
    counts[percentBucketIndex(p)] += 1;
  }
  return GRADE_BUCKETS.map((b, i) => ({
    key: b.key,
    label: b.label,
    min: b.min,
    max: b.max,
    count: counts[i],
  }));
}

export function compareNames(a: string, b: string): number {
  return a.localeCompare(b, "ar");
}

function timeMs(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** ترتيب المنافسة (1، 2، 2، 4...) على الصفوف المرتبة تنازليًا حسب النسبة */
function assignCompetitionRanks<T extends { percent: number | null; rank: number | null }>(
  rows: T[],
): void {
  const eligible = rows
    .filter((r) => r.percent !== null)
    .sort((a, b) => (b.percent as number) - (a.percent as number));
  let lastPercent: number | null = null;
  let lastRank = 0;
  eligible.forEach((row, index) => {
    const p = row.percent as number;
    if (lastPercent === null || p !== lastPercent) {
      lastRank = index + 1;
      lastPercent = p;
    }
    row.rank = lastRank;
  });
}

/* ============================================================
//  1) تقرير الامتحان
// ============================================================ */

export type QuizReportStatus = "not_started" | "in_progress" | "pending_approval" | "released";

export const QUIZ_STATUS_LABELS: Record<QuizReportStatus, string> = {
  not_started: "لم يبدأ",
  in_progress: "بدأ ولم يسلّم",
  pending_approval: "بانتظار الاعتماد",
  released: "معتمد",
};

export function normalizeQuestionType(raw: string | null | undefined): QuestionType {
  return raw === "essay" ? "essay" : raw === "true_false" ? "true_false" : "mcq";
}

export type ReportQuestion = {
  id: string;
  question_text: string;
  question_type: QuestionType | string;
  options?: string[] | null;
  correct_option?: number | string | null;
  points?: number | string | null;
  position?: number | null;
};

export type ReportQuizAttempt = {
  id?: string | null;
  quiz_id?: string | null;
  student_id: string;
  answers?: Record<string, number | string> | null;
  essay_scores?: Record<string, number> | null;
  results_released?: boolean | null;
  score?: number | string | null;
  max_score?: number | string | null;
  percent?: number | string | null;
  passed?: boolean | null;
  created_at?: string | null;
  started_at?: string | null;
  submitted_at?: string | null;
  attempt_number?: number | null;
  released_at?: string | null;
};

export type QuizReportInput = {
  quiz: { pass_percent: number | string; max_attempts?: number | null };
  questions: ReportQuestion[];
  students: ReportStudent[];
  attempts: ReportQuizAttempt[];
};

export type QuizStudentReportRow = {
  student: ReportStudent;
  status: QuizReportStatus;
  statusLabel: string;
  /** عدد المحاولات المُسلّمة */
  attemptsCount: number;
  /** عدد المحاولات اللي بدأت ولسه متسلّمتش */
  inProgressCount: number;
  /** آخر محاولة مُسلّمة (أو null لو الطالب مدخلش الامتحان أصلًا) */
  effectiveAttempt: ReportQuizAttempt | null;
  attemptNumber: number | null;
  submittedAt: string | null;
  releasedAt: string | null;
  /** الدرجة الرسمية المعتمدة فقط */
  score: number | null;
  maxScore: number | null;
  percent: number | null;
  passed: boolean | null;
  /** قيم مبدئية (غير معتمدة) للمحاولة المعلّقة — للعرض بعلامة «مبدئي» فقط */
  tentativeScore: number | null;
  tentativeMaxScore: number | null;
  tentativePercent: number | null;
  rank: number | null;
  needsFollowUp: boolean;
  followUpReasons: string[];
};

export type QuizReportSummary = {
  totalStudents: number;
  notStartedCount: number;
  inProgressCount: number;
  /** طلبة عندهم محاولة مُسلّمة (معتمدة + معلّقة) */
  submittedCount: number;
  /** نتائج معتمدة (results_released = true) */
  releasedCount: number;
  /** طلبة آخر محاولة مُسلّمة عندهم لسه بانتظار الاعتماد */
  pendingCount: number;
  passedCount: number;
  failedCount: number;
  avgPercent: number | null;
  medianPercent: number | null;
  highestPercent: number | null;
  lowestPercent: number | null;
  passRate: number | null;
  participationRate: number;
  distribution: DistributionBucket[];
  /** فيه نتائج مُسلّمة لسه مش معتمدة → التقرير يتحسب «مبدئي/مسودة» */
  isDraft: boolean;
};

export type QuestionAnalysisRow = {
  questionId: string;
  index: number;
  questionText: string;
  questionType: QuestionType;
  points: number;
  options: string[];
  correctOption: number | null;
  correctOptionText: string | null;
  optionCounts: number[];
  /** عدد المحاولات المُسلّمة اللي اتحسبت في التحليل */
  submittedCount: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  /** للمقالي: عدد الإجابات اللي اتصححت */
  gradedCount: number;
  avgEarned: number | null;
  successRate: number | null;
  needsAttention: boolean;
};

export type QuizReport = {
  rows: QuizStudentReportRow[];
  summary: QuizReportSummary;
  questions: QuestionAnalysisRow[];
  passPercent: number;
  totalPoints: number;
  isDraft: boolean;
};

/**
 * هل المحاولة مُسلّمة؟
 * - المحاولات الجارية (بعد patch_full_platform) بيكون submitted_at = null.
 * - لو العمود مش موجود أصلًا (undefined — قاعدة بيانات قديمة) بنعتبرها مُسلّمة،
 *   لأن النظام القديم كان بيسجّل المحاولة وقت التسليم.
 */
export function isAttemptSubmitted(attempt: ReportQuizAttempt): boolean {
  return attempt.submitted_at !== null;
}

function attemptTimeMs(a: ReportQuizAttempt): number {
  return timeMs(a.submitted_at ?? a.created_at ?? a.started_at ?? null);
}

function compareAttemptsLatestFirst(a: ReportQuizAttempt, b: ReportQuizAttempt): number {
  const diff = attemptTimeMs(b) - attemptTimeMs(a);
  if (diff !== 0) return diff;
  const numDiff = (toNumber(b.attempt_number) || 0) - (toNumber(a.attempt_number) || 0);
  if (numDiff !== 0) return numDiff;
  return String(b.id ?? "").localeCompare(String(a.id ?? ""));
}

/** آخر محاولة مُسلّمة للطالب (لو فيه أكتر من محاولة) */
export function pickEffectiveQuizAttempt(attempts: ReportQuizAttempt[]): ReportQuizAttempt | null {
  const submitted = attempts.filter(isAttemptSubmitted);
  if (submitted.length === 0) return null;
  return [...submitted].sort(compareAttemptsLatestFirst)[0] ?? null;
}

function attemptScore(a: ReportQuizAttempt): { score: number; maxScore: number; percent: number } {
  const maxScore = Math.max(0, toNumber(a.max_score));
  const score = Math.max(0, toNumber(a.score));
  const stored = clampPercent(toNumber(a.percent));
  const percent = maxScore > 0 ? clampPercent((score / maxScore) * 100) : stored;
  return { score: roundTo(score, 2), maxScore: roundTo(maxScore, 2), percent: roundTo(percent, 2) };
}

function selectedOption(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "string" && /^\s*-?\d+\s*$/.test(raw)) return Number(raw);
  return null;
}

/** يحلل كل سؤال على المحاولات الفعّالة (آخر محاولة مُسلّمة لكل طالب) */
export function analyzeQuizQuestions(
  questions: ReportQuestion[],
  effectiveAttempts: ReportQuizAttempt[],
): QuestionAnalysisRow[] {
  const sorted = questions
    .map((q, i) => ({ q, i }))
    .sort((a, b) => toNumber(a.q.position) - toNumber(b.q.position) || a.i - b.i)
    .map((x) => x.q);

  return sorted.map((q, index) => {
    const type = normalizeQuestionType(q.question_type);
    const points = Math.max(0, toNumber(q.points));
    const rawOptions = Array.isArray(q.options) ? q.options.map((o) => String(o)) : [];
    const options = type === "true_false" && rawOptions.length < 2 ? ["صح", "خطأ"] : rawOptions;
    const correct = type === "essay" ? -1 : Math.trunc(toNumber(q.correct_option));
    const optionCounts = options.map(() => 0);
    const base = effectiveAttempts.length;

    let answered = 0;
    let correctCount = 0;
    let graded = 0;
    let essaySum = 0;

    for (const a of effectiveAttempts) {
      const raw = a.answers ? a.answers[q.id] : undefined;
      if (type === "essay") {
        if (typeof raw === "string" && raw.trim().length > 0) answered += 1;
        const rawScore = a.essay_scores ? a.essay_scores[q.id] : undefined;
        if (rawScore !== undefined && rawScore !== null && Number.isFinite(Number(rawScore))) {
          graded += 1;
          essaySum += Math.min(points, Math.max(0, Number(rawScore)));
        }
      } else {
        const sel = selectedOption(raw);
        if (sel !== null) {
          answered += 1;
          if (sel >= 0 && sel < optionCounts.length) optionCounts[sel] += 1;
          if (sel === correct) correctCount += 1;
        }
      }
    }

    const blankCount = Math.max(0, base - answered);
    const wrongCount = type === "essay" ? 0 : Math.max(0, answered - correctCount);

    let avgEarned: number | null = null;
    let successRate: number | null = null;
    if (type === "essay") {
      avgEarned = graded > 0 ? roundTo(essaySum / graded, 2) : null;
      if (graded > 0)
        successRate =
          points > 0 ? roundTo(clampPercent(((avgEarned ?? 0) / points) * 100), 1) : 100;
    } else {
      avgEarned = base > 0 ? roundTo((correctCount * points) / base, 2) : null;
      successRate = base > 0 ? roundTo(clampPercent((correctCount / base) * 100), 1) : null;
    }

    const correctOptionText =
      type === "essay" ? null : correct >= 0 && correct < options.length ? options[correct] : null;

    return {
      questionId: q.id,
      index: index + 1,
      questionText: q.question_text,
      questionType: type,
      points,
      options,
      correctOption: type === "essay" ? null : correct,
      correctOptionText,
      optionCounts,
      submittedCount: base,
      answeredCount: answered,
      correctCount,
      wrongCount,
      blankCount,
      gradedCount: graded,
      avgEarned,
      successRate,
      needsAttention: successRate !== null && successRate < FOLLOW_UP_PERCENT,
    };
  });
}

export function buildQuizReport(input: QuizReportInput): QuizReport {
  const passPercent = clampPercent(toNumber(input.quiz.pass_percent));
  const questions = [...input.questions];
  const totalPoints = roundTo(
    questions.reduce((sum, q) => sum + Math.max(0, toNumber(q.points)), 0),
    2,
  );

  const attemptsByStudent = new Map<string, ReportQuizAttempt[]>();
  for (const a of input.attempts) {
    const list = attemptsByStudent.get(a.student_id);
    if (list) list.push(a);
    else attemptsByStudent.set(a.student_id, [a]);
  }

  // لو فيه تكرار في enrollments لنفس الطالب، منعرضه مرة واحدة (أول تسجيل)
  const seen = new Set<string>();
  const students: ReportStudent[] = [];
  for (const s of input.students) {
    if (seen.has(s.student_id)) continue;
    seen.add(s.student_id);
    students.push(s);
  }

  const rows: QuizStudentReportRow[] = students.map((student) => {
    const attempts = attemptsByStudent.get(student.student_id) ?? [];
    const submitted = attempts.filter(isAttemptSubmitted);
    const effective = pickEffectiveQuizAttempt(attempts);
    const inProgressCount = attempts.length - submitted.length;

    let status: QuizReportStatus;
    if (attempts.length === 0) status = "not_started";
    else if (!effective) status = "in_progress";
    else status = effective.results_released === true ? "released" : "pending_approval";

    const attemptNumber =
      effective && effective.attempt_number !== undefined && effective.attempt_number !== null
        ? Math.max(1, Math.trunc(toNumber(effective.attempt_number)))
        : effective
          ? 1
          : null;

    let score: number | null = null;
    let maxScore: number | null = null;
    let percent: number | null = null;
    let passed: boolean | null = null;
    let tentativeScore: number | null = null;
    let tentativeMaxScore: number | null = null;
    let tentativePercent: number | null = null;

    if (effective && status === "released") {
      const nums = attemptScore(effective);
      score = nums.score;
      maxScore = nums.maxScore;
      percent = nums.percent;
      passed = typeof effective.passed === "boolean" ? effective.passed : percent >= passPercent;
    } else if (effective && status === "pending_approval") {
      const nums = attemptScore(effective);
      tentativeScore = nums.score;
      tentativeMaxScore = nums.maxScore;
      tentativePercent = nums.percent;
    }

    const followUpReasons: string[] = [];
    if (status === "not_started") followUpReasons.push("لم يبدأ الامتحان");
    else if (status === "in_progress") followUpReasons.push("بدأ الامتحان ولم يسلّمه");
    else if (status === "pending_approval") followUpReasons.push("النتيجة بانتظار اعتمادك");
    else if (passed === false) followUpReasons.push("راسب — يحتاج متابعة");

    return {
      student,
      status,
      statusLabel: QUIZ_STATUS_LABELS[status],
      attemptsCount: submitted.length,
      inProgressCount,
      effectiveAttempt: effective,
      attemptNumber,
      submittedAt: effective ? (effective.submitted_at ?? effective.created_at ?? null) : null,
      releasedAt: status === "released" ? (effective?.released_at ?? null) : null,
      score,
      maxScore,
      percent,
      passed,
      tentativeScore,
      tentativeMaxScore,
      tentativePercent,
      rank: null,
      needsFollowUp: followUpReasons.length > 0,
      followUpReasons,
    };
  });

  assignCompetitionRanks(rows);

  const statusOrder: Record<QuizReportStatus, number> = {
    released: 0,
    pending_approval: 1,
    in_progress: 2,
    not_started: 3,
  };
  rows.sort((a, b) => {
    const s = statusOrder[a.status] - statusOrder[b.status];
    if (s !== 0) return s;
    if (a.status === "released") {
      const p = (b.percent ?? -1) - (a.percent ?? -1);
      if (p !== 0) return p;
    }
    if (a.status === "pending_approval") {
      const p = (b.tentativePercent ?? -1) - (a.tentativePercent ?? -1);
      if (p !== 0) return p;
    }
    return compareNames(a.student.full_name, b.student.full_name);
  });

  const releasedRows = rows.filter((r) => r.status === "released" && r.percent !== null);
  const releasedPercents = releasedRows.map((r) => r.percent as number);
  const pendingRows = rows.filter((r) => r.status === "pending_approval");
  const notStartedCount = rows.filter((r) => r.status === "not_started").length;
  const inProgressCount = rows.filter((r) => r.status === "in_progress").length;
  const passedCount = releasedRows.filter((r) => r.passed === true).length;
  const failedCount = releasedRows.filter((r) => r.passed === false).length;
  const submittedCount = releasedRows.length + pendingRows.length;
  const totalStudents = rows.length;

  const summary: QuizReportSummary = {
    totalStudents,
    notStartedCount,
    inProgressCount,
    submittedCount,
    releasedCount: releasedRows.length,
    pendingCount: pendingRows.length,
    passedCount,
    failedCount,
    avgPercent: averageOf(releasedPercents),
    medianPercent: medianOf(releasedPercents),
    highestPercent: maxOf(releasedPercents),
    lowestPercent: minOf(releasedPercents),
    passRate:
      releasedRows.length > 0 ? roundTo((passedCount / releasedRows.length) * 100, 2) : null,
    participationRate: totalStudents > 0 ? roundTo((submittedCount / totalStudents) * 100, 2) : 0,
    distribution: buildDistribution(releasedPercents),
    isDraft: pendingRows.length > 0,
  };

  const effectiveAttempts = rows
    .map((r) => r.effectiveAttempt)
    .filter((a): a is ReportQuizAttempt => a !== null);

  return {
    rows,
    summary,
    questions: analyzeQuizQuestions(questions, effectiveAttempts),
    passPercent,
    totalPoints,
    isDraft: summary.isDraft,
  };
}

/* ============================================================
//  2) تقرير الواجب
// ============================================================ */

export type AssignmentReportStatus = "not_submitted" | "pending_grading" | "graded";

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentReportStatus, string> = {
  not_submitted: "لم يسلّم",
  pending_grading: "قيد التصحيح",
  graded: "معتمد",
};

export type ReportAssignmentSubmission = {
  id?: string | null;
  assignment_id?: string | null;
  student_id: string;
  submitted_at?: string | null;
  grade?: number | string | null;
  feedback?: string | null;
  reviewed_at?: string | null;
};

export type AssignmentReportInput = {
  assignment: { max_grade: number | string; due_at?: string | null };
  students: ReportStudent[];
  submissions: ReportAssignmentSubmission[];
  /** الوقت الحالي (ISO) — لتحديد إذا كان موعد التسليم عدّى ولا لسه */
  now?: string | null;
};

export type AssignmentStudentReportRow = {
  student: ReportStudent;
  status: AssignmentReportStatus;
  statusLabel: string;
  submittedAt: string | null;
  isLate: boolean;
  /** الدرجة المعتمدة (بعد تصحيح المدرس) فقط */
  grade: number | null;
  maxGrade: number;
  percent: number | null;
  feedback: string | null;
  reviewedAt: string | null;
  rank: number | null;
  needsFollowUp: boolean;
  followUpReasons: string[];
};

export type AssignmentReportSummary = {
  totalStudents: number;
  submittedCount: number;
  notSubmittedCount: number;
  gradedCount: number;
  pendingCount: number;
  lateCount: number;
  belowFollowUpCount: number;
  avgPercent: number | null;
  medianPercent: number | null;
  highestPercent: number | null;
  lowestPercent: number | null;
  distribution: DistributionBucket[];
  deadlinePassed: boolean;
  isDraft: boolean;
};

export type AssignmentReport = {
  rows: AssignmentStudentReportRow[];
  summary: AssignmentReportSummary;
  maxGrade: number;
  isDraft: boolean;
};

export function buildAssignmentReport(input: AssignmentReportInput): AssignmentReport {
  const maxGrade = Math.max(0, toNumber(input.assignment.max_grade));
  const dueMs = timeMs(input.assignment.due_at);
  const nowMs = timeMs(input.now);
  const deadlinePassed = dueMs > 0 && nowMs > 0 && nowMs > dueMs;

  const byStudent = new Map<string, ReportAssignmentSubmission>();
  for (const s of input.submissions) {
    const existing = byStudent.get(s.student_id);
    if (!existing || timeMs(s.submitted_at) >= timeMs(existing.submitted_at))
      byStudent.set(s.student_id, s);
  }

  const seen = new Set<string>();
  const students: ReportStudent[] = [];
  for (const s of input.students) {
    if (seen.has(s.student_id)) continue;
    seen.add(s.student_id);
    students.push(s);
  }

  const rows: AssignmentStudentReportRow[] = students.map((student) => {
    const sub = byStudent.get(student.student_id);
    let status: AssignmentReportStatus = "not_submitted";
    if (sub) status = sub.reviewed_at ? "graded" : "pending_grading";

    const submittedAt = sub ? (sub.submitted_at ?? null) : null;
    const submittedMs = timeMs(submittedAt);
    const isLate = dueMs > 0 && submittedMs > 0 && submittedMs > dueMs;

    let grade: number | null = null;
    let percent: number | null = null;
    if (status === "graded" && sub) {
      grade = roundTo(
        Math.max(
          0,
          Math.min(maxGrade > 0 ? maxGrade : Number.POSITIVE_INFINITY, toNumber(sub.grade)),
        ),
        2,
      );
      percent = maxGrade > 0 ? roundTo(clampPercent((grade / maxGrade) * 100), 2) : 0;
    }

    const followUpReasons: string[] = [];
    if (status === "not_submitted") {
      followUpReasons.push(deadlinePassed ? "لم يسلّم الواجب قبل الموعد" : "لم يسلّم الواجب لسه");
    } else if (status === "pending_grading") {
      followUpReasons.push("تسليم بانتظار تصحيحك");
    } else if (percent !== null && percent < FOLLOW_UP_PERCENT) {
      followUpReasons.push(`درجة أقل من ${FOLLOW_UP_PERCENT}٪`);
    }

    return {
      student,
      status,
      statusLabel: ASSIGNMENT_STATUS_LABELS[status],
      submittedAt,
      isLate,
      grade,
      maxGrade,
      percent,
      feedback: sub?.feedback ?? null,
      reviewedAt: sub?.reviewed_at ?? null,
      rank: null,
      needsFollowUp: followUpReasons.length > 0,
      followUpReasons,
    };
  });

  assignCompetitionRanks(rows);

  const statusOrder: Record<AssignmentReportStatus, number> = {
    graded: 0,
    pending_grading: 1,
    not_submitted: 2,
  };
  rows.sort((a, b) => {
    const s = statusOrder[a.status] - statusOrder[b.status];
    if (s !== 0) return s;
    if (a.status === "graded") {
      const p = (b.percent ?? -1) - (a.percent ?? -1);
      if (p !== 0) return p;
    }
    if (a.status === "pending_grading") {
      const t = timeMs(a.submittedAt) - timeMs(b.submittedAt);
      if (t !== 0) return t;
    }
    return compareNames(a.student.full_name, b.student.full_name);
  });

  const gradedRows = rows.filter((r) => r.status === "graded" && r.percent !== null);
  const gradedPercents = gradedRows.map((r) => r.percent as number);
  const submittedRows = rows.filter((r) => r.status !== "not_submitted");
  const pendingCount = rows.filter((r) => r.status === "pending_grading").length;

  const summary: AssignmentReportSummary = {
    totalStudents: rows.length,
    submittedCount: submittedRows.length,
    notSubmittedCount: rows.length - submittedRows.length,
    gradedCount: gradedRows.length,
    pendingCount,
    lateCount: submittedRows.filter((r) => r.isLate).length,
    belowFollowUpCount: gradedRows.filter((r) => (r.percent ?? 0) < FOLLOW_UP_PERCENT).length,
    avgPercent: averageOf(gradedPercents),
    medianPercent: medianOf(gradedPercents),
    highestPercent: maxOf(gradedPercents),
    lowestPercent: minOf(gradedPercents),
    distribution: buildDistribution(gradedPercents),
    deadlinePassed,
    isDraft: pendingCount > 0,
  };

  return { rows, summary, maxGrade: roundTo(maxGrade, 2), isDraft: summary.isDraft };
}

/* ============================================================
//  3) تقرير الكورس (مصفوفة كل الطلبة × كل التقييمات المنشورة)
// ============================================================ */

export type CourseReportQuiz = {
  id: string;
  title: string;
  pass_percent: number | string;
  max_attempts?: number | null;
};

export type CourseReportAssignment = {
  id: string;
  title: string;
  max_grade: number | string;
  due_at?: string | null;
};

export type CourseReportInput = {
  students: ReportStudent[];
  quizzes: CourseReportQuiz[];
  assignments: CourseReportAssignment[];
  quizAttempts: ReportQuizAttempt[];
  submissions: ReportAssignmentSubmission[];
  now?: string | null;
};

export type CourseCellStatus =
  "not_started" | "in_progress" | "not_submitted" | "pending" | "passed" | "failed" | "graded";

export type CourseMatrixCell = {
  kind: "quiz" | "assignment";
  status: CourseCellStatus;
  /** النسبة المعتمدة فقط (null لو مفيش نتيجة معتمدة) */
  percent: number | null;
  /** نسبة مبدئية لمحاولة امتحان بانتظار الاعتماد */
  tentativePercent: number | null;
  /** نص قصير للحالات غير المعتمدة */
  label: string;
  /** إيضاح إضافي (tooltip) */
  detail: string;
};

export type CourseMatrixRow = {
  student: ReportStudent;
  quizCells: CourseMatrixCell[];
  assignmentCells: CourseMatrixCell[];
  approvedCount: number;
  pendingCount: number;
  missingCount: number;
  failedQuizCount: number;
  approvedAvg: number | null;
  rank: number | null;
  needsFollowUp: boolean;
  followUpReasons: string[];
};

export type CourseReportSummary = {
  totalStudents: number;
  onTrackCount: number;
  followUpCount: number;
  noApprovedCount: number;
  pendingCount: number;
  missingCount: number;
  classAvg: number | null;
  quizAverages: Array<number | null>;
  quizApprovedCounts: number[];
  quizPendingCounts: number[];
  quizMissingCounts: number[];
  assignmentAverages: Array<number | null>;
  assignmentApprovedCounts: number[];
  assignmentPendingCounts: number[];
  assignmentMissingCounts: number[];
  isDraft: boolean;
};

export type CourseReport = {
  rows: CourseMatrixRow[];
  summary: CourseReportSummary;
  isDraft: boolean;
};

function quizCellFromRow(row: QuizStudentReportRow): CourseMatrixCell {
  switch (row.status) {
    case "not_started":
      return {
        kind: "quiz",
        status: "not_started",
        percent: null,
        tentativePercent: null,
        label: "لم يبدأ",
        detail: "لم يبدأ الامتحان",
      };
    case "in_progress":
      return {
        kind: "quiz",
        status: "in_progress",
        percent: null,
        tentativePercent: null,
        label: "لم يسلّم",
        detail: "بدأ الامتحان ولم يسلّمه",
      };
    case "pending_approval":
      return {
        kind: "quiz",
        status: "pending",
        percent: null,
        tentativePercent: row.tentativePercent,
        label: "بانتظار الاعتماد",
        detail:
          row.tentativePercent !== null
            ? `بانتظار الاعتماد — النسبة المبدئية ${row.tentativePercent}%`
            : "بانتظار الاعتماد",
      };
    case "released":
    default:
      return {
        kind: "quiz",
        status: row.passed ? "passed" : "failed",
        percent: row.percent,
        tentativePercent: null,
        label: "",
        detail: row.passed ? "معتمد — ناجح" : "معتمد — راسب",
      };
  }
}

function assignmentCellFromRow(row: AssignmentStudentReportRow): CourseMatrixCell {
  switch (row.status) {
    case "not_submitted":
      return {
        kind: "assignment",
        status: "not_submitted",
        percent: null,
        tentativePercent: null,
        label: "لم يسلّم",
        detail: "لم يسلّم الواجب",
      };
    case "pending_grading":
      return {
        kind: "assignment",
        status: "pending",
        percent: null,
        tentativePercent: null,
        label: "قيد التصحيح",
        detail: "التسليم بانتظار التصحيح",
      };
    case "graded":
    default:
      return {
        kind: "assignment",
        status: "graded",
        percent: row.percent,
        tentativePercent: null,
        label: "",
        detail: row.isLate ? "معتمد — تسليم متأخر" : "معتمد",
      };
  }
}

/** نص الخلية للـ CSV */
export function courseCellCsvValue(cell: CourseMatrixCell): string {
  if (cell.kind === "quiz" && cell.status === "pending" && cell.tentativePercent !== null) {
    return `${cell.label} (${cell.tentativePercent}% مبدئي)`;
  }
  if (cell.percent !== null) return `${cell.percent}%`;
  return cell.label;
}

export function buildCourseReport(input: CourseReportInput): CourseReport {
  const quizzes = input.quizzes;
  const assignments = input.assignments;

  const quizReports = quizzes.map((q) =>
    buildQuizReport({
      quiz: { pass_percent: q.pass_percent, max_attempts: q.max_attempts },
      questions: [],
      students: input.students,
      attempts: input.quizAttempts.filter((a) => a.quiz_id === q.id),
    }),
  );
  const assignmentReports = assignments.map((a) =>
    buildAssignmentReport({
      assignment: { max_grade: a.max_grade, due_at: a.due_at },
      students: input.students,
      submissions: input.submissions.filter((s) => s.assignment_id === a.id),
      now: input.now,
    }),
  );

  // صفوف الطلبة (مرة واحدة، مرتبة أبجديًا لسهولة البحث في الكشف)
  const seen = new Set<string>();
  const students: ReportStudent[] = [];
  for (const s of input.students) {
    if (seen.has(s.student_id)) continue;
    seen.add(s.student_id);
    students.push(s);
  }
  const orderedStudents = [...students].sort((a, b) => compareNames(a.full_name, b.full_name));

  const quizRowMaps = quizReports.map(
    (rep) => new Map(rep.rows.map((r) => [r.student.student_id, r])),
  );
  const assignmentRowMaps = assignmentReports.map(
    (rep) => new Map(rep.rows.map((r) => [r.student.student_id, r])),
  );

  const rows: CourseMatrixRow[] = orderedStudents.map((student) => {
    const quizCells: CourseMatrixCell[] = quizzes.map((_q, qi) => {
      const row = quizRowMaps[qi].get(student.student_id);
      if (!row) {
        return {
          kind: "quiz",
          status: "not_started",
          percent: null,
          tentativePercent: null,
          label: "لم يبدأ",
          detail: "لم يبدأ الامتحان",
        };
      }
      return quizCellFromRow(row);
    });
    const assignmentCells: CourseMatrixCell[] = assignments.map((_a, ai) => {
      const row = assignmentRowMaps[ai].get(student.student_id);
      if (!row) {
        return {
          kind: "assignment",
          status: "not_submitted",
          percent: null,
          tentativePercent: null,
          label: "لم يسلّم",
          detail: "لم يسلّم الواجب",
        };
      }
      return assignmentCellFromRow(row);
    });

    const approvedPercents: number[] = [];
    let pendingCount = 0;
    let missingCount = 0;
    let failedQuizCount = 0;

    for (const c of quizCells) {
      if (c.percent !== null) approvedPercents.push(c.percent);
      if (c.status === "pending") pendingCount += 1;
      if (c.status === "not_started" || c.status === "in_progress") missingCount += 1;
      if (c.status === "failed") failedQuizCount += 1;
    }
    for (const c of assignmentCells) {
      if (c.percent !== null) approvedPercents.push(c.percent);
      if (c.status === "pending") pendingCount += 1;
      if (c.status === "not_submitted") missingCount += 1;
    }

    const approvedAvg = averageOf(approvedPercents);
    const followUpReasons: string[] = [];
    if (approvedAvg === null) followUpReasons.push("لسه مفيش نتائج معتمدة");
    else if (approvedAvg < FOLLOW_UP_PERCENT)
      followUpReasons.push(`متوسط النتائج المعتمدة أقل من ${FOLLOW_UP_PERCENT}٪`);
    if (failedQuizCount > 0) followUpReasons.push("راسب في امتحان معتمد");

    return {
      student,
      quizCells,
      assignmentCells,
      approvedCount: approvedPercents.length,
      pendingCount,
      missingCount,
      failedQuizCount,
      approvedAvg,
      rank: null,
      needsFollowUp: followUpReasons.length > 0,
      followUpReasons,
    };
  });

  // ترتيب المنافسة حسب المتوسط المعتمد
  const ranked = rows
    .filter((r) => r.approvedAvg !== null)
    .sort((a, b) => (b.approvedAvg as number) - (a.approvedAvg as number));
  let lastAvg: number | null = null;
  let lastRank = 0;
  ranked.forEach((row, index) => {
    const avg = row.approvedAvg as number;
    if (lastAvg === null || avg !== lastAvg) {
      lastRank = index + 1;
      lastAvg = avg;
    }
    row.rank = lastRank;
  });

  const perQuiz = quizReports.map((rep) => rep.summary);
  const perAssignment = assignmentReports.map((rep) => rep.summary);
  const followUpCount = rows.filter((r) => r.needsFollowUp).length;
  const noApprovedCount = rows.filter((r) => r.approvedCount === 0).length;

  const summary: CourseReportSummary = {
    totalStudents: rows.length,
    onTrackCount: rows.length - followUpCount,
    followUpCount,
    noApprovedCount,
    pendingCount:
      perQuiz.reduce((n, s) => n + s.pendingCount, 0) +
      perAssignment.reduce((n, s) => n + s.pendingCount, 0),
    missingCount:
      perQuiz.reduce((n, s) => n + s.notStartedCount + s.inProgressCount, 0) +
      perAssignment.reduce((n, s) => n + s.notSubmittedCount, 0),
    classAvg: averageOf(rows.map((r) => r.approvedAvg).filter((v): v is number => v !== null)),
    quizAverages: perQuiz.map((s) => s.avgPercent),
    quizApprovedCounts: perQuiz.map((s) => s.releasedCount),
    quizPendingCounts: perQuiz.map((s) => s.pendingCount),
    quizMissingCounts: perQuiz.map((s) => s.notStartedCount + s.inProgressCount),
    assignmentAverages: perAssignment.map((s) => s.avgPercent),
    assignmentApprovedCounts: perAssignment.map((s) => s.gradedCount),
    assignmentPendingCounts: perAssignment.map((s) => s.pendingCount),
    assignmentMissingCounts: perAssignment.map((s) => s.notSubmittedCount),
    isDraft:
      perQuiz.some((s) => s.pendingCount > 0) || perAssignment.some((s) => s.pendingCount > 0),
  };

  return { rows, summary, isDraft: summary.isDraft };
}
