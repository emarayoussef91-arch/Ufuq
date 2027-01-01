import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  computeStudentAnalytics,
  recommendCourses,
} from "../web/src/lib/utils/student-analytics.ts";
import {
  canAwardDailyXp,
  computeBadges,
  computeLevel,
  computeStreakUpdate,
} from "../web/src/lib/utils/gamification.ts";
import {
  filterNotes,
  formatVideoTimestamp,
  groupDiscussionThreads,
  parseVideoTimestamp,
  validateDiscussionBody,
  validateGoalInput,
  validateNoteInput,
} from "../web/src/lib/utils/student-tools.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function readSource(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

test("computeStudentAnalytics calculates completion, strengths, weaknesses, and learning sequence", () => {
  const summary = computeStudentAnalytics({
    courses: [
      { courseId: "c1", title: "الفيزياء", completedLessons: 8, totalLessons: 10 },
      { courseId: "c2", title: "الكيمياء", completedLessons: 2, totalLessons: 10 },
      { courseId: "c3", title: "الرياضيات", completedLessons: 0, totalLessons: 5 },
      { courseId: "c4", title: "الأحياء", completedLessons: 5, totalLessons: 5 },
    ],
    exams: [
      { quizId: "q1", courseId: "c1", courseTitle: "الفيزياء", status: "released", percent: 88, passed: true },
      { quizId: "q2", courseId: "c2", courseTitle: "الكيمياء", status: "released", percent: 45, passed: false },
      { quizId: "q3", courseId: "c3", courseTitle: "الرياضيات", status: "pending_review", percent: null, passed: null },
    ],
    assignments: [
      { assignmentId: "a1", courseId: "c1", courseTitle: "الفيزياء", status: "graded", grade: 9, maxGrade: 10 },
      { assignmentId: "a2", courseId: "c2", courseTitle: "الكيمياء", status: "not_submitted", grade: null, maxGrade: 10 },
    ],
  });

  assert.equal(summary.overallCompletionPercent, 50);
  assert.equal(summary.avgQuizPercent, 67);
  assert.equal(summary.quizPassRate, 50);
  assert.equal(summary.assignmentsSubmitted, 1);
  assert.equal(summary.strengths[0]?.label, "الأحياء");
  assert.equal(summary.strengths[1]?.label, "الفيزياء");
  assert.equal(summary.weaknesses[0]?.label, "الكيمياء");
  // Priority 1 should be the weak course needing attention
  assert.equal(summary.learningSequence[0]?.courseId, "c2");
  assert.equal(summary.learningSequence[0]?.priority, 1);
  assert.equal(summary.learningSequence.at(-1)?.courseId, "c4");
});

test("recommendCourses excludes enrolled courses and prioritizes matching categories", () => {
  const recs = recommendCourses({
    enrolledCourseIds: ["c1"],
    preferredCategoryIds: ["cat-sci"],
    catalog: [
      { id: "c1", slug: "enrolled", title: "Enrolled", categoryId: "cat-sci", price: 100 },
      { id: "c2", slug: "other", title: "Other", categoryId: "cat-art", price: 100, studentsCount: 500 },
      { id: "c3", slug: "match", title: "Match", categoryId: "cat-sci", price: 200, studentsCount: 10 },
    ],
    limit: 2,
  });
  assert.deepEqual(recs.map((r) => r.id), ["c3", "c2"]);
});

test("gamification helpers compute levels, streaks, caps, and badges accurately", () => {
  assert.equal(computeLevel(0).level, 1);
  assert.equal(computeLevel(50).level, 2);
  assert.equal(computeLevel(200).level, 3);
  assert.equal(canAwardDailyXp("note_created", 4), true);
  assert.equal(canAwardDailyXp("note_created", 5), false);
  assert.equal(canAwardDailyXp("lesson_complete", 99), true);

  const s1 = computeStreakUpdate({
    lastActivityDate: null,
    currentStreak: 0,
    longestStreak: 0,
    todayIso: "2027-01-01",
  });
  assert.equal(s1.currentStreak, 1);
  const s2 = computeStreakUpdate({
    lastActivityDate: "2027-01-01",
    currentStreak: 3,
    longestStreak: 5,
    todayIso: "2027-01-02",
  });
  assert.equal(s2.currentStreak, 4);
  assert.equal(s2.longestStreak, 5);
  const sReset = computeStreakUpdate({
    lastActivityDate: "2026-12-25",
    currentStreak: 4,
    longestStreak: 4,
    todayIso: "2027-01-01",
  });
  assert.equal(sReset.currentStreak, 1);
  assert.equal(sReset.longestStreak, 4);

  const badges = computeBadges({
    totalXp: 150,
    lessonsCompleted: 5,
    quizzesPassed: 1,
    currentStreak: 7,
    longestStreak: 7,
    notesCount: 3,
    completedCourses: 0,
  });
  assert.equal(badges.find((b) => b.id === "first_lesson")?.earned, true);
  assert.equal(badges.find((b) => b.id === "streak_7")?.earned, true);
  assert.equal(badges.find((b) => b.id === "course_finisher")?.earned, false);
});

test("student-tools validate timestamps, notes, goals, and group/filter discussions", () => {
  assert.equal(formatVideoTimestamp(125), "02:05");
  assert.equal(formatVideoTimestamp(3661), "1:01:01");
  assert.equal(parseVideoTimestamp("02:05"), 125);
  assert.equal(parseVideoTimestamp("1:01:01"), 3661);
  assert.equal(parseVideoTimestamp(""), null);
  assert.equal(parseVideoTimestamp("bad"), undefined);
  assert.equal(parseVideoTimestamp("02:99"), undefined);

  assert.equal(validateNoteInput({ content: "  ", timestampRaw: "01:00" }).ok, false);
  const noteOk = validateNoteInput({ content: "قانون أوم", tag: "مهم", timestampRaw: "01:30" });
  assert.equal(noteOk.ok, true);
  if (noteOk.ok) assert.equal(noteOk.videoTimestampSeconds, 90);

  const filtered = filterNotes(
    [
      { content: "قانون أوم", tag: "مهم" },
      { content: "المعادلة الثانية", tag: "مراجعة" },
    ],
    "أوم",
    "مهم",
  );
  assert.equal(filtered.length, 1);

  assert.equal(validateGoalInput({ title: "أ", weeklyLessonsTarget: 3 }).ok, false);
  assert.equal(validateGoalInput({ title: "هدف", weeklyLessonsTarget: 99 }).ok, false);
  assert.equal(validateGoalInput({ title: "مراجعة الفصل الأول", weeklyLessonsTarget: 4 }).ok, true);
  assert.equal(validateDiscussionBody("س").ok, false);

  const threads = groupDiscussionThreads(
    [
      { id: "1", parent_id: null, author_id: "u1", author_name: "A", author_role: "student", body: "Q1", is_pinned: false, is_resolved: false, is_hidden: false, created_at: "2027-01-01T10:00:00Z" },
      { id: "2", parent_id: null, author_id: "u2", author_name: "B", author_role: "student", body: "Pinned", is_pinned: true, is_resolved: false, is_hidden: false, created_at: "2027-01-01T09:00:00Z" },
      { id: "3", parent_id: null, author_id: "u3", author_name: "C", author_role: "student", body: "Hidden", is_pinned: false, is_resolved: false, is_hidden: true, created_at: "2027-01-01T11:00:00Z" },
      { id: "4", parent_id: "1", author_id: "t1", author_name: "T", author_role: "teacher", body: "Reply", is_pinned: false, is_resolved: false, is_hidden: false, created_at: "2027-01-01T10:05:00Z" },
    ],
    { includeHidden: false, viewerId: "u1" },
  );
  assert.deepEqual(threads.map((t) => t.id), ["2", "1"]);
  assert.equal(threads[1].replies.length, 1);
});

test("Phase 2 SQL migration enforces tenant isolation, RLS, and service-role-only XP awarding", () => {
  const sql = readSource("supabase/migrations/patch_student_experience.sql");
  for (const tbl of [
    "student_learning_goals",
    "lesson_notes",
    "gamification_events",
    "gamification_profiles",
    "lesson_discussions",
  ]) {
    assert.match(sql, new RegExp(`alter table public\\.${tbl} enable row level security`, "i"));
  }
  assert.match(sql, /revoke insert, update, delete on public\.gamification_events from public, anon, authenticated/i);
  assert.match(sql, /revoke all on function public\.award_student_xp\([^)]+\) from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.award_student_xp\([^)]+\) to service_role/i);
  assert.match(sql, /gp\.tenant_id = public\.current_tenant_id\(\)/i);
  assert.doesNotMatch(sql, /drop table/i);
});
