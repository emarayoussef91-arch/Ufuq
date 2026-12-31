import { createClient } from "../supabase/server.ts";
import { isSupabaseConfigured } from "../supabase/config.ts";
import type { CourseStatus, Quiz } from "../types/index.ts";
import {
  buildAssignmentReport,
  buildCourseReport,
  buildQuizReport,
  normalizeQuestionType,
  type ReportAssignmentSubmission,
  type ReportQuestion,
  type ReportQuizAttempt,
  type ReportStudent,
} from "../utils/report-utils.ts";
import {
  buildAssignmentReportCsv,
  buildCourseReportCsv,
  buildQuizReportCsv,
} from "../utils/report-csv.ts";
import {
  getDemoAssignmentReportPayload,
  getDemoCourseReportPayload,
  getDemoQuizReportPayload,
  listDemoReportCourses,
} from "./report-demo.ts";
import type {
  AssignmentReportMeta,
  AssignmentReportPayload,
  CourseReportPayload,
  QuizReportMeta,
  QuizReportPayload,
  ReportCourseCard,
  ReportCourseList,
} from "../types/report-types.ts";

// ============================================================
//  طبقة بيانات تقارير الدرجات (سيرفر فقط)
//  - ownerId = معرّف المدرس: لازم الكورس يكون بتاعه (نفس حماية صفحات المدرس)
//  - ownerId = null: أدمن فقط (والـ RLS كمان بتسمح للأدمن بالقراءة)
//  - مفيش أي تقرير متاح للطلبة أو بروابط عامة
//  - كل الاستعلامات المُجمّعة بتتقسم لصفحات (1000 صف) عشان الكورسات الكبيرة
// ============================================================

type RawProfile = {
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  guardian_phone?: string | null;
};

type RawCourseJoin = { id: string; title: string; status: CourseStatus; teacher_id: string };

type RawEnrollment = {
  id?: string;
  student_id: string;
  created_at?: string | null;
  student?: RawProfile | RawProfile[] | null;
};

type RawAttemptRow = {
  id?: string | null;
  quiz_id?: string | null;
  student_id: string;
  answers?: unknown;
  essay_scores?: unknown;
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

type RawQuestionRow = {
  id: string;
  question_text?: string | null;
  question_type?: string | null;
  options?: unknown;
  correct_option?: number | string | null;
  points?: number | string | null;
  position?: number | string | null;
};

type RawSubmissionRow = {
  id?: string | null;
  assignment_id?: string | null;
  student_id: string;
  submitted_at?: string | null;
  grade?: number | string | null;
  feedback?: string | null;
  reviewed_at?: string | null;
};

type QueryResult = { data: unknown; error: { message?: string } | null };

function pickOne<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** تقسيم الاستعلامات الكبيرة لصفحات (PostgREST بيرجع 1000 صف كحد أقصى افتراضي) */
async function fetchAllPages<T>(
  build: (from: number, to: number) => PromiseLike<QueryResult>,
): Promise<{ rows: T[]; error: string | null }> {
  const pageSize = 1000;
  const maxPages = 40;
  const rows: T[] = [];
  for (let page = 0; page < maxPages; page++) {
    const from = page * pageSize;
    const { data, error } = await build(from, from + pageSize - 1);
    if (error) return { rows, error: error.message ?? "query failed" };
    const chunk = (data as T[] | null) ?? [];
    rows.push(...chunk);
    if (chunk.length < pageSize) return { rows, error: null };
  }
  return { rows, error: "rows-truncated" };
}

function normalizeStudent(enrollment: RawEnrollment): ReportStudent {
  const profile = pickOne(enrollment.student);
  return {
    student_id: enrollment.student_id,
    full_name: (profile?.full_name ?? "").trim() || "طالب",
    email: profile?.email ?? null,
    phone: profile?.phone ?? null,
    guardian_phone: profile?.guardian_phone ?? null,
    enrolled_at: enrollment.created_at ?? "",
  };
}

async function loadCourseStudents(
  supabase: Awaited<ReturnType<typeof createClient>>,
  courseId: string,
): Promise<{ students: ReportStudent[]; error: string | null }> {
  const { rows, error } = await fetchAllPages<RawEnrollment>((from, to) =>
    supabase
      .from("enrollments")
      .select("id, student_id, created_at, student:profiles!enrollments_student_id_fkey(*)")
      .eq("course_id", courseId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  );
  return { students: rows.map(normalizeStudent), error };
}

function normalizeAttempt(a: RawAttemptRow): ReportQuizAttempt {
  const essayScores: Record<string, number> = {};
  if (isRecord(a.essay_scores)) {
    for (const [key, value] of Object.entries(a.essay_scores)) {
      const n = Number(value);
      if (Number.isFinite(n)) essayScores[key] = n;
    }
  }
  // لو عمود submitted_at مش موجود أصلًا (قاعدة بيانات قديمة) نعتبر المحاولة مُسلّمة
  const submittedAt = a.submitted_at === undefined ? (a.created_at ?? null) : a.submitted_at;
  return {
    id: a.id ?? null,
    quiz_id: a.quiz_id ?? null,
    student_id: a.student_id,
    answers: isRecord(a.answers) ? (a.answers as Record<string, number | string>) : {},
    essay_scores: essayScores,
    results_released: a.results_released === true,
    score: a.score ?? null,
    max_score: a.max_score ?? null,
    percent: a.percent ?? null,
    passed: typeof a.passed === "boolean" ? a.passed : null,
    created_at: a.created_at ?? null,
    started_at: a.started_at ?? null,
    submitted_at: submittedAt,
    attempt_number: a.attempt_number ?? null,
    released_at: a.released_at ?? null,
  };
}

function normalizeQuestion(q: RawQuestionRow): ReportQuestion {
  return {
    id: q.id,
    question_text: q.question_text ?? "",
    question_type: normalizeQuestionType(q.question_type),
    options: Array.isArray(q.options) ? q.options.map((o) => String(o)) : [],
    correct_option: Number(q.correct_option ?? 0),
    points: Number(q.points ?? 0),
    position: Number(q.position ?? 0),
  };
}

function normalizeSubmission(s: RawSubmissionRow): ReportAssignmentSubmission {
  return {
    id: s.id ?? null,
    assignment_id: s.assignment_id ?? null,
    student_id: s.student_id,
    submitted_at: s.submitted_at ?? null,
    grade: s.grade ?? null,
    feedback: s.feedback ?? null,
    reviewed_at: s.reviewed_at ?? null,
  };
}

const WARN_STUDENTS = "تعذر تحميل قائمة الطلبة المشتركين — التقرير ممكن يكون ناقص.";
const WARN_ATTEMPTS = "تعذر تحميل محاولات الامتحان — الأرقام ممكن تكون ناقصة.";
const WARN_QUESTIONS = "تعذر تحميل أسئلة الامتحان — تحليل الأسئلة غير متاح.";
const WARN_SUBMISSIONS = "تعذر تحميل تسليمات الواجب — الأرقام ممكن تكون ناقصة.";
const WARN_ASSESSMENTS = "تعذر تحميل قائمة الامتحانات والواجبات المنشورة — التقرير ممكن يكون ناقص.";

/* ============================================================
//  تقرير امتحان
// ============================================================ */

export async function getQuizReportPayload(
  quizId: string,
  ownerId: string | null,
): Promise<QuizReportPayload | null> {
  if (!isSupabaseConfigured()) return getDemoQuizReportPayload(quizId, ownerId);
  if (!quizId) return null;

  const supabase = await createClient();
  const { data: quizRow } = await supabase
    .from("quizzes")
    .select("*, course:courses!quizzes_course_id_fkey(id, title, status, teacher_id)")
    .eq("id", quizId)
    .maybeSingle();
  if (!quizRow) return null;

  const raw = quizRow as unknown as Quiz & { course: RawCourseJoin | RawCourseJoin[] | null };
  const course = pickOne(raw.course);
  if (!course) return null;
  // حماية الملكية: نفس شرط checkOwnQuiz — المدرس يشوف كورساته بس، الأدمن (ownerId = null) يشوف الكل
  if (ownerId !== null && course.teacher_id !== ownerId) return null;

  const [questionsRes, attemptsRes, studentsRes] = await Promise.all([
    supabase
      .from("quiz_questions")
      .select("*")
      .eq("quiz_id", quizId)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(1000),
    fetchAllPages<RawAttemptRow>((from, to) =>
      supabase
        .from("quiz_attempts")
        .select("*")
        .eq("quiz_id", quizId)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    loadCourseStudents(supabase, course.id),
  ]);

  const warnings: string[] = [];
  if (questionsRes.error) warnings.push(WARN_QUESTIONS);
  if (attemptsRes.error) warnings.push(WARN_ATTEMPTS);
  if (studentsRes.error) warnings.push(WARN_STUDENTS);

  const maxAttemptsRaw = Number(raw.max_attempts ?? 1);
  const meta: QuizReportMeta = {
    id: raw.id,
    title: raw.title,
    description: raw.description ?? null,
    pass_percent: Number(raw.pass_percent ?? 0),
    is_published: Boolean(raw.is_published),
    max_attempts: maxAttemptsRaw > 0 ? maxAttemptsRaw : 1,
    time_limit_minutes: raw.time_limit_minutes ?? null,
    created_at: raw.created_at ?? null,
  };

  const report = buildQuizReport({
    quiz: { pass_percent: meta.pass_percent, max_attempts: meta.max_attempts },
    questions: ((questionsRes.data as RawQuestionRow[] | null) ?? []).map(normalizeQuestion),
    students: studentsRes.students,
    attempts: attemptsRes.rows.map(normalizeAttempt),
  });

  return {
    source: "database",
    course: { id: course.id, title: course.title },
    quiz: meta,
    report,
    warnings,
    generatedAt: new Date().toISOString(),
  };
}

/* ============================================================
//  تقرير واجب
// ============================================================ */

export async function getAssignmentReportPayload(
  assignmentId: string,
  ownerId: string | null,
): Promise<AssignmentReportPayload | null> {
  if (!isSupabaseConfigured()) return getDemoAssignmentReportPayload(assignmentId, ownerId);
  if (!assignmentId) return null;

  const supabase = await createClient();
  const { data: row } = await supabase
    .from("assignments")
    .select("*, course:courses!assignments_course_id_fkey(id, title, status, teacher_id)")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!row) return null;

  type RawAssignmentRow = {
    id: string;
    title: string;
    description?: string | null;
    due_at?: string | null;
    max_grade?: number | string | null;
    is_published?: boolean | null;
    created_at?: string | null;
  };
  const raw = row as unknown as RawAssignmentRow & {
    course: RawCourseJoin | RawCourseJoin[] | null;
  };
  const course = pickOne(raw.course);
  if (!course) return null;
  if (ownerId !== null && course.teacher_id !== ownerId) return null;

  const [subsRes, studentsRes] = await Promise.all([
    fetchAllPages<RawSubmissionRow>((from, to) =>
      supabase
        .from("assignment_submissions")
        .select("id, assignment_id, student_id, submitted_at, grade, feedback, reviewed_at")
        .eq("assignment_id", assignmentId)
        .order("submitted_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    loadCourseStudents(supabase, course.id),
  ]);

  const warnings: string[] = [];
  if (subsRes.error) warnings.push(WARN_SUBMISSIONS);
  if (studentsRes.error) warnings.push(WARN_STUDENTS);

  const meta: AssignmentReportMeta = {
    id: raw.id,
    title: raw.title,
    description: raw.description ?? null,
    max_grade: Number(raw.max_grade ?? 0),
    is_published: Boolean(raw.is_published),
    due_at: raw.due_at ?? null,
    created_at: raw.created_at ?? null,
  };

  const report = buildAssignmentReport({
    assignment: { max_grade: meta.max_grade, due_at: meta.due_at },
    students: studentsRes.students,
    submissions: subsRes.rows.map(normalizeSubmission),
    now: new Date().toISOString(),
  });

  return {
    source: "database",
    course: { id: course.id, title: course.title },
    assignment: meta,
    report,
    warnings,
    generatedAt: new Date().toISOString(),
  };
}

/* ============================================================
//  تقرير الكورس الشامل
// ============================================================ */

export async function getCourseReportPayload(
  courseId: string,
  ownerId: string | null,
): Promise<CourseReportPayload | null> {
  if (!isSupabaseConfigured()) return getDemoCourseReportPayload(courseId, ownerId);
  if (!courseId) return null;

  const supabase = await createClient();
  const { data: courseRow } = await supabase
    .from("courses")
    .select("id, title, status, teacher_id")
    .eq("id", courseId)
    .maybeSingle();
  if (!courseRow) return null;
  const course = courseRow as {
    id: string;
    title: string;
    status: CourseStatus;
    teacher_id: string;
  };
  if (ownerId !== null && course.teacher_id !== ownerId) return null;

  const [quizzesRes, assignmentsRes, studentsRes] = await Promise.all([
    supabase
      .from("quizzes")
      .select("id, title, pass_percent, max_attempts, is_published, position, created_at")
      .eq("course_id", courseId)
      .eq("is_published", true)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(500),
    supabase
      .from("assignments")
      .select("id, title, max_grade, due_at, is_published, position, created_at")
      .eq("course_id", courseId)
      .eq("is_published", true)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(500),
    loadCourseStudents(supabase, courseId),
  ]);

  const warnings: string[] = [];
  if (quizzesRes.error || assignmentsRes.error) warnings.push(WARN_ASSESSMENTS);
  if (studentsRes.error) warnings.push(WARN_STUDENTS);

  type RawQuizRow = {
    id: string;
    title: string;
    pass_percent?: number | string | null;
    max_attempts?: number | string | null;
    is_published?: boolean | null;
    position?: number | null;
    created_at?: string | null;
  };
  type RawAssignmentListRow = {
    id: string;
    title: string;
    max_grade?: number | string | null;
    due_at?: string | null;
    is_published?: boolean | null;
    position?: number | null;
    created_at?: string | null;
  };

  const quizRows = (quizzesRes.data as RawQuizRow[] | null) ?? [];
  const assignmentRows = (assignmentsRes.data as RawAssignmentListRow[] | null) ?? [];
  const quizIds = Array.from(new Set(quizRows.map((q) => q.id)));
  const assignmentIds = Array.from(new Set(assignmentRows.map((a) => a.id)));

  const [attemptsRes, subsRes] = await Promise.all([
    quizIds.length
      ? fetchAllPages<RawAttemptRow>((from, to) =>
          supabase
            .from("quiz_attempts")
            .select("*")
            .in("quiz_id", quizIds)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .range(from, to),
        )
      : Promise.resolve({ rows: [] as RawAttemptRow[], error: null }),
    assignmentIds.length
      ? fetchAllPages<RawSubmissionRow>((from, to) =>
          supabase
            .from("assignment_submissions")
            .select("id, assignment_id, student_id, submitted_at, grade, feedback, reviewed_at")
            .in("assignment_id", assignmentIds)
            .order("submitted_at", { ascending: true })
            .order("id", { ascending: true })
            .range(from, to),
        )
      : Promise.resolve({ rows: [] as RawSubmissionRow[], error: null }),
  ]);
  if (attemptsRes.error) warnings.push(WARN_ATTEMPTS);
  if (subsRes.error) warnings.push(WARN_SUBMISSIONS);

  const quizzes = quizRows.map((q) => ({
    id: q.id,
    title: q.title,
    pass_percent: Number(q.pass_percent ?? 0),
    max_attempts: Number(q.max_attempts ?? 1) > 0 ? Number(q.max_attempts) : 1,
    is_published: true,
  }));
  const assignments = assignmentRows.map((a) => ({
    id: a.id,
    title: a.title,
    max_grade: Number(a.max_grade ?? 0),
    is_published: true,
    due_at: a.due_at ?? null,
  }));

  const report = buildCourseReport({
    students: studentsRes.students,
    quizzes,
    assignments,
    quizAttempts: attemptsRes.rows.map(normalizeAttempt),
    submissions: subsRes.rows.map(normalizeSubmission),
    now: new Date().toISOString(),
  });

  return {
    source: "database",
    course: { id: course.id, title: course.title, status: course.status },
    quizzes,
    assignments,
    report,
    warnings,
    generatedAt: new Date().toISOString(),
  };
}

/* ============================================================
//  قوائم الكورسات لصفحات فهرس التقارير
// ============================================================ */

async function listReportCourses(teacherId: string | null): Promise<ReportCourseList> {
  if (!isSupabaseConfigured()) return listDemoReportCourses(teacherId);
  const supabase = await createClient();

  let query = supabase
    .from("courses")
    .select("id, title, status")
    .order("created_at", { ascending: false });
  if (teacherId !== null) query = query.eq("teacher_id", teacherId);
  const { data, error } = await query;
  if (error || !data) return { demoMode: false, courses: [] };

  const rows = data as Array<{ id: string; title: string; status: CourseStatus }>;
  if (rows.length === 0) return { demoMode: false, courses: [] };
  const ids = rows.map((c) => c.id);

  type RawAssessmentRef = {
    id: string;
    course_id: string;
    title: string;
    is_published?: boolean | null;
  };

  const [enr, qz, asg] = await Promise.all([
    fetchAllPages<{ id: string; course_id: string }>((from, to) =>
      supabase
        .from("enrollments")
        .select("id, course_id")
        .in("course_id", ids)
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllPages<RawAssessmentRef>((from, to) =>
      supabase
        .from("quizzes")
        .select("id, course_id, title, is_published, position, created_at")
        .in("course_id", ids)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllPages<RawAssessmentRef>((from, to) =>
      supabase
        .from("assignments")
        .select("id, course_id, title, is_published, position, created_at")
        .in("course_id", ids)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
  ]);

  const tally = (
    items: Array<{ course_id: string; is_published?: boolean | null }>,
  ): Map<string, number> => {
    const m = new Map<string, number>();
    for (const item of items) {
      if (!item.is_published) continue;
      m.set(item.course_id, (m.get(item.course_id) ?? 0) + 1);
    }
    return m;
  };
  const enrCount = new Map<string, number>();
  for (const row of enr.rows) enrCount.set(row.course_id, (enrCount.get(row.course_id) ?? 0) + 1);
  const qzCount = tally(qz.rows);
  const asgCount = tally(asg.rows);

  const courses: ReportCourseCard[] = rows.map((c) => ({
    id: c.id,
    title: c.title,
    status: c.status,
    studentsCount: enrCount.get(c.id) ?? 0,
    quizzesCount: qzCount.get(c.id) ?? 0,
    assignmentsCount: asgCount.get(c.id) ?? 0,
    quizzes: qz.rows
      .filter((q) => q.course_id === c.id)
      .map((q) => ({ id: q.id, title: q.title, is_published: Boolean(q.is_published) })),
    assignments: asg.rows
      .filter((a) => a.course_id === c.id)
      .map((a) => ({ id: a.id, title: a.title, is_published: Boolean(a.is_published) })),
  }));

  return { demoMode: false, courses };
}

export async function getReportCoursesForTeacher(teacherId: string): Promise<ReportCourseList> {
  return listReportCourses(teacherId);
}

export async function getReportCoursesForAdmin(): Promise<ReportCourseList> {
  return listReportCourses(null);
}

/* ============================================================
//  تصدير CSV (Excel) — بيستخدمه راوت المدرس وراوت الأدمن
// ============================================================ */

function safeFilePart(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 48);
  return cleaned || "report";
}

export async function buildReportExportResponse(
  request: Request,
  ownerId: string | null,
): Promise<Response> {
  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "";
  const id = url.searchParams.get("id") ?? "";
  const generatedAt = new Date().toISOString();

  let csv: string | null = null;
  let filename = "ufuq-report.csv";

  if (type === "quiz") {
    const payload = await getQuizReportPayload(id, ownerId);
    if (payload) {
      csv = buildQuizReportCsv({
        meta: {
          courseTitle: payload.course.title,
          generatedAt,
          warnings: payload.warnings,
          isDemo: payload.source === "demo",
        },
        quiz: {
          title: payload.quiz.title,
          pass_percent: payload.quiz.pass_percent,
          is_published: payload.quiz.is_published,
          max_attempts: payload.quiz.max_attempts,
        },
        report: payload.report,
      });
      filename = `ufuq-quiz-report-${safeFilePart(payload.quiz.id)}.csv`;
    }
  } else if (type === "assignment") {
    const payload = await getAssignmentReportPayload(id, ownerId);
    if (payload) {
      csv = buildAssignmentReportCsv({
        meta: {
          courseTitle: payload.course.title,
          generatedAt,
          warnings: payload.warnings,
          isDemo: payload.source === "demo",
        },
        assignment: {
          title: payload.assignment.title,
          max_grade: payload.assignment.max_grade,
          due_at: payload.assignment.due_at,
          is_published: payload.assignment.is_published,
        },
        report: payload.report,
      });
      filename = `ufuq-assignment-report-${safeFilePart(payload.assignment.id)}.csv`;
    }
  } else if (type === "course") {
    const payload = await getCourseReportPayload(id, ownerId);
    if (payload) {
      csv = buildCourseReportCsv({
        meta: {
          courseTitle: payload.course.title,
          generatedAt,
          warnings: payload.warnings,
          isDemo: payload.source === "demo",
        },
        quizzes: payload.quizzes.map((q) => ({ title: q.title, pass_percent: q.pass_percent })),
        assignments: payload.assignments.map((a) => ({ title: a.title, max_grade: a.max_grade })),
        report: payload.report,
      });
      filename = `ufuq-course-report-${safeFilePart(payload.course.id)}.csv`;
    }
  }

  if (csv === null) {
    return new Response("التقرير غير موجود أو غير مسموح لك بالوصول إليه.", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    });
  }

  return new Response(`\uFEFF${csv}`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
