import test from "node:test";
import assert from "node:assert/strict";

import {
  FOLLOW_UP_PERCENT,
  analyzeQuizQuestions,
  buildAssignmentReport,
  buildCourseReport,
  buildDistribution,
  buildQuizReport,
  clampPercent,
  courseCellCsvValue,
  isAttemptSubmitted,
  percentBucketIndex,
  pickEffectiveQuizAttempt,
  roundTo,
} from "../web/src/lib/utils/report-utils.ts";
import {
  buildAssignmentReportCsv,
  buildCourseReportCsv,
  buildQuizReportCsv,
  csvDateTime,
  csvEscape,
  csvRow,
} from "../web/src/lib/utils/report-csv.ts";

/* ------------------------------ مساعدات ------------------------------ */

function student(id, name) {
  return {
    student_id: id,
    full_name: name,
    email: `${id}@ufuq.test`,
    phone: `0100000${id.replace(/\D/g, "").padStart(4, "0")}`,
    guardian_phone: null,
    enrolled_at: "2026-10-01T10:00:00Z",
  };
}

function attempt(overrides) {
  return {
    id: `a-${overrides.student_id}-${overrides.attempt_number ?? 1}`,
    quiz_id: "q1",
    student_id: overrides.student_id,
    answers: {},
    essay_scores: {},
    results_released: false,
    score: 0,
    max_score: 10,
    percent: 0,
    passed: false,
    created_at: "2026-12-05T12:00:00Z",
    started_at: "2026-12-05T12:00:00Z",
    submitted_at: "2026-12-05T12:30:00Z",
    attempt_number: 1,
    released_at: null,
    ...overrides,
  };
}

function submission(overrides) {
  return {
    id: `s-${overrides.student_id}`,
    assignment_id: "asg1",
    student_id: overrides.student_id,
    submitted_at: "2026-12-09T12:00:00Z",
    grade: null,
    feedback: null,
    reviewed_at: null,
    ...overrides,
  };
}

const QUIZ_META = { pass_percent: 60, max_attempts: 2 };
const NOW_AFTER_DUE = "2026-12-12T00:00:00Z";
const DUE = "2026-12-10T20:00:00Z";

/* ------------------------------ حسابات عامة ------------------------------ */

test("شرائح التوزيع: الحدود 50/60/70/80 صح والتوزيع بيعد صح", () => {
  assert.equal(percentBucketIndex(0), 0);
  assert.equal(percentBucketIndex(49.99), 0);
  assert.equal(percentBucketIndex(50), 1);
  assert.equal(percentBucketIndex(59.9), 1);
  assert.equal(percentBucketIndex(60), 2);
  assert.equal(percentBucketIndex(69.9), 2);
  assert.equal(percentBucketIndex(70), 3);
  assert.equal(percentBucketIndex(79.9), 3);
  assert.equal(percentBucketIndex(80), 4);
  assert.equal(percentBucketIndex(100), 4);

  const dist = buildDistribution([10, 49, 50, 60, 69, 70, 79, 80, 100]);
  assert.deepEqual(
    dist.map((b) => [b.key, b.count]),
    [
      ["0-49", 2],
      ["50-59", 1],
      ["60-69", 2],
      ["70-79", 2],
      ["80-100", 2],
    ],
  );
  // القيمة غير الرقمية بتتجاهل
  assert.equal(buildDistribution([50, Number.NaN]).reduce((n, b) => n + b.count, 0), 1);
  assert.equal(FOLLOW_UP_PERCENT, 50);
  assert.equal(clampPercent(120), 100);
  assert.equal(clampPercent(-5), 0);
  assert.equal(roundTo(2.345, 2), 2.35);
});

/* ------------------------------ تقرير الامتحان ------------------------------ */

test("تقرير الامتحان: الحالات، آخر محاولة مُسلّمة، الترتيب، والتقدير المبدئي", () => {
  const students = [
    student("s1", "أحمد"),
    student("s2", "باسم"),
    student("s3", "تامر"),
    student("s4", "حسن"),
    student("s5", "خالد"),
    student("s6", "سلمى"),
  ];
  const attempts = [
    // s1: معتمد ناجح
    attempt({ student_id: "s1", score: 9, max_score: 10, percent: 90, passed: true, results_released: true, released_at: "2026-12-06T10:00:00Z", submitted_at: "2026-12-05T12:00:00Z" }),
    // s2: معتمد راسب
    attempt({ student_id: "s2", score: 4, max_score: 10, percent: 40, passed: false, results_released: true, released_at: "2026-12-06T10:00:00Z", submitted_at: "2026-12-05T13:00:00Z" }),
    // s3: مُسلّمة بس لسه بانتظار الاعتماد
    attempt({ student_id: "s3", score: 7.5, max_score: 10, percent: 75, passed: true, results_released: false, submitted_at: "2026-12-05T14:00:00Z" }),
    // s4: بدأ ولم يسلّم (submitted_at = null)
    attempt({ student_id: "s4", submitted_at: null, started_at: "2026-12-05T15:00:00Z", results_released: false }),
    // s6: محاولتين مُسلّمتين — الأحدث (المحاولة 2) هي المحتسبة
    attempt({ student_id: "s6", attempt_number: 1, score: 3, max_score: 10, percent: 30, passed: false, results_released: true, submitted_at: "2026-12-05T11:00:00Z" }),
    attempt({ student_id: "s6", attempt_number: 2, score: 8, max_score: 10, percent: 80, passed: true, results_released: true, released_at: "2026-12-07T10:00:00Z", submitted_at: "2026-12-06T11:00:00Z" }),
    // محاولة جارية إضافية لـ s6 بعد آخر محاولة مُسلّمة — المفروض متأثرش على المحتسبة
    attempt({ student_id: "s6", attempt_number: 3, submitted_at: null }),
  ];

  const report = buildQuizReport({ quiz: QUIZ_META, questions: [], students, attempts });
  const byId = new Map(report.rows.map((r) => [r.student.student_id, r]));

  // الترتيب: المعتمدون (90، 80، 40) ثم بانتظار الاعتماد ثم بدأ ولم يسلّم ثم لم يبدأ
  assert.deepEqual(
    report.rows.map((r) => r.student.student_id),
    ["s1", "s6", "s2", "s3", "s4", "s5"],
  );

  assert.equal(byId.get("s1").status, "released");
  assert.equal(byId.get("s1").rank, 1);
  assert.equal(byId.get("s1").needsFollowUp, false);
  assert.deepEqual(byId.get("s1").followUpReasons, []);

  assert.equal(byId.get("s6").status, "released");
  assert.equal(byId.get("s6").attemptNumber, 2);
  assert.equal(byId.get("s6").attemptsCount, 2);
  assert.equal(byId.get("s6").inProgressCount, 1);
  assert.equal(byId.get("s6").percent, 80);
  assert.equal(byId.get("s6").score, 8);
  assert.equal(byId.get("s6").rank, 2);
  assert.equal(byId.get("s6").needsFollowUp, false);

  assert.equal(byId.get("s2").status, "released");
  assert.equal(byId.get("s2").passed, false);
  assert.equal(byId.get("s2").rank, 3);
  assert.equal(byId.get("s2").needsFollowUp, true);
  assert.match(byId.get("s2").followUpReasons[0], /راسب/);

  // المعلّق: نسبة مبدئية بس، من غير درجة/ترتيب، ومش داخل في الإحصائيات
  assert.equal(byId.get("s3").status, "pending_approval");
  assert.equal(byId.get("s3").percent, null);
  assert.equal(byId.get("s3").score, null);
  assert.equal(byId.get("s3").passed, null);
  assert.equal(byId.get("s3").tentativePercent, 75);
  assert.equal(byId.get("s3").tentativeScore, 7.5);
  assert.equal(byId.get("s3").rank, null);
  assert.equal(byId.get("s3").needsFollowUp, true);
  assert.match(byId.get("s3").followUpReasons[0], /بانتظار اعتمادك/);

  assert.equal(byId.get("s4").status, "in_progress");
  assert.equal(byId.get("s4").attemptsCount, 0);
  assert.equal(byId.get("s4").inProgressCount, 1);
  assert.match(byId.get("s4").followUpReasons[0], /ولم يسلّمه/);

  assert.equal(byId.get("s5").status, "not_started");
  assert.equal(byId.get("s5").attemptsCount, 0);
  assert.equal(byId.get("s5").needsFollowUp, true);
  assert.match(byId.get("s5").followUpReasons[0], /لم يبدأ/);

  // الملخص: الإحصائيات على المعتمدين فقط (90، 80، 40)
  const s = report.summary;
  assert.equal(s.totalStudents, 6);
  assert.equal(s.releasedCount, 3);
  assert.equal(s.pendingCount, 1);
  assert.equal(s.notStartedCount, 1);
  assert.equal(s.inProgressCount, 1);
  assert.equal(s.submittedCount, 4);
  assert.equal(s.passedCount, 2);
  assert.equal(s.failedCount, 1);
  assert.equal(s.avgPercent, 70);
  assert.equal(s.medianPercent, 80);
  assert.equal(s.highestPercent, 90);
  assert.equal(s.lowestPercent, 40);
  assert.equal(s.passRate, 66.67);
  assert.equal(s.participationRate, 66.67);
  assert.deepEqual(
    s.distribution.map((b) => b.count),
    [1, 0, 0, 0, 2],
  );
  assert.equal(report.isDraft, true);
  assert.equal(s.isDraft, true);
});

test("تقرير الامتحان: من غير نتائج معلّقة مفيش مسودة، والقيم القديمة (submitted_at غير موجودة) تُعتبر مُسلّمة", () => {
  const students = [student("s1", "أحمد"), student("s2", "باسم")];
  const legacy = attempt({ student_id: "s1", score: 8, max_score: 10, percent: 80, passed: true, results_released: true });
  delete legacy.submitted_at; // قاعدة بيانات قديمة مفيهاش العمود
  assert.equal(isAttemptSubmitted(legacy), true);

  const report = buildQuizReport({
    quiz: QUIZ_META,
    questions: [],
    students,
    attempts: [legacy, attempt({ student_id: "s2", submitted_at: null })],
  });
  assert.equal(report.rows.find((r) => r.student.student_id === "s1").status, "released");
  assert.equal(report.rows.find((r) => r.student.student_id === "s2").status, "in_progress");
  assert.equal(report.summary.isDraft, false);
  assert.equal(report.isDraft, false);
  assert.equal(report.summary.avgPercent, 80);
});

test("تقرير الامتحان: اختيار آخر محاولة مُسلّمة (بالوقت ثم رقم المحاولة) وترتيب المنافسة عند التساوي", () => {
  // نفس الوقت → الأعلى في رقم المحاولة
  const a1 = attempt({ student_id: "s1", attempt_number: 1, submitted_at: "2026-12-05T12:00:00Z", percent: 50, id: "a1" });
  const a2 = attempt({ student_id: "s1", attempt_number: 2, submitted_at: "2026-12-05T12:00:00Z", percent: 70, id: "a2" });
  const inProgress = attempt({ student_id: "s1", attempt_number: 3, submitted_at: null, percent: 100, id: "a3" });
  assert.equal(pickEffectiveQuizAttempt([a1, inProgress, a2]).id, "a2");
  assert.equal(pickEffectiveQuizAttempt([inProgress]), null);

  // الأحدث وقتًا بيفوز حتى لو رقم المحاولة أقل
  const earlierNewerNumber = attempt({ student_id: "s1", attempt_number: 3, submitted_at: "2026-12-05T11:00:00Z", percent: 90, id: "old-high" });
  const laterLowerNumber = attempt({ student_id: "s1", attempt_number: 2, submitted_at: "2026-12-05T13:00:00Z", percent: 60, id: "new-low" });
  assert.equal(pickEffectiveQuizAttempt([earlierNewerNumber, laterLowerNumber]).id, "new-low");

  // ترتيب المنافسة: 80، 80، 70 → 1، 1، 3 — والمتساويان مرتبين بالاسم
  const students = [student("s1", "باسم"), student("s2", "أحمد"), student("s3", "تامر"), student("s4", "حسن")];
  const report = buildQuizReport({
    quiz: QUIZ_META,
    questions: [],
    students,
    attempts: [
      attempt({ student_id: "s1", score: 8, max_score: 10, percent: 80, passed: true, results_released: true, submitted_at: "2026-12-05T10:00:00Z" }),
      attempt({ student_id: "s2", score: 8, max_score: 10, percent: 80, passed: true, results_released: true, submitted_at: "2026-12-05T11:00:00Z" }),
      attempt({ student_id: "s3", score: 7, max_score: 10, percent: 70, passed: true, results_released: true, submitted_at: "2026-12-05T12:00:00Z" }),
      attempt({ student_id: "s4", score: 6, max_score: 10, percent: 60, passed: false, results_released: true, submitted_at: "2026-12-05T13:00:00Z" }),
    ],
  });
  const ranks = Object.fromEntries(report.rows.map((r) => [r.student.full_name, r.rank]));
  assert.equal(ranks["أحمد"], 1);
  assert.equal(ranks["باسم"], 1);
  assert.equal(ranks["تامر"], 3);
  assert.equal(ranks["حسن"], 4);
  // المتساويان في النسبة: الترتيب أبجدي عربي (أحمد قبل باسم)
  assert.equal(report.rows[0].student.full_name, "أحمد");
  assert.equal(report.rows[1].student.full_name, "باسم");
  // passed false محسوب من النسبة لو العمود مش موجود
  assert.equal(report.rows.find((r) => r.student.full_name === "حسن").passed, false);
});

test("تحليل الأسئلة: اختيار من متعدد + صح/خطأ + مقالي (بما فيهم المحاولات المعلّقة)", () => {
  const questions = [
    { id: "q1", question_text: "سؤال اختيار", question_type: "mcq", options: ["أ", "ب", "ج", "د"], correct_option: 0, points: 5, position: 1 },
    { id: "q2", question_text: "سؤال صح/خطأ", question_type: "true_false", options: ["صح", "خطأ"], correct_option: 0, points: 3, position: 2 },
    { id: "q3", question_text: "سؤال مقالي", question_type: "essay", options: [], correct_option: 0, points: 10, position: 3 },
  ];
  const attempts = [
    attempt({ student_id: "s1", answers: { q1: 0, q2: 1, q3: "إجابة أولى" }, essay_scores: { q3: 7 } }),
    attempt({ student_id: "s2", answers: { q1: 1, q3: "" }, essay_scores: {} }),
    attempt({ student_id: "s3", answers: { q1: "0", q2: 0, q3: "إجابة تالتة" }, essay_scores: { q3: 9 } }),
  ];

  const rows = analyzeQuizQuestions(questions, attempts);
  const q1 = rows[0];
  assert.equal(q1.index, 1);
  assert.equal(q1.correctOption, 0);
  assert.equal(q1.correctOptionText, "أ");
  assert.equal(q1.answeredCount, 3);
  assert.equal(q1.correctCount, 2);
  assert.equal(q1.wrongCount, 1);
  assert.equal(q1.blankCount, 0);
  assert.deepEqual(q1.optionCounts, [2, 1, 0, 0]);
  assert.equal(q1.avgEarned, 3.33);
  assert.equal(q1.successRate, 66.7);
  assert.equal(q1.needsAttention, false);

  const q2 = rows[1];
  assert.equal(q2.answeredCount, 2);
  assert.equal(q2.correctCount, 1);
  assert.equal(q2.wrongCount, 1);
  assert.equal(q2.blankCount, 1);
  assert.equal(q2.avgEarned, 1);
  assert.equal(q2.successRate, 33.3);
  assert.equal(q2.needsAttention, true);

  const q3 = rows[2];
  assert.equal(q3.questionType, "essay");
  assert.equal(q3.correctOption, null);
  assert.equal(q3.correctOptionText, null);
  assert.equal(q3.answeredCount, 2);
  assert.equal(q3.blankCount, 1);
  assert.equal(q3.gradedCount, 2);
  assert.equal(q3.wrongCount, 0);
  assert.equal(q3.avgEarned, 8);
  assert.equal(q3.successRate, 80);
  assert.equal(q3.needsAttention, false);

  // نفس التحليل جوه تقرير الامتحان: المحاولة المعلّقة داخلة في تحليل الأسئلة بس مش في الإحصائيات
  const report = buildQuizReport({
    quiz: { pass_percent: 60 },
    questions,
    students: [student("s1", "أحمد"), student("s2", "باسم")],
    attempts: [
      attempt({ student_id: "s1", answers: { q1: 0, q2: 0, q3: "حل" }, essay_scores: { q3: 10 }, score: 18, max_score: 18, percent: 100, passed: true, results_released: true }),
      attempt({ student_id: "s2", answers: { q1: 1, q2: 0, q3: "حل" }, essay_scores: { q3: 5 }, score: 8, max_score: 18, percent: 44.44, passed: false, results_released: false }),
    ],
  });
  assert.equal(report.questions[0].submittedCount, 2);
  assert.equal(report.questions[0].correctCount, 1);
  assert.equal(report.questions[0].wrongCount, 1);
  assert.equal(report.questions[2].gradedCount, 2);
  assert.equal(report.questions[2].avgEarned, 7.5);
  assert.equal(report.summary.releasedCount, 1);
  assert.equal(report.summary.avgPercent, 100);
  assert.equal(report.isDraft, true);
});

/* ------------------------------ تقرير الواجب ------------------------------ */

test("تقرير الواجب: الحالات، المتأخر، حد المتابعة 50%، والملخص", () => {
  const students = [
    student("s1", "أحمد"),
    student("s2", "باسم"),
    student("s3", "تامر"),
    student("s4", "حسن"),
    student("s5", "خالد"),
  ];
  const submissions = [
    submission({ student_id: "s1", submitted_at: "2026-12-09T10:00:00Z", grade: 18, feedback: "ممتاز", reviewed_at: "2026-12-09T15:00:00Z" }),
    submission({ student_id: "s2", submitted_at: "2026-12-11T10:00:00Z", grade: 8, reviewed_at: "2026-12-11T15:00:00Z" }), // متأخر
    submission({ student_id: "s3", submitted_at: "2026-12-08T10:00:00Z", grade: null, reviewed_at: null }), // قيد التصحيح
    submission({ student_id: "s5", submitted_at: "2026-12-09T11:00:00Z", grade: 10, reviewed_at: "2026-12-09T16:00:00Z" }), // 50% بالظبط
  ];

  const report = buildAssignmentReport({
    assignment: { max_grade: 20, due_at: DUE },
    students,
    submissions,
    now: NOW_AFTER_DUE,
  });
  const byId = new Map(report.rows.map((r) => [r.student.student_id, r]));

  // الترتيب: المعتمدون (18، 10، 8) ثم قيد التصحيح ثم لم يسلّم
  assert.deepEqual(
    report.rows.map((r) => r.student.student_id),
    ["s1", "s5", "s2", "s3", "s4"],
  );

  assert.equal(byId.get("s1").status, "graded");
  assert.equal(byId.get("s1").percent, 90);
  assert.equal(byId.get("s1").grade, 18);
  assert.equal(byId.get("s1").isLate, false);
  assert.equal(byId.get("s1").rank, 1);
  assert.equal(byId.get("s1").needsFollowUp, false);
  assert.equal(byId.get("s1").feedback, "ممتاز");

  assert.equal(byId.get("s5").status, "graded");
  assert.equal(byId.get("s5").percent, 50);
  assert.equal(byId.get("s5").rank, 2);
  assert.equal(byId.get("s5").needsFollowUp, false, "50% مش أقل من حد المتابعة");

  assert.equal(byId.get("s2").status, "graded");
  assert.equal(byId.get("s2").percent, 40);
  assert.equal(byId.get("s2").isLate, true);
  assert.equal(byId.get("s2").rank, 3);
  assert.equal(byId.get("s2").needsFollowUp, true);
  assert.match(byId.get("s2").followUpReasons[0], /أقل من 50/);

  assert.equal(byId.get("s3").status, "pending_grading");
  assert.equal(byId.get("s3").percent, null);
  assert.equal(byId.get("s3").grade, null);
  assert.equal(byId.get("s3").rank, null);
  assert.equal(byId.get("s3").needsFollowUp, true);
  assert.match(byId.get("s3").followUpReasons[0], /بانتظار تصحيحك/);

  assert.equal(byId.get("s4").status, "not_submitted");
  assert.equal(byId.get("s4").needsFollowUp, true);
  assert.match(byId.get("s4").followUpReasons[0], /قبل الموعد/);

  const s = report.summary;
  assert.equal(s.totalStudents, 5);
  assert.equal(s.submittedCount, 4);
  assert.equal(s.notSubmittedCount, 1);
  assert.equal(s.gradedCount, 3);
  assert.equal(s.pendingCount, 1);
  assert.equal(s.lateCount, 1);
  assert.equal(s.belowFollowUpCount, 1);
  assert.equal(s.avgPercent, 60);
  assert.equal(s.medianPercent, 50);
  assert.equal(s.highestPercent, 90);
  assert.equal(s.lowestPercent, 40);
  assert.deepEqual(
    s.distribution.map((b) => b.count),
    [1, 1, 0, 0, 1],
  );
  assert.equal(s.deadlinePassed, true);
  assert.equal(s.isDraft, true);
  assert.equal(report.isDraft, true);
  assert.equal(report.maxGrade, 20);
});

test("تقرير الواجب: قبل الموعد، واجب من غير موعد، تقييد الدرجة، وترتيب قيد التصحيح", () => {
  const students = [student("s1", "أحمد"), student("s2", "باسم"), student("s3", "تامر"), student("s4", "سلمى")];
  const submissions = [
    // درجة أكبر من العظمى → تتقيّد بالدرجة العظمى
    submission({ student_id: "s1", submitted_at: "2026-12-01T10:00:00Z", grade: 25, reviewed_at: "2026-12-01T12:00:00Z" }),
    // تسليمين لنفس الطالب (نادر) — الأحدث هو المحتسب
    submission({ id: "old", student_id: "s2", submitted_at: "2026-12-01T10:00:00Z", grade: 5, reviewed_at: "2026-12-01T11:00:00Z" }),
    submission({ id: "new", student_id: "s2", submitted_at: "2026-12-02T10:00:00Z", grade: 15, reviewed_at: "2026-12-02T11:00:00Z" }),
    // قيد التصحيح: الأقدم تسليمًا أولًا
    submission({ student_id: "s4", submitted_at: "2026-12-02T10:00:00Z", reviewed_at: null }),
    submission({ student_id: "s3", submitted_at: "2026-12-03T10:00:00Z", reviewed_at: null }),
  ];
  const beforeDue = buildAssignmentReport({
    assignment: { max_grade: 20, due_at: DUE },
    students,
    submissions,
    now: "2026-12-01T00:00:00Z",
  });
  assert.equal(beforeDue.summary.deadlinePassed, false);
  const notSubmitted = beforeDue.rows.find((r) => r.student.student_id === "s1");
  assert.equal(notSubmitted.status, "graded");
  const s3 = beforeDue.rows.find((r) => r.student.student_id === "s3");
  assert.equal(s3.status, "pending_grading");
  const s1 = beforeDue.rows.find((r) => r.student.student_id === "s1");
  assert.equal(s1.percent, 100);
  assert.equal(s1.grade, 20);
  const s2 = beforeDue.rows.find((r) => r.student.student_id === "s2");
  assert.equal(s2.percent, 75);
  assert.equal(s2.grade, 15);
  // s3 (تامر) و s4 (سلمى) قيد التصحيح — الأقدم تسليمًا أولًا
  const pendingOrder = beforeDue.rows.filter((r) => r.status === "pending_grading").map((r) => r.student.student_id);
  assert.deepEqual(pendingOrder, ["s4", "s3"]);

  // واجب من غير موعد: مفيش تأخير ومفيش deadline passed
  const noDue = buildAssignmentReport({
    assignment: { max_grade: 10, due_at: null },
    students: [student("x1", "طالب")],
    submissions: [submission({ student_id: "x1", submitted_at: "2026-12-20T10:00:00Z", reviewed_at: null })],
    now: NOW_AFTER_DUE,
  });
  assert.equal(noDue.summary.deadlinePassed, false);
  assert.equal(noDue.rows[0].status, "pending_grading");
  assert.equal(noDue.rows[0].isLate, false);

  // قبل الموعد: سبب المتابعة للي لسه ما سلّمش مختلف (لسه مش متأخر)
  const beforeDueMissing = buildAssignmentReport({
    assignment: { max_grade: 10, due_at: DUE },
    students: [student("x2", "طالب تاني")],
    submissions: [],
    now: "2026-12-01T00:00:00Z",
  });
  assert.equal(beforeDueMissing.rows[0].needsFollowUp, true);
  assert.match(beforeDueMissing.rows[0].followUpReasons[0], /لسه/);
  assert.equal(beforeDueMissing.isDraft, false);
});

/* ------------------------------ تقرير الكورس ------------------------------ */

test("تقرير الكورس: المصفوفة، المتوسط المعتمد، حالة المتابعة، وملخص التقييمات", () => {
  const students = [student("s1", "أحمد"), student("s2", "باسم"), student("s3", "تامر"), student("s4", "سلمى")];
  const quizzes = [{ id: "q1", title: "امتحان 1", pass_percent: 60, max_attempts: 2 }];
  const assignments = [{ id: "a1", title: "واجب 1", max_grade: 20, due_at: DUE }];

  const quizAttempts = [
    attempt({ quiz_id: "q1", student_id: "s1", score: 8, max_score: 10, percent: 80, passed: true, results_released: true }),
    attempt({ quiz_id: "q1", student_id: "s2", score: 4, max_score: 10, percent: 40, passed: false, results_released: true }),
    attempt({ quiz_id: "q1", student_id: "s3", score: 7, max_score: 10, percent: 70, passed: true, results_released: false }),
  ];
  const subs = [
    submission({ assignment_id: "a1", student_id: "s1", grade: 18, reviewed_at: "2026-12-09T15:00:00Z" }), // 90%
    submission({ assignment_id: "a1", student_id: "s2", grade: 12, reviewed_at: "2026-12-09T16:00:00Z" }), // 60%
  ];

  const report = buildCourseReport({
    students,
    quizzes,
    assignments,
    quizAttempts,
    submissions: subs,
    now: NOW_AFTER_DUE,
  });
  const byId = new Map(report.rows.map((r) => [r.student.student_id, r]));

  // تامر (s3): امتحان بانتظار الاعتماد (مبدئي 70%) + واجب لم يسلّم
  const s3 = byId.get("s3");
  assert.equal(s3.quizCells[0].status, "pending");
  assert.equal(s3.quizCells[0].percent, null);
  assert.equal(s3.quizCells[0].tentativePercent, 70);
  assert.equal(courseCellCsvValue(s3.quizCells[0]), "بانتظار الاعتماد (70% مبدئي)");
  assert.equal(s3.assignmentCells[0].status, "not_submitted");
  assert.equal(s3.approvedCount, 0);
  assert.equal(s3.pendingCount, 1);
  assert.equal(s3.missingCount, 1);
  assert.equal(s3.approvedAvg, null);
  assert.equal(s3.rank, null);
  assert.equal(s3.needsFollowUp, true);
  assert.match(s3.followUpReasons[0], /لسه مفيش نتائج معتمدة/);

  // أحمد (s1): 80% امتحان + 90% واجب → متوسط 85، في المسار، ترتيب 1
  const s1 = byId.get("s1");
  assert.deepEqual(
    s1.quizCells.map((c) => [c.status, c.percent]),
    [["passed", 80]],
  );
  assert.deepEqual(
    s1.assignmentCells.map((c) => [c.status, c.percent]),
    [["graded", 90]],
  );
  assert.equal(s1.approvedAvg, 85);
  assert.equal(s1.approvedCount, 2);
  assert.equal(s1.rank, 1);
  assert.equal(s1.needsFollowUp, false);
  assert.equal(courseCellCsvValue(s1.assignmentCells[0]), "90%");

  // باسم (s2): 40% امتحان (راسب) + 60% واجب → متوسط 50، بس راسب في امتحان → يحتاج متابعة
  const s2 = byId.get("s2");
  assert.equal(s2.quizCells[0].status, "failed");
  assert.equal(s2.approvedAvg, 50);
  assert.equal(s2.rank, 2);
  assert.equal(s2.failedQuizCount, 1);
  assert.equal(s2.needsFollowUp, true);
  assert.ok(s2.followUpReasons.some((r) => /راسب في امتحان معتمد/.test(r)));
  assert.equal(courseCellCsvValue(s2.quizCells[0]), "40%");

  // سلمى (s4): لا امتحان ولا واجب → خلايا ناقصة، مفيش نتائج معتمدة
  const s4 = byId.get("s4");
  assert.equal(s4.quizCells[0].status, "not_started");
  assert.equal(s4.assignmentCells[0].status, "not_submitted");
  assert.equal(s4.approvedCount, 0);
  assert.equal(s4.pendingCount, 0);
  assert.equal(s4.missingCount, 2);
  assert.equal(s4.needsFollowUp, true);
  assert.equal(courseCellCsvValue(s4.quizCells[0]), "لم يبدأ");
  assert.equal(courseCellCsvValue(s4.assignmentCells[0]), "لم يسلّم");

  // الصفوف مرتبة أبجديًا حسب الاسم العربي
  const expectedOrder = [...students].sort((a, b) => a.full_name.localeCompare(b.full_name, "ar")).map((s) => s.student_id);
  assert.deepEqual(
    report.rows.map((r) => r.student.student_id),
    expectedOrder,
  );

  const sum = report.summary;
  assert.equal(sum.totalStudents, 4);
  assert.equal(sum.onTrackCount, 1);
  assert.equal(sum.followUpCount, 3);
  assert.equal(sum.noApprovedCount, 2);
  assert.equal(sum.pendingCount, 1);
  assert.equal(sum.missingCount, 3);
  assert.equal(sum.classAvg, 67.5);
  assert.deepEqual(sum.quizAverages, [60]);
  assert.deepEqual(sum.quizApprovedCounts, [2]);
  assert.deepEqual(sum.quizPendingCounts, [1]);
  assert.deepEqual(sum.quizMissingCounts, [1]);
  assert.deepEqual(sum.assignmentAverages, [75]);
  assert.deepEqual(sum.assignmentApprovedCounts, [2]);
  assert.deepEqual(sum.assignmentPendingCounts, [0]);
  assert.deepEqual(sum.assignmentMissingCounts, [2]);
  assert.equal(sum.isDraft, true);
  assert.equal(report.isDraft, true);
});

test("تقرير الكورس: من غير معلّقات مفيش مسودة، ومن غير تقييمات مفيش طلبة في المسار", () => {
  const students = [student("s1", "أحمد")];
  const clean = buildCourseReport({
    students,
    quizzes: [{ id: "q1", title: "امتحان", pass_percent: 50 }],
    assignments: [{ id: "a1", title: "واجب", max_grade: 10 }],
    quizAttempts: [attempt({ quiz_id: "q1", student_id: "s1", score: 10, max_score: 10, percent: 100, passed: true, results_released: true })],
    submissions: [submission({ assignment_id: "a1", student_id: "s1", grade: 10, reviewed_at: "2026-12-09T12:00:00Z" })],
    now: NOW_AFTER_DUE,
  });
  assert.equal(clean.isDraft, false);
  assert.equal(clean.summary.classAvg, 100);
  assert.equal(clean.rows[0].needsFollowUp, false);
  assert.equal(clean.rows[0].rank, 1);

  const empty = buildCourseReport({ students, quizzes: [], assignments: [], quizAttempts: [], submissions: [] });
  assert.equal(empty.isDraft, false);
  assert.equal(empty.rows[0].needsFollowUp, true);
  assert.equal(empty.rows[0].missingCount, 0);
  assert.equal(empty.rows[0].approvedAvg, null);
  assert.equal(empty.summary.classAvg, null);
});

/* ------------------------------ تصدير CSV ------------------------------ */

test("CSV: الحماية من حقن الصيغ والاقتباس الصحيح", () => {
  assert.equal(csvEscape("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(csvEscape("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
  assert.equal(csvEscape("-2+3"), "'-2+3");
  assert.equal(csvEscape("@SUM"), "'@SUM");
  assert.equal(csvEscape("@SUM(1,2)"), `"'@SUM(1,2)"`);
  assert.equal(csvEscape("\t=1+1"), "'\t=1+1");
  assert.equal(csvEscape("a,b"), '"a,b"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(csvEscape("سطر\nتاني"), '"سطر\nتاني"');
  assert.equal(csvEscape("نص عربي عادي"), "نص عربي عادي");
  assert.equal(csvEscape(85.5), "85.5");
  assert.equal(csvEscape(Number.NaN), "");
  assert.equal(csvEscape(null), "");
  assert.equal(csvEscape(undefined), "");
  assert.equal(csvRow(["اسم", "=1+1", 12, null]), "اسم,'=1+1,12,");
});

test("CSV: تاريخ القاهرة بصيغة مفهومة لإكسل", () => {
  assert.equal(csvDateTime("2026-12-05T12:30:00Z"), "2026-12-05 14:30");
  assert.equal(csvDateTime(null), "");
  assert.equal(csvDateTime("مش تاريخ"), "");
});

test("CSV تقرير الامتحان: أقسام متعددة + تهريب أسماء الطلبة + التقدير المبدئي", () => {
  const students = [student("s1", "=HYPERLINK(\"http://evil\")"), student("s2", "باسم حسن"), student("s3", "تامر")];
  const report = buildQuizReport({
    quiz: { pass_percent: 60 },
    questions: [
      { id: "q1", question_text: "سؤال, فيه فاصلة", question_type: "mcq", options: ["أ", "ب"], correct_option: 0, points: 5, position: 1 },
      { id: "q2", question_text: "اشرح", question_type: "essay", options: [], correct_option: 0, points: 5, position: 2 },
    ],
    students,
    attempts: [
      attempt({ student_id: "s1", answers: { q1: 0, q2: "حل" }, essay_scores: { q2: 5 }, score: 10, max_score: 10, percent: 100, passed: true, results_released: true }),
      attempt({ student_id: "s2", answers: { q1: 1, q2: "حل" }, essay_scores: { q2: 3 }, score: 3, max_score: 10, percent: 30, passed: false, results_released: true }),
      attempt({ student_id: "s3", answers: { q1: 0, q2: "حل" }, essay_scores: { q2: 4 }, score: 9, max_score: 10, percent: 90, passed: true, results_released: false }),
    ],
  });
  const csv = buildQuizReportCsv({
    meta: { courseTitle: "كورس التفاضل", generatedAt: "2026-12-26T10:00:00Z", warnings: ["تحذير تجريبي"], isDemo: false },
    quiz: { title: "امتحان, شهري", pass_percent: 60, is_published: true, max_attempts: 2 },
    report,
  });
  const lines = csv.split("\r\n");
  assert.ok(lines[0].startsWith("تقرير,"));
  assert.ok(csv.includes('"امتحان: امتحان, شهري"'));
  assert.ok(csv.includes("مبدئي — توجد نتائج مُسلّمة بانتظار الاعتماد"));
  assert.ok(csv.includes("تحذير,تحذير تجريبي"));
  // اسم الطالب الخطر لازم يطلع مسبوق بعلامة اقتباس ومحاط بعلامات تنصيص عشان فيه فاصلة
  assert.ok(csv.includes(`"'=HYPERLINK(""http://evil"")"`));
  assert.ok(!csv.includes("\n=HYPERLINK"));
  // صف الطالب المعلّق: نسبة معتمدة فاضية + نسبة مبدئية 90%
  const pendingLine = lines.find((l) => l.startsWith("3,تامر") || l.startsWith("3,"));
  assert.ok(pendingLine);
  assert.ok(pendingLine.includes("بانتظار الاعتماد"));
  assert.ok(pendingLine.includes(",90%,"));
  // قسم تحليل الأسئلة موجود
  assert.ok(csv.includes("تحليل الأسئلة"));
  assert.ok(csv.includes('"سؤال, فيه فاصلة"'));
  assert.ok(csv.includes("اختيار من متعدد"));
  assert.ok(csv.includes("مقالي"));
});

test("CSV تقرير الواجب والكورس: الأقسام والملخصات", () => {
  const students = [student("s1", "أحمد"), student("s2", "باسم"), student("s3", "تامر")];
  const assignmentReport = buildAssignmentReport({
    assignment: { max_grade: 20, due_at: DUE },
    students,
    submissions: [
      submission({ student_id: "s1", grade: 18, feedback: "حل ممتاز, استمر", reviewed_at: "2026-12-09T15:00:00Z" }),
      submission({ student_id: "s2", submitted_at: "2026-12-11T10:00:00Z", reviewed_at: null }),
    ],
    now: NOW_AFTER_DUE,
  });
  const csv = buildAssignmentReportCsv({
    meta: { courseTitle: "كورس التفاضل", generatedAt: "2026-12-26T10:00:00Z" },
    assignment: { title: "واجب الوحدة الأولى", max_grade: 20, due_at: DUE, is_published: true },
    report: assignmentReport,
  });
  assert.ok(csv.includes("تقرير,واجب: واجب الوحدة الأولى"));
  assert.ok(csv.includes("مبدئي — توجد تسليمات بانتظار التصحيح"));
  assert.ok(csv.includes('"حل ممتاز, استمر"'));
  assert.ok(csv.includes("لم يسلّم الواجب قبل الموعد"));
  assert.ok(csv.includes("تسليم متأخر؟"));
  // مفيش أسطر تبدأ بـ = أو + أو - أو @
  for (const line of csv.split("\r\n")) {
    assert.ok(!/^[=+\-@]/.test(line), `سطر خطر: ${line}`);
  }

  const courseReport = buildCourseReport({
    students,
    quizzes: [{ id: "q1", title: "امتحان 1", pass_percent: 60 }],
    assignments: [{ id: "a1", title: "واجب 1", max_grade: 20, due_at: DUE }],
    quizAttempts: [
      attempt({ quiz_id: "q1", student_id: "s1", score: 9, max_score: 10, percent: 90, passed: true, results_released: true }),
      attempt({ quiz_id: "q1", student_id: "s2", score: 6, max_score: 10, percent: 60, passed: true, results_released: false }),
    ],
    submissions: [submission({ assignment_id: "a1", student_id: "s1", grade: 18, reviewed_at: "2026-12-09T15:00:00Z" })],
    now: NOW_AFTER_DUE,
  });
  const courseCsv = buildCourseReportCsv({
    meta: { courseTitle: "كورس التفاضل", generatedAt: "2026-12-26T10:00:00Z" },
    quizzes: [{ title: "امتحان 1", pass_percent: 60 }],
    assignments: [{ title: "واجب 1", max_grade: 20 }],
    report: courseReport,
  });
  assert.ok(courseCsv.includes("تقرير,تقرير الكورس الشامل"));
  assert.ok(courseCsv.includes("مبدئي — توجد نتائج بانتظار الاعتماد/التصحيح"));
  assert.ok(courseCsv.includes("امتحان 1: امتحان 1 (النجاح 60%)"));
  assert.ok(courseCsv.includes("واجب 1: واجب 1 (من 20)"));
  assert.ok(courseCsv.includes("بانتظار الاعتماد (60% مبدئي)"));
  assert.ok(courseCsv.includes("# ملخص التقييمات"));
  assert.ok(courseCsv.includes("يحتاج متابعة"));
  assert.ok(courseCsv.includes("في المسار"));
  for (const line of courseCsv.split("\r\n")) {
    assert.ok(!/^[=+\-@]/.test(line), `سطر خطر: ${line}`);
  }
});
