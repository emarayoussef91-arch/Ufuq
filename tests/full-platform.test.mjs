import test from "node:test";
import assert from "node:assert/strict";

import {
  buildQuizAnswersPayload,
  canAttemptExam,
  formatQuizTimer,
  isObjectiveQuestion,
  partitionExams,
  questionTypeFromRaw,
  questionTypeLabel,
  quizAttemptStatusLabel,
  translateQuizError,
} from "../web/src/lib/utils/exams.ts";
import {
  aggregateTeacherEarnings,
  cairoDateKey,
  cairoDayStartUtc,
  cairoMonthKey,
  cairoNextDayStartUtc,
  lastNMonthsCairo,
  parseEarningsFilters,
  round2,
} from "../web/src/lib/utils/earnings.ts";
import {
  buildVerifyPath,
  certificateNumberIsValid,
  certificateStatus,
  certificateStatusLabel,
  eligibilityProgressText,
  eligibilityReasonLabel,
  formatCertificateDate,
} from "../web/src/lib/utils/certificate-utils.ts";
import {
  formatNotificationTime,
  isSafeInternalLink,
  notificationAudienceLabel,
  notificationIcon,
} from "../web/src/lib/utils/notification-utils.ts";
import {
  assignmentContentType,
  assignmentFileExt,
  assignmentSchemaMissing,
  hasGradeAboveMax,
  parseAssignmentFields,
  parseAttachmentLink,
  validateAssignmentGrade,
} from "../web/src/lib/utils/assignment-rules.ts";

// ============================================================
// الامتحانات
// ============================================================

function examRow(overrides = {}) {
  return {
    quiz_id: "q1",
    course_id: "c1",
    course_title: "كورس",
    title: "امتحان",
    pass_percent: 60,
    questions_count: 5,
    max_attempts: 2,
    attempts_count: 0,
    status: "not_attempted",
    score: null,
    max_score: null,
    percent: null,
    passed: null,
    submitted_at: null,
    released_at: null,
    ...overrides,
  };
}

test("canAttemptExam respects max attempts and passing", () => {
  assert.equal(canAttemptExam({ max_attempts: 2, attempts_count: 0, passed: null }), true);
  assert.equal(canAttemptExam({ max_attempts: 2, attempts_count: 1, passed: false }), true);
  assert.equal(canAttemptExam({ max_attempts: 2, attempts_count: 2, passed: false }), false);
  assert.equal(canAttemptExam({ max_attempts: 3, attempts_count: 1, passed: true }), false);
  assert.equal(canAttemptExam({ max_attempts: 0, attempts_count: 0, passed: false }), true);
});

test("partitionExams separates available, completed and pending rows", () => {
  const rows = [
    examRow({ quiz_id: "a", attempts_count: 0 }),
    examRow({ quiz_id: "b", attempts_count: 2 }),
    examRow({ quiz_id: "c", attempts_count: 1, passed: true, status: "released" }),
    examRow({ quiz_id: "d", attempts_count: 1, status: "pending_review", submitted_at: "2026-01-01T10:00:00Z" }),
  ];
  const { available, completed, pending } = partitionExams(rows);
  assert.deepEqual(available.map((r) => r.quiz_id), ["a"]);
  assert.deepEqual(completed.map((r) => r.quiz_id).sort(), ["b", "c"]);
  assert.deepEqual(pending.map((r) => r.quiz_id), ["d"]);
});

test("formatQuizTimer formats mm:ss and hh:mm:ss safely", () => {
  assert.equal(formatQuizTimer(0), "00:00");
  assert.equal(formatQuizTimer(null), null);
  assert.equal(formatQuizTimer(Number.NaN), null);
  assert.equal(formatQuizTimer(-10), "00:00");
  assert.equal(formatQuizTimer(75), "01:15");
  assert.equal(formatQuizTimer(3661), "01:01:01");
  assert.equal(formatQuizTimer(125.9), "02:05");
});

test("buildQuizAnswersPayload keeps valid objective answers and trims essay text", () => {
  const questions = [
    { id: "q1", question_type: "mcq", options: ["أ", "ب", "ج"] },
    { id: "q2", question_type: "true_false", options: ["صح", "خطأ"] },
    { id: "q3", question_type: "essay", options: [] },
  ];
  const payload = buildQuizAnswersPayload(
    questions,
    { q1: 2, q2: 5, q3: 0, unknown: 1 },
    { q3: "  إجابة مقالية  ", unknown: "x" },
  );
  assert.deepEqual(payload, { q1: 2, q3: "إجابة مقالية" });

  assert.deepEqual(buildQuizAnswersPayload(questions, { q1: -1, q2: 1 }, { q3: "   " }), { q2: 1 });
});

test("quiz question helpers and error translation", () => {
  assert.equal(questionTypeLabel("mcq"), "اختيار من متعدد");
  assert.equal(questionTypeLabel("true_false"), "صح / خطأ");
  assert.equal(questionTypeLabel("essay"), "مقالي");
  assert.equal(isObjectiveQuestion("essay"), false);
  assert.equal(isObjectiveQuestion("true_false"), true);
  assert.equal(questionTypeFromRaw("true_false"), "true_false");
  assert.equal(questionTypeFromRaw("weird"), "mcq");
  assert.equal(quizAttemptStatusLabel("pending_review"), "مستني مراجعة المدرس");
  assert.equal(quizAttemptStatusLabel("released"), "النتيجة ظاهرة");

  assert.match(translateQuizError("Max attempts reached"), /المحاولات/);
  assert.match(translateQuizError("time expired"), /انتهى وقت الامتحان/);
  assert.match(translateQuizError("Not enrolled in course"), /المشتركين/);
  assert.match(translateQuizError("function get_quiz_for_student does not exist"), /patch_full_platform\.sql/);
  assert.match(translateQuizError("schema cache: max_attempts"), /patch_full_platform\.sql/);
  assert.match(translateQuizError("something weird"), /حاول تاني/);
});

// ============================================================
// أرباح المدرس (بتوقيت القاهرة)
// ============================================================

test("Cairo day boundaries respect DST (winter UTC+2, summer UTC+3)", () => {
  assert.equal(cairoDayStartUtc("2026-01-15")?.toISOString(), "2026-01-14T22:00:00.000Z");
  assert.equal(cairoDayStartUtc("2026-07-15")?.toISOString(), "2026-07-14T21:00:00.000Z");
  assert.equal(cairoNextDayStartUtc("2026-01-15")?.toISOString(), "2026-01-15T22:00:00.000Z");
  assert.equal(cairoDayStartUtc("2026-02-30"), null);
  assert.equal(cairoDayStartUtc("bad"), null);
  assert.equal(cairoDateKey("2026-01-14T22:30:00Z"), "2026-01-15");
  assert.equal(cairoDateKey("2026-01-14T21:30:00Z"), "2026-01-14");
  assert.equal(cairoMonthKey("2026-01-31T22:30:00Z"), "2026-02");
  assert.equal(cairoMonthKey("not-a-date"), "");
});

test("parseEarningsFilters converts Cairo dates to UTC bounds and validates range", () => {
  const ok = parseEarningsFilters({ from: "2026-02-01", to: "2026-02-28", course: "c2" });
  assert.equal(ok.error, null);
  assert.equal(ok.course, "c2");
  assert.equal(ok.fromIso, "2026-01-31T22:00:00.000Z");
  assert.equal(ok.toIso, "2026-02-28T22:00:00.000Z");

  const empty = parseEarningsFilters({});
  assert.equal(empty.error, null);
  assert.equal(empty.fromIso, null);
  assert.equal(empty.toIso, null);

  const badFrom = parseEarningsFilters({ from: "2026-13-01" });
  assert.match(badFrom.error ?? "", /تاريخ البداية/);
  assert.equal(badFrom.fromIso, null);

  const badTo = parseEarningsFilters({ to: "xx" });
  assert.match(badTo.error ?? "", /تاريخ النهاية/);

  const reversed = parseEarningsFilters({ from: "2026-03-10", to: "2026-03-01" });
  assert.match(reversed.error ?? "", /قبل تاريخ النهاية/);
});

test("lastNMonthsCairo returns consecutive month keys including current", () => {
  assert.deepEqual(lastNMonthsCairo(3, new Date("2026-01-15T10:00:00Z")), ["2025-11", "2025-12", "2026-01"]);
  assert.deepEqual(lastNMonthsCairo(1, new Date("2026-06-01T00:30:00Z")), ["2026-06"]);
});

test("aggregateTeacherEarnings: all-time summary, filtered breakdown, pending payouts reduce available", () => {
  const now = new Date("2026-03-10T12:00:00Z");
  const orders = [
    { id: "o1", course_id: "c1", amount: 1000, platform_fee: 200, teacher_share: 800, payment_method: "paymob", created_at: "2026-01-10T10:00:00Z" },
    { id: "o2", course_id: "c2", amount: "500", platform_fee: "100", teacher_share: "400", payment_method: null, created_at: "2026-02-05T10:00:00Z" },
    { id: "o3", course_id: "c1", amount: 300, platform_fee: 60, teacher_share: 240, payment_method: "manual", created_at: "2026-03-01T10:00:00Z" },
  ];
  const courses = [
    { id: "c1", title: "كورس 1" },
    { id: "c2", title: "كورس 2" },
  ];
  const payouts = [
    { amount: 500, status: "paid" },
    { amount: 150, status: "pending" },
    { amount: 100, status: "pending" },
  ];

  const all = aggregateTeacherEarnings({
    orders,
    courses,
    payouts,
    filters: { fromIso: null, toIso: null, course: "" },
    now,
  });
  assert.equal(all.summary.total_sales, 1800);
  assert.equal(all.summary.total_commission, 360);
  assert.equal(all.summary.net_earnings, 1440);
  assert.equal(all.summary.paid_payouts, 500);
  assert.equal(all.summary.pending_payouts, 250);
  assert.equal(all.summary.available_balance, 690);
  assert.equal(all.summary.paid_orders_count, 3);
  assert.equal(all.sales.length, 3);
  assert.equal(all.sales[0].id, "o3");
  assert.equal(all.sales[1].payment_method, "manual");
  assert.equal(all.by_course.length, 2);
  assert.equal(all.by_course[0].course_id, "c1");
  assert.equal(all.by_course[0].total_sales, 1300);
  assert.equal(all.by_course[0].net, 1040);
  assert.equal(all.by_course[0].sales_count, 2);
  assert.equal(all.monthly.length, 12);
  const feb = all.monthly.find((m) => m.month === "2026-02");
  assert.equal(feb.orders, 1);
  assert.equal(feb.sales, 500);

  // فلتر فبراير + كورس c2: الملخص يفضل كل الفترات لكن التفاصيل تتفلتر
  const filters = parseEarningsFilters({ from: "2026-02-01", to: "2026-02-28", course: "c2" });
  const filtered = aggregateTeacherEarnings({ orders, courses, payouts, filters, now });
  assert.equal(filtered.summary.total_sales, 1800);
  assert.equal(filtered.summary.available_balance, 690);
  assert.equal(filtered.sales.length, 1);
  assert.equal(filtered.sales[0].id, "o2");
  assert.equal(filtered.by_course.length, 1);
  assert.equal(filtered.by_course[0].title, "كورس 2");
  assert.equal(filtered.by_course[0].net, 400);
  const febFiltered = filtered.monthly.find((m) => m.month === "2026-02");
  assert.equal(febFiltered.net, 400);
  const janFiltered = filtered.monthly.find((m) => m.month === "2026-01");
  assert.equal(janFiltered, undefined);
});

test("aggregateTeacherEarnings handles empty data and overpaid balance", () => {
  const now = new Date("2026-03-10T12:00:00Z");
  const res = aggregateTeacherEarnings({
    orders: [],
    courses: [],
    payouts: [{ amount: 50, status: "paid" }],
    filters: { fromIso: null, toIso: null, course: "" },
    now,
  });
  assert.equal(res.summary.total_sales, 0);
  assert.equal(res.summary.available_balance, -50);
  assert.deepEqual(res.sales, []);
  assert.deepEqual(res.by_course, []);
  assert.equal(round2(10.005), 10.01);
  assert.equal(round2(Number.NaN), 0);
});

// ============================================================
// الشهادات
// ============================================================

test("certificate labels, status and progress text", () => {
  assert.match(eligibilityReasonLabel("disabled"), /غير مفعّلة/);
  assert.match(eligibilityReasonLabel("progress_incomplete"), /نسبة الدروس/);
  assert.match(eligibilityReasonLabel("exams_incomplete"), /الامتحانات/);
  assert.match(eligibilityReasonLabel("unknown_reason"), /شروط الشهادة/);

  assert.equal(
    eligibilityProgressText({ completed_lessons: 3, total_lessons: 10, exams_required: true, passed_exams: 1, published_exams: 2 }),
    "الدروس: 3 من 10 • الامتحانات: 1 من 2",
  );
  assert.equal(eligibilityProgressText({ completed_lessons: 3, total_lessons: 10 }), "الدروس: 3 من 10");
  assert.equal(eligibilityProgressText(null), "");

  assert.equal(certificateStatus(null), "none");
  assert.equal(certificateStatus({ revoked_at: null }), "valid");
  assert.equal(certificateStatus({ revoked_at: "2026-02-01T00:00:00Z" }), "revoked");
  assert.match(certificateStatusLabel(null), /لم تصدر/);
  assert.match(certificateStatusLabel({ revoked_at: null }), /سارية/);
  assert.match(certificateStatusLabel({ revoked_at: "2026-02-01T00:00:00Z" }), /ملغاة/);
});

test("certificate verify path, number validation and date formatting", () => {
  assert.equal(buildVerifyPath("ABC/123"), "/verify/ABC%2F123");
  assert.equal(buildVerifyPath("UFQ-XYZ"), "/verify/UFQ-XYZ");

  assert.equal(certificateNumberIsValid("UFQ-2026-ABC123"), true);
  assert.equal(certificateNumberIsValid("  UFQ-2026-AB12CD  "), true);
  assert.equal(certificateNumberIsValid("UFQ-26-ABC123"), false);
  assert.equal(certificateNumberIsValid("CERT-2026-ABC123"), false);
  assert.equal(certificateNumberIsValid(null), false);

  assert.equal(formatCertificateDate(null), "");
  assert.equal(formatCertificateDate("bad"), "");
  assert.notEqual(formatCertificateDate("2026-03-15T12:00:00Z", "en"), "");
  assert.match(formatCertificateDate("2026-03-15T12:00:00Z", "en"), /2026/);
});

// ============================================================
// الإشعارات
// ============================================================

test("notification icons cover all documented event types", () => {
  assert.equal(notificationIcon("new_lesson"), "🎬");
  assert.equal(notificationIcon("new_quiz"), "📝");
  assert.equal(notificationIcon("exam_result"), "📊");
  assert.equal(notificationIcon("certificate"), "🎓");
  assert.equal(notificationIcon("order_paid"), "🧾");
  assert.equal(notificationIcon("new_enrollment"), "👨‍🎓");
  assert.equal(notificationIcon("payout_paid"), "💸");
  assert.equal(notificationIcon("admin_announcement"), "📢");
  assert.equal(notificationIcon("new_assignment"), "📋");
  assert.equal(notificationIcon("assignment_submission"), "📥");
  assert.equal(notificationIcon("assignment_grade"), "✅");
  assert.equal(notificationIcon("anything_else"), "🔔");
  assert.equal(notificationIcon(null), "🔔");
});

test("isSafeInternalLink blocks external, protocol-relative and backslash links", () => {
  assert.equal(isSafeInternalLink("/dashboard"), true);
  assert.equal(isSafeInternalLink("/courses/abc?x=1"), true);
  assert.equal(isSafeInternalLink("/notifications"), true);
  assert.equal(isSafeInternalLink("https://evil.com"), false);
  assert.equal(isSafeInternalLink("//evil.com"), false);
  assert.equal(isSafeInternalLink("/\\evil.com"), false);
  assert.equal(isSafeInternalLink("javascript:alert(1)"), false);
  assert.equal(isSafeInternalLink(""), false);
  assert.equal(isSafeInternalLink(null), false);
  assert.equal(isSafeInternalLink(undefined), false);
});

test("formatNotificationTime renders relative Arabic times", () => {
  const now = new Date("2026-03-10T12:00:00Z");
  assert.equal(formatNotificationTime("2026-03-10T11:59:30Z", now), "الآن");
  assert.equal(formatNotificationTime("2026-03-10T11:55:00Z", now), "منذ 5 دقيقة");
  assert.equal(formatNotificationTime("2026-03-10T09:00:00Z", now), "منذ 3 ساعة");
  assert.equal(formatNotificationTime("2026-03-08T12:00:00Z", now), "منذ 2 يوم");
  assert.equal(formatNotificationTime("2026-02-01T12:00:00Z", now).startsWith("منذ"), false);
  assert.equal(formatNotificationTime(null, now), "");
  assert.equal(formatNotificationTime("bad", now), "");
  assert.equal(notificationAudienceLabel("students"), "الطلبة");
  assert.equal(notificationAudienceLabel("teachers"), "المدرسون");
  assert.equal(notificationAudienceLabel("all"), "الجميع");
});

// ============================================================
// قواعد الواجبات
// ============================================================

function assignmentForm(fields = {}) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

test("parseAssignmentFields validates and normalizes fields", () => {
  const ok = parseAssignmentFields(
    assignmentForm({
      title: "  واجب 1  ",
      description: " اكتب الإجابة ",
      dueAt: "2026-01-15T18:30",
      maxGrade: "50.555",
      isPublished: "on",
    }),
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.value.title, "واجب 1");
  assert.equal(ok.value.description, "اكتب الإجابة");
  assert.equal(ok.value.dueAt, "2026-01-15T16:30:00.000Z");
  assert.equal(ok.value.maxGrade, 50.56);
  assert.equal(ok.value.isPublished, true);

  const draft = parseAssignmentFields(assignmentForm({ title: "واجب", maxGrade: "100" }));
  assert.equal(draft.ok, true);
  assert.equal(draft.value.description, null);
  assert.equal(draft.value.dueAt, null);
  assert.equal(draft.value.isPublished, false);

  assert.equal(parseAssignmentFields(assignmentForm({ title: "   " })).ok, false);
  assert.equal(parseAssignmentFields(assignmentForm({ title: "x".repeat(201) })).ok, false);
  assert.equal(parseAssignmentFields(assignmentForm({ title: "ok", maxGrade: "0" })).ok, false);
  assert.equal(parseAssignmentFields(assignmentForm({ title: "ok", maxGrade: "-5" })).ok, false);
  assert.equal(parseAssignmentFields(assignmentForm({ title: "ok", maxGrade: "1001" })).ok, false);
  assert.equal(parseAssignmentFields(assignmentForm({ title: "ok", maxGrade: "abc" })).ok, false);
  assert.equal(parseAssignmentFields(assignmentForm({ title: "ok", dueAt: "not-a-date" })).ok, false);
  assert.equal(parseAssignmentFields(assignmentForm({ title: "ok", description: "d".repeat(5001) })).ok, false);
});

test("parseAttachmentLink accepts only http(s) links", () => {
  assert.deepEqual(parseAttachmentLink(assignmentForm({ attachmentLink: "  " })), { ok: true, value: null });
  assert.deepEqual(parseAttachmentLink(assignmentForm({ attachmentLink: "https://example.com/file.pdf" })), {
    ok: true,
    value: "https://example.com/file.pdf",
  });
  assert.equal(parseAttachmentLink(assignmentForm({ attachmentLink: "http://example.com" })).ok, true);
  assert.equal(parseAttachmentLink(assignmentForm({ attachmentLink: "javascript:alert(1)" })).ok, false);
  assert.equal(parseAttachmentLink(assignmentForm({ attachmentLink: "ftp://example.com" })).ok, false);
  assert.equal(parseAttachmentLink(assignmentForm({ attachmentLink: "https://e.com/" + "a".repeat(1000) })).ok, false);
});

test("validateAssignmentGrade and hasGradeAboveMax enforce grading bounds", () => {
  assert.deepEqual(validateAssignmentGrade(" 49.999 ", 50), { ok: true, grade: 50 });
  assert.deepEqual(validateAssignmentGrade("0", 50), { ok: true, grade: 0 });
  assert.equal(validateAssignmentGrade("", 50).ok, false);
  assert.equal(validateAssignmentGrade("abc", 50).ok, false);
  assert.equal(validateAssignmentGrade("-1", 50).ok, false);
  assert.equal(validateAssignmentGrade("50.5", 50).ok, false);

  assert.equal(hasGradeAboveMax([40, 30, null, undefined, ""], 50), false);
  assert.equal(hasGradeAboveMax([40, "50"], 50), false);
  assert.equal(hasGradeAboveMax([40, 55], 50), true);
  assert.equal(hasGradeAboveMax(["49.5"], 49), true);
  assert.equal(hasGradeAboveMax([], 0), false);
});

test("assignment file helpers and schema-missing detector", () => {
  assert.equal(assignmentFileExt({ name: "file.JPEG", type: "" }), "jpg");
  assert.equal(assignmentFileExt({ name: "file", type: "application/pdf" }), "pdf");
  assert.equal(assignmentFileExt({ name: "file.bin", type: "image/png" }), "png");
  assert.equal(assignmentFileExt({ name: "file.bin", type: "image/webp" }), "webp");
  assert.equal(assignmentFileExt({ name: "file.exe", type: "application/x-msdownload" }), "");
  assert.equal(assignmentContentType("pdf"), "application/pdf");
  assert.equal(assignmentContentType("png"), "image/png");
  assert.equal(assignmentContentType("webp"), "image/webp");
  assert.equal(assignmentContentType("jpg"), "image/jpeg");
  assert.equal(assignmentSchemaMissing({ message: "relation public.assignments does not exist" }), true);
  assert.equal(assignmentSchemaMissing({ message: "Could not find the table in schema cache" }), true);
  assert.equal(assignmentSchemaMissing({ message: "permission denied" }), false);
  assert.equal(assignmentSchemaMissing(null), false);
});
