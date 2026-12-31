import { createClient } from "../supabase/server.ts";
import { isSupabaseConfigured } from "../supabase/config.ts";
import { DEMO_USERS } from "../demo/demo-auth.ts";
import { demoCourseDetails } from "../demo/demo-data.ts";
import type { LessonType } from "../types/index.ts";

// ============================================================
//  الأنواع
// ============================================================

export type LessonProgressRow = {
  lesson_id: string;
  course_id?: string;
  student_id?: string;
  last_viewed_at: string | null;
  completed_at: string | null;
};

export type CourseResultStatus = "not_attempted" | "pending_review" | "released";

export type CourseResultRow = {
  quiz_id: string;
  title: string;
  pass_percent: number;
  questions_count: number;
  status: CourseResultStatus;
  score: number | null;
  max_score: number | null;
  percent: number | null;
  passed: boolean | null;
  submitted_at: string | null;
  released_at: string | null;
};

export type CourseProgressSummary = {
  total: number;
  completed: number;
  percent: number;
};

// ============================================================
//  الطالب: تقدمه ونتائجه في كورس معيّن
// ============================================================

export async function getMyCourseProgress(courseId: string): Promise<{
  lessons: LessonProgressRow[];
  results: CourseResultRow[];
  progressError: boolean;
  resultsError: boolean;
}> {
  if (!isSupabaseConfigured()) {
    return { lessons: [], results: [], progressError: false, resultsError: false };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { lessons: [], results: [], progressError: false, resultsError: false };

  const [progRes, quizRes] = await Promise.all([
    supabase
      .from("lesson_progress")
      .select("lesson_id, course_id, last_viewed_at, completed_at")
      .eq("student_id", user.id)
      .eq("course_id", courseId),
    supabase.rpc("get_my_course_results", { p_course_id: courseId }),
  ]);

  return {
    lessons: (progRes.data as LessonProgressRow[] | null) ?? [],
    results: Array.isArray(quizRes.data) ? (quizRes.data as CourseResultRow[]) : [],
    progressError: Boolean(progRes.error),
    resultsError: Boolean(quizRes.error),
  };
}

// ============================================================
//  المدرس: متابعة كل الطلبة المشتركين في كورس
// ============================================================

export type TeacherStudentQuizRow = {
  quiz_id: string;
  title: string;
  status: CourseResultStatus;
  score: number | null;
  max_score: number | null;
  percent: number | null;
  passed: boolean | null;
  submitted_at: string | null;
  released: boolean;
};

export type TeacherStudentRow = {
  enrollment_id: string;
  student_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  guardian_phone: string | null;
  enrolled_at: string;
  lessons_total: number;
  lessons_completed: number;
  lessons_viewed: number;
  percent: number;
  last_activity_at: string | null;
  /** lesson_id → وقت الإكمال */
  completed: Record<string, string>;
  /** lesson_id → آخر مشاهدة */
  viewed: Record<string, string>;
  quizzes: TeacherStudentQuizRow[];
};

export type TeacherCourseLesson = {
  id: string;
  title: string;
  type: LessonType;
  section_id: string;
  section_title: string | null;
};

export type TeacherCourseStudentsData = {
  course: { id: string; title: string };
  lessons: TeacherCourseLesson[];
  students: TeacherStudentRow[];
  /** قاعدة البيانات محتاجة patch_platform_updates.sql / patch_quiz_review.sql */
  schemaWarning: boolean;
};

type RawStudent = {
  id?: string;
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  guardian_phone?: string | null;
};

export async function getTeacherCourseStudents(
  courseId: string,
  teacherId: string,
): Promise<TeacherCourseStudentsData | null> {
  if (!isSupabaseConfigured()) {
    const demo = demoCourseDetails.find(
      (c) => c.id === courseId && c.teacher_id === DEMO_USERS.teacher.userId,
    );
    if (!demo) return null;
    const lessons: TeacherCourseLesson[] = demo.sections.flatMap((s) =>
      s.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        type: l.type,
        section_id: s.id,
        section_title: s.title,
      })),
    );
    return {
      course: { id: demo.id, title: demo.title },
      lessons,
      students: [],
      schemaWarning: false,
    };
  }

  const supabase = await createClient();

  const { data: courseRow } = await supabase
    .from("courses")
    .select("id, title, teacher_id")
    .eq("id", courseId)
    .eq("teacher_id", teacherId)
    .maybeSingle();
  if (!courseRow) return null;

  const [sectionRes, lessonRes, quizRes, enrollRes, progRes] = await Promise.all([
    supabase
      .from("sections")
      .select("id, title, position")
      .eq("course_id", courseId)
      .order("position"),
    supabase
      .from("lessons")
      .select("id, title, type, section_id, position")
      .eq("course_id", courseId)
      .order("position"),
    supabase
      .from("quizzes")
      .select("id, title, pass_percent, position, created_at")
      .eq("course_id", courseId)
      .eq("is_published", true)
      .order("position")
      .order("created_at"),
    supabase
      .from("enrollments")
      .select("id, student_id, created_at, student:profiles!enrollments_student_id_fkey(*)")
      .eq("course_id", courseId)
      .order("created_at", { ascending: false }),
    supabase
      .from("lesson_progress")
      .select("student_id, lesson_id, last_viewed_at, completed_at")
      .eq("course_id", courseId),
  ]);

  type RawSection = { id: string; title: string; position: number };
  type RawLesson = {
    id: string;
    title: string;
    type: LessonType;
    section_id: string;
    position: number;
  };
  type RawQuiz = {
    id: string;
    title: string;
    pass_percent: number;
    position: number;
    created_at: string;
  };

  const sections = (sectionRes.data as RawSection[] | null) ?? [];
  const sectionTitle = new Map(sections.map((s) => [s.id, s.title]));
  const rawLessons = (lessonRes.data as RawLesson[] | null) ?? [];
  const lessons: TeacherCourseLesson[] = rawLessons.map((l) => ({
    id: l.id,
    title: l.title,
    type: l.type,
    section_id: l.section_id,
    section_title: sectionTitle.get(l.section_id) ?? null,
  }));
  const quizzes = (quizRes.data as RawQuiz[] | null) ?? [];
  const quizIds = quizzes.map((q) => q.id);

  let schemaWarning = Boolean(progRes.error);

  const attemptRes = quizIds.length
    ? await supabase
        .from("quiz_attempts")
        .select(
          "quiz_id, student_id, score, max_score, percent, passed, results_released, created_at",
        )
        .in("quiz_id", quizIds)
    : { data: [], error: null };
  if (attemptRes.error) schemaWarning = true;

  type RawAttempt = {
    quiz_id: string;
    student_id: string;
    score: number | null;
    max_score: number | null;
    percent: number | null;
    passed: boolean | null;
    results_released: boolean | null;
    created_at: string;
  };
  const attempts = (attemptRes.data as RawAttempt[] | null) ?? [];
  const attemptByKey = new Map<string, RawAttempt>();
  for (const a of attempts) attemptByKey.set(`${a.student_id}:${a.quiz_id}`, a);

  const progressRows =
    (progRes.data as Array<{
      student_id: string;
      lesson_id: string;
      last_viewed_at: string | null;
      completed_at: string | null;
    }> | null) ?? [];

  type RawEnrollment = {
    id: string;
    student_id: string;
    created_at: string;
    student: RawStudent | RawStudent[] | null;
  };
  const rawEnrollments = (enrollRes.data as RawEnrollment[] | null) ?? [];

  const students: TeacherStudentRow[] = rawEnrollments.map((enr) => {
    const st = Array.isArray(enr.student) ? enr.student[0] : enr.student;
    const completed: Record<string, string> = {};
    const viewed: Record<string, string> = {};
    let lastActivity = enr.created_at;

    for (const p of progressRows) {
      if (p.student_id !== enr.student_id) continue;
      if (p.last_viewed_at) {
        viewed[p.lesson_id] = p.last_viewed_at;
        if (p.last_viewed_at > lastActivity) lastActivity = p.last_viewed_at;
      }
      if (p.completed_at) {
        completed[p.lesson_id] = p.completed_at;
        if (p.completed_at > lastActivity) lastActivity = p.completed_at;
      }
    }

    const studentQuizzes: TeacherStudentQuizRow[] = quizzes.map((q) => {
      const a = attemptByKey.get(`${enr.student_id}:${q.id}`);
      if (a && a.created_at > lastActivity) lastActivity = a.created_at;
      if (!a) {
        return {
          quiz_id: q.id,
          title: q.title,
          status: "not_attempted",
          score: null,
          max_score: null,
          percent: null,
          passed: null,
          submitted_at: null,
          released: false,
        };
      }
      const released = Boolean(a.results_released);
      return {
        quiz_id: q.id,
        title: q.title,
        status: released ? "released" : "pending_review",
        score: released ? Number(a.score ?? 0) : null,
        max_score: released ? Number(a.max_score ?? 0) : null,
        percent: released ? Number(a.percent ?? 0) : null,
        passed: released ? Boolean(a.passed) : null,
        submitted_at: a.created_at,
        released,
      };
    });

    const lessonsTotal = lessons.length;
    const lessonsCompleted = Object.keys(completed).length;
    const percent = lessonsTotal > 0 ? Math.round((lessonsCompleted / lessonsTotal) * 100) : 0;

    return {
      enrollment_id: enr.id,
      student_id: enr.student_id,
      full_name: st?.full_name?.trim() || "طالب",
      email: st?.email ?? null,
      phone: st?.phone ?? null,
      guardian_phone: st?.guardian_phone ?? null,
      enrolled_at: enr.created_at,
      lessons_total: lessonsTotal,
      lessons_completed: lessonsCompleted,
      lessons_viewed: Object.keys(viewed).length,
      percent,
      last_activity_at: lastActivity,
      completed,
      viewed,
      quizzes: studentQuizzes,
    };
  });

  return {
    course: { id: courseRow.id as string, title: courseRow.title as string },
    lessons,
    students,
    schemaWarning,
  };
}

// ============================================================
//  ملخص تقدّم سريع لكل كورسات الطالب (للوحة التحكم)
// ============================================================

export async function getStudentProgressSummary(
  studentId: string,
  courseIds: string[],
): Promise<Record<string, CourseProgressSummary>> {
  const out: Record<string, CourseProgressSummary> = {};
  if (courseIds.length === 0) return out;
  for (const id of courseIds) out[id] = { total: 0, completed: 0, percent: 0 };
  if (!isSupabaseConfigured()) return out;

  const supabase = await createClient();
  const [{ data: lessonRows }, { data: progressRows }] = await Promise.all([
    supabase.from("lessons").select("id, course_id").in("course_id", courseIds),
    supabase
      .from("lesson_progress")
      .select("lesson_id, course_id, completed_at")
      .eq("student_id", studentId)
      .in("course_id", courseIds),
  ]);

  const totalByCourse = new Map<string, number>();
  const courseByLesson = new Map<string, string>();
  for (const l of (lessonRows as Array<{ id: string; course_id: string }> | null) ?? []) {
    totalByCourse.set(l.course_id, (totalByCourse.get(l.course_id) ?? 0) + 1);
    courseByLesson.set(l.id, l.course_id);
  }

  const completedByCourse = new Map<string, number>();
  for (const p of (progressRows as Array<{
    lesson_id: string;
    course_id: string | null;
    completed_at: string | null;
  }> | null) ?? []) {
    if (!p.completed_at) continue;
    const cid = p.course_id ?? courseByLesson.get(p.lesson_id);
    if (!cid) continue;
    completedByCourse.set(cid, (completedByCourse.get(cid) ?? 0) + 1);
  }

  for (const id of courseIds) {
    const total = totalByCourse.get(id) ?? 0;
    const completed = Math.min(completedByCourse.get(id) ?? 0, total);
    out[id] = { total, completed, percent: total > 0 ? Math.round((completed / total) * 100) : 0 };
  }
  return out;
}
