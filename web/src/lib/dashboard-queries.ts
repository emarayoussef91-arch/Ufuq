import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { DEMO_USERS } from "@/lib/demo-auth";
import { demoCategories, demoCourseDetails, demoCourses, demoTeachers } from "@/lib/demo-data";
import { getStudentProgressSummary, type CourseProgressSummary } from "@/lib/progress";
import type {
  Assignment,
  AssignmentSubmission,
  Coupon,
  Course,
  CourseDetail,
  CourseStatus,
  EnrollmentWithCourse,
  Lesson,
  LiveSession,
  Order,
  OrderWithCourse,
  Payout,
  Quiz,
  QuizAttempt,
  QuizQuestion,
  Section,
  TeacherAssignmentRow,
  TeacherEarnings,
  TeacherQuizRow,
} from "@/lib/types";

const DEMO_STUDENT_ID = DEMO_USERS.student.userId;
const DEMO_TEACHER_ID = DEMO_USERS.teacher.userId;

// ============================================================
//  بيانات تجريبية (تشتغل لما Supabase مش متظبط)
// ============================================================

function demoCourseCard(index: number) {
  return demoCourses[index];
}

export const demoStudentOrders: Array<Order & { course: { id: string; title: string; slug: string; thumbnail_url: string | null } | null }> = [
  {
    id: "demo-order-1",
    student_id: DEMO_STUDENT_ID,
    course_id: demoCourses[1].id,
    coupon_code: null,
    amount: 550,
    commission_rate: 20,
    platform_fee: 110,
    teacher_share: 440,
    status: "pending",
    payment_method: "vodafone_cash",
    payment_reference: "01012345678",
    receipt_url: null,
    notes: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: "2026-12-20T10:00:00Z",
    course: { id: demoCourses[1].id, title: demoCourses[1].title, slug: demoCourses[1].slug, thumbnail_url: null },
  },
  {
    id: "demo-order-2",
    student_id: DEMO_STUDENT_ID,
    course_id: demoCourses[0].id,
    coupon_code: null,
    amount: 650,
    commission_rate: 20,
    platform_fee: 130,
    teacher_share: 520,
    status: "paid",
    payment_method: "instapay",
    payment_reference: "INV-88213",
    receipt_url: null,
    notes: null,
    reviewed_by: DEMO_USERS.admin.userId,
    reviewed_at: "2026-12-10T12:00:00Z",
    created_at: "2026-12-09T10:00:00Z",
    course: { id: demoCourses[0].id, title: demoCourses[0].title, slug: demoCourses[0].slug, thumbnail_url: null },
  },
];

const demoAdminOrders: OrderWithCourse[] = [
  ...demoStudentOrders,
  {
    id: "demo-order-3",
    student_id: "dddddddd-dddd-dddd-dddd-dddddddddd02",
    course_id: demoCourses[2].id,
    coupon_code: null,
    amount: 400,
    commission_rate: 20,
    platform_fee: 80,
    teacher_share: 320,
    status: "pending",
    payment_method: "instapay",
    payment_reference: "INV-90231",
    receipt_url: null,
    notes: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: "2026-12-21T09:00:00Z",
    course: { id: demoCourses[2].id, title: demoCourses[2].title, slug: demoCourses[2].slug, thumbnail_url: null },
    student: { id: "dddddddd-dddd-dddd-dddd-dddddddddd02", full_name: "مريم حسن", email: "maryam@example.com", phone: "01100000002" },
  },
];

const demoAdminCourses: Array<
  Course & {
    teacher_name: string | null;
    lessons_count: number;
    sections_count: number;
    empty_sections_count: number;
    missing_duration_count: number;
  }
> = [
  ...demoCourseDetails.map((c) => {
    const allLessons = c.sections.flatMap((s) => s.lessons);
    return {
      ...c,
      teacher_name: c.teacher?.full_name ?? null,
      lessons_count: allLessons.length,
      sections_count: c.sections.length,
      empty_sections_count: c.sections.filter((s) => s.lessons.length === 0).length,
      missing_duration_count: allLessons.filter((l) => l.type === "video" && !(l.duration_seconds && l.duration_seconds > 0)).length,
    };
  }),
  {
    ...demoCourses[4],
    id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1",
    slug: "organic-chemistry-pending",
    title: "الكيمياء العضوية — مراجعة ليلة الامتحان",
    status: "pending_review",
    published_at: null,
    teacher_name: "سارة علي",
    lessons_count: 4,
    sections_count: 2,
    empty_sections_count: 0,
    missing_duration_count: 0,
  },
  {
    ...demoCourses[5],
    id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2",
    slug: "arabic-grammar-pending",
    title: "النحو والبلاغة — تأسيس من الصفر",
    status: "pending_review",
    published_at: null,
    teacher_name: "أحمد محمود",
    lessons_count: 0,
    sections_count: 0,
    empty_sections_count: 0,
    missing_duration_count: 0,
  },
];

const demoAdminTeachers: Array<{
  id: string;
  full_name: string;
  email: string | null;
  subject: string | null;
  bio: string | null;
  experience_years: number | null;
  commission_rate: number;
  is_approved: boolean;
  payout_method: string | null;
  payout_details: string | null;
}> = [
  ...demoTeachers.map((t) => ({
    id: t.id,
    full_name: t.full_name,
    email: null,
    subject: t.subject,
    bio: t.bio,
    experience_years: t.experience_years,
    commission_rate: 20,
    is_approved: t.is_approved,
    payout_method: "vodafone_cash",
    payout_details: "010xxxxxxxx",
  })),
  {
    id: "55555555-5555-5555-5555-555555555555",
    full_name: "كريم سعيد",
    email: null,
    subject: "الكيمياء",
    bio: "مدرس كيمياء للثانوية العامة بخبرة 7 سنين.",
    experience_years: 7,
    commission_rate: 20,
    is_approved: false,
    payout_method: "instapay",
    payout_details: "karim@instapay",
  },
];

// ============================================================
//  الطالب
// ============================================================

export async function getStudentDashboard(userId: string): Promise<{
  enrollments: EnrollmentWithCourse[];
  orders: OrderWithCourse[];
  progress: Record<string, CourseProgressSummary>;
}> {
  if (!isSupabaseConfigured()) {
    const enrollments: EnrollmentWithCourse[] = demoCourses.slice(0, 2).map((c, i) => ({
      id: `demo-enr-${i + 1}`,
      student_id: DEMO_STUDENT_ID,
      course_id: c.id,
      order_id: null,
      created_at: "2026-12-10T12:00:00Z",
      course: {
        id: c.id,
        title: c.title,
        slug: c.slug,
        thumbnail_url: c.thumbnail_url,
        category_id: c.category_id,
        teacher_id: c.teacher_id,
        price: c.price,
        published_at: c.published_at,
      },
    }));
    const progress: Record<string, CourseProgressSummary> = {};
    for (const e of enrollments) {
      const detail = demoCourseDetails.find((d) => d.id === e.course_id);
      const total = detail ? detail.sections.reduce((n, s) => n + s.lessons.length, 0) : 0;
      progress[e.course_id] = { total, completed: 0, percent: 0 };
    }
    return { enrollments, orders: demoStudentOrders, progress };
  }

  const supabase = await createClient();
  const [{ data: enr }, { data: orders }] = await Promise.all([
    supabase
      .from("enrollments")
      .select("id, student_id, course_id, order_id, created_at, course:courses(id, title, slug, thumbnail_url, category_id, teacher_id, price, published_at)")
      .eq("student_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("orders")
      .select("*, course:courses(id, title, slug, thumbnail_url)")
      .eq("student_id", userId)
      .order("created_at", { ascending: false }),
  ]);

  const enrollments = (enr as unknown as EnrollmentWithCourse[] | null) ?? [];
  const progress = await getStudentProgressSummary(
    userId,
    Array.from(new Set(enrollments.map((e) => e.course_id).filter(Boolean))),
  );

  return {
    enrollments,
    orders: (orders as unknown as OrderWithCourse[] | null) ?? [],
    progress,
  };
}

export async function getStudentOrders(userId: string): Promise<OrderWithCourse[]> {
  if (!isSupabaseConfigured()) return demoStudentOrders as OrderWithCourse[];

  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select("*, course:courses(id, title, slug, thumbnail_url)")
    .eq("student_id", userId)
    .order("created_at", { ascending: false });
  return (data as unknown as OrderWithCourse[] | null) ?? [];
}

export async function getStudentOrderDetail(
  orderId: string,
  userId: string,
): Promise<(OrderWithCourse & { receipt_signed_url?: string | null }) | null> {
  if (!isSupabaseConfigured()) {
    const o = demoStudentOrders.find((x) => x.id === orderId);
    return o ? { ...(o as OrderWithCourse), receipt_signed_url: null } : null;
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select("*, course:courses(id, title, slug, thumbnail_url)")
    .eq("id", orderId)
    .eq("student_id", userId)
    .maybeSingle();
  if (!data) return null;

  const row = data as unknown as OrderWithCourse;
  let signed: string | null = null;
  if (row.receipt_url) {
    const { data: s } = await supabase.storage.from("receipts").createSignedUrl(row.receipt_url, 60 * 30);
    signed = s?.signedUrl ?? null;
  }
  return { ...row, receipt_signed_url: signed };
}

// ============================================================
//  المدرس
// ============================================================

export async function getTeacherOverview(teacherId: string): Promise<{
  courses: Course[];
  earnings: TeacherEarnings;
  payouts: Payout[];
}> {
  if (!isSupabaseConfigured()) {
    return {
      courses: demoCourses.filter((c) => c.teacher_id === DEMO_TEACHER_ID),
      earnings: { teacher_id: DEMO_TEACHER_ID, total_earned: 0, paid_orders: 0, total_paid_out: 0, balance: 0 },
      payouts: [],
    };
  }

  const supabase = await createClient();
  const [{ data: courses }, { data: earnings }, { data: payouts }] = await Promise.all([
    supabase.from("courses").select("*").eq("teacher_id", teacherId).order("created_at", { ascending: false }),
    supabase.from("teacher_earnings").select("*").eq("teacher_id", teacherId).maybeSingle(),
    supabase.from("payouts").select("*").eq("teacher_id", teacherId).order("created_at", { ascending: false }),
  ]);

  return {
    courses: (courses as Course[] | null) ?? [],
    earnings:
      (earnings as TeacherEarnings | null) ?? {
        teacher_id: teacherId,
        total_earned: 0,
        paid_orders: 0,
        total_paid_out: 0,
        balance: 0,
      },
    payouts: (payouts as Payout[] | null) ?? [],
  };
}

export async function getTeacherCourseForEdit(
  courseId: string,
  teacherId: string,
): Promise<{ course: Course; sections: Array<Section & { lessons: Lesson[] }> } | null> {
  if (!isSupabaseConfigured()) {
    const detail = demoCourseDetails.find((c) => c.id === courseId && c.teacher_id === DEMO_TEACHER_ID);
    if (!detail) return null;
    return {
      course: detail,
      sections: detail.sections.map((s) => ({
        ...s,
        lessons: s.lessons.map((l) => ({
          ...l,
          video_url: null,
          content_url: null,
          text_content: "محتوى تجريبي — اربط Supabase لعرض المحتوى الحقيقي.",
        })),
      })),
    };
  }

  const supabase = await createClient();
  const { data: course } = await supabase
    .from("courses")
    .select("*")
    .eq("id", courseId)
    .eq("teacher_id", teacherId)
    .maybeSingle();
  if (!course) return null;

  const [{ data: sections }, { data: lessons }] = await Promise.all([
    supabase.from("sections").select("*").eq("course_id", courseId).order("position"),
    supabase.from("lessons").select("*").eq("course_id", courseId).order("position"),
  ]);

  const allLessons = (lessons as Lesson[] | null) ?? [];
  const built = ((sections as Section[] | null) ?? []).map((sec) => ({
    ...sec,
    lessons: allLessons.filter((l) => l.section_id === sec.id),
  }));
  return { course: course as Course, sections: built };
}

export async function getTeacherLiveSessions(courseId: string): Promise<LiveSession[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data: sessionRows, error } = await supabase
    .from("live_sessions")
    .select("*")
    .eq("course_id", courseId)
    .order("start_at", { ascending: true });
  if (error || !sessionRows) return [];
  const sessions = sessionRows as LiveSession[];
  if (sessions.length === 0) return [];

  const { data: linkRows } = await supabase
    .from("live_session_links")
    .select("session_id, zoom_link, passcode")
    .in("session_id", sessions.map((s) => s.id));
  const links = new Map(
    ((linkRows as Array<{ session_id: string; zoom_link: string; passcode: string | null }> | null) ?? []).map((l) => [
      l.session_id,
      l,
    ]),
  );
  return sessions.map((s) => ({
    ...s,
    zoom_link: links.get(s.id)?.zoom_link ?? null,
    passcode: links.get(s.id)?.passcode ?? null,
  }));
}

export async function getTeacherAssignments(courseId: string): Promise<TeacherAssignmentRow[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("assignments")
    .select("*")
    .eq("course_id", courseId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: false });
  if (error || !rows) return [];
  const list = rows as Assignment[];
  if (list.length === 0) return [];

  const { data: subRows } = await supabase
    .from("assignment_submissions")
    .select("assignment_id, reviewed_at")
    .in(
      "assignment_id",
      list.map((a) => a.id),
    );
  const total = new Map<string, number>();
  const reviewed = new Map<string, number>();
  for (const s of (subRows ?? []) as Array<{ assignment_id: string; reviewed_at: string | null }>) {
    total.set(s.assignment_id, (total.get(s.assignment_id) ?? 0) + 1);
    if (s.reviewed_at) reviewed.set(s.assignment_id, (reviewed.get(s.assignment_id) ?? 0) + 1);
  }

  return list.map((a) => ({
    ...a,
    max_grade: Number(a.max_grade),
    submissions_count: total.get(a.id) ?? 0,
    reviewed_count: reviewed.get(a.id) ?? 0,
  }));
}

export type TeacherAssignmentDetail = {
  assignment: Assignment;
  course: { id: string; title: string; slug: string; status: CourseStatus };
  /** رابط مؤقت لمرفق المدرس (لو موجود) */
  attachmentUrl: string | null;
  submissions: Array<
    AssignmentSubmission & {
      student_name: string;
      student_email: string | null;
      /** رابط مؤقت لملف تسليم الطالب (لو موجود) */
      fileUrl: string | null;
    }
  >;
};

export async function getTeacherAssignmentDetail(
  assignmentId: string,
  teacherId: string,
): Promise<TeacherAssignmentDetail | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();

  const { data: row } = await supabase
    .from("assignments")
    .select("*, course:courses!assignments_course_id_fkey(id, title, slug, status, teacher_id)")
    .eq("id", assignmentId)
    .maybeSingle();
  if (!row) return null;

  type RawCourse = { id: string; title: string; slug: string; status: CourseStatus; teacher_id: string };
  type RawAssignment = Assignment & { course: RawCourse | RawCourse[] | null };
  const raw = row as unknown as RawAssignment;
  const courseRaw = Array.isArray(raw.course) ? raw.course[0] : raw.course;
  if (!courseRaw || courseRaw.teacher_id !== teacherId) return null;

  const { course: _course, ...rest } = raw;
  const assignment: Assignment = { ...(rest as Assignment), max_grade: Number((rest as Assignment).max_grade) };
  const course = { id: courseRaw.id, title: courseRaw.title, slug: courseRaw.slug, status: courseRaw.status };

  let attachmentUrl: string | null = null;
  if (assignment.attachment_url) {
    if (/^https?:\/\//i.test(assignment.attachment_url)) {
      attachmentUrl = assignment.attachment_url;
    } else {
      const { data: signed } = await supabase.storage
        .from("course-files")
        .createSignedUrl(assignment.attachment_url, 60 * 60 * 4);
      attachmentUrl = signed?.signedUrl ?? null;
    }
  }

  const { data: subRows } = await supabase
    .from("assignment_submissions")
    .select("*, student:profiles!assignment_submissions_student_id_fkey(full_name, email)")
    .eq("assignment_id", assignmentId)
    .order("submitted_at", { ascending: false })
    .limit(300);

  type RawSub = AssignmentSubmission & {
    student: { full_name: string; email: string | null } | Array<{ full_name: string; email: string | null }> | null;
  };
  const rawSubs = (subRows as RawSub[] | null) ?? [];

  // روابط مؤقتة (ساعة) لملفات تسليمات الطلبة
  const paths = rawSubs.map((s) => s.file_url).filter((p): p is string => typeof p === "string" && p.length > 0);
  const urlByPath = new Map<string, string>();
  if (paths.length > 0) {
    try {
      const { data: signed } = await supabase.storage
        .from("assignment-files")
        .createSignedUrls(Array.from(new Set(paths)), 3600);
      for (const s of (signed ?? []) as Array<{ path?: string | null; signedUrl?: string | null }>) {
        if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
      }
    } catch {
      // الروابط اختيارية
    }
  }

  const submissions = rawSubs.map((s) => {
    const st = Array.isArray(s.student) ? s.student[0] : s.student;
    const { student: _student, ...restSub } = s;
    const sub = restSub as AssignmentSubmission;
    return {
      ...sub,
      grade: sub.grade === null || sub.grade === undefined ? null : Number(sub.grade),
      student_name: st?.full_name ?? "طالب",
      student_email: st?.email ?? null,
      fileUrl: sub.file_url ? urlByPath.get(sub.file_url) ?? null : null,
    };
  });

  return { assignment, course, attachmentUrl, submissions };
}

export async function getTeacherQuizzes(courseId: string): Promise<TeacherQuizRow[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data: quizRows } = await supabase
    .from("quizzes")
    .select("*")
    .eq("course_id", courseId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  const rows = (quizRows as Quiz[] | null) ?? [];
  if (rows.length === 0) return [];

  const ids = rows.map((q) => q.id);
  const [{ data: questionRows }, { data: attemptRows }] = await Promise.all([
    supabase.from("quiz_questions").select("quiz_id").in("quiz_id", ids),
    supabase.from("quiz_attempts").select("quiz_id, passed").in("quiz_id", ids),
  ]);

  const qCount = new Map<string, number>();
  for (const r of (questionRows ?? []) as Array<{ quiz_id: string }>) {
    qCount.set(r.quiz_id, (qCount.get(r.quiz_id) ?? 0) + 1);
  }
  const aCount = new Map<string, number>();
  const pCount = new Map<string, number>();
  for (const r of (attemptRows ?? []) as Array<{ quiz_id: string; passed: boolean }>) {
    aCount.set(r.quiz_id, (aCount.get(r.quiz_id) ?? 0) + 1);
    if (r.passed) pCount.set(r.quiz_id, (pCount.get(r.quiz_id) ?? 0) + 1);
  }

  return rows.map((q) => ({
    ...q,
    questions_count: qCount.get(q.id) ?? 0,
    attempts_count: aCount.get(q.id) ?? 0,
    pass_count: pCount.get(q.id) ?? 0,
  }));
}

export type TeacherQuizDetail = {
  quiz: Quiz;
  course: { id: string; title: string; slug: string; status: CourseStatus };
  questions: QuizQuestion[];
  attempts: Array<
    QuizAttempt & {
      student_name: string;
      student_email: string | null;
      /** روابط مؤقتة لملفات الإجابات المقالية: question_id → signed url */
      file_urls: Record<string, string>;
    }
  >;
};

export async function getTeacherQuizDetail(quizId: string, teacherId: string): Promise<TeacherQuizDetail | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();

  const { data: quizRow } = await supabase
    .from("quizzes")
    .select("*, course:courses!quizzes_course_id_fkey(id, title, slug, status, teacher_id)")
    .eq("id", quizId)
    .maybeSingle();
  if (!quizRow) return null;

  type RawQuiz = Quiz & {
    course:
      | { id: string; title: string; slug: string; status: CourseStatus; teacher_id: string }
      | Array<{ id: string; title: string; slug: string; status: CourseStatus; teacher_id: string }>
      | null;
  };
  const raw = quizRow as unknown as RawQuiz;
  const courseRaw = Array.isArray(raw.course) ? raw.course[0] : raw.course;
  if (!courseRaw || courseRaw.teacher_id !== teacherId) return null;

  const { course: _course, ...quizRest } = raw;
  const quiz = quizRest as Quiz;
  const course = { id: courseRaw.id, title: courseRaw.title, slug: courseRaw.slug, status: courseRaw.status };

  const [{ data: questionRows }, { data: attemptRows }] = await Promise.all([
    supabase.from("quiz_questions").select("*").eq("quiz_id", quizId).order("position", { ascending: true }).order("created_at", { ascending: true }),
    supabase
      .from("quiz_attempts")
      .select("*, student:profiles!quiz_attempts_student_id_fkey(full_name, email)")
      .eq("quiz_id", quizId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const questions = ((questionRows as QuizQuestion[] | null) ?? []).map((q) => ({
    ...q,
    question_type: q.question_type === "essay" ? ("essay" as const) : ("mcq" as const),
    options: Array.isArray(q.options) ? q.options : [],
  }));

  type RawAttempt = QuizAttempt & {
    student: { full_name: string; email: string | null } | Array<{ full_name: string; email: string | null }> | null;
  };
  const rawAttempts = (attemptRows as RawAttempt[] | null) ?? [];

  // روابط مؤقتة (ساعة) لملفات إجابات الأسئلة المقالية عشان المدرس يراجعها
  const allPaths: string[] = [];
  for (const a of rawAttempts) {
    const files = a.answer_files;
    if (files && typeof files === "object") {
      for (const p of Object.values(files)) {
        if (typeof p === "string" && p) allPaths.push(p);
      }
    }
  }
  const urlByPath = new Map<string, string>();
  if (allPaths.length > 0) {
    try {
      const { data: signed } = await supabase.storage
        .from("quiz-answers")
        .createSignedUrls(Array.from(new Set(allPaths)), 3600);
      for (const s of (signed ?? []) as Array<{ path?: string | null; signedUrl?: string | null }>) {
        if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
      }
    } catch {
      // الروابط اختيارية
    }
  }

  const attempts = rawAttempts.map((a) => {
    const st = Array.isArray(a.student) ? a.student[0] : a.student;
    const { student: _student, ...rest } = a;
    const fileUrls: Record<string, string> = {};
    const files = (rest as QuizAttempt).answer_files;
    if (files && typeof files === "object") {
      for (const [qid, p] of Object.entries(files)) {
        if (typeof p === "string" && urlByPath.has(p)) fileUrls[qid] = urlByPath.get(p) as string;
      }
    }
    return {
      ...(rest as QuizAttempt),
      answers: (rest as QuizAttempt).answers ?? {},
      answer_files: files ?? {},
      essay_scores: (rest as QuizAttempt).essay_scores ?? {},
      results_released: Boolean((rest as QuizAttempt).results_released),
      student_name: st?.full_name ?? "طالب",
      student_email: st?.email ?? null,
      file_urls: fileUrls,
    };
  });

  return { quiz, course, questions, attempts };
}

export async function getTeacherProfileData(teacherId: string) {
  if (!isSupabaseConfigured()) {
    const t = demoTeachers.find((x) => x.id === DEMO_TEACHER_ID);
    return {
      bio: t?.bio ?? "",
      subject: t?.subject ?? "",
      experience_years: t?.experience_years ?? 0,
      payout_method: "vodafone_cash",
      payout_details: "010xxxxxxxx",
      is_approved: true,
      commission_rate: 20,
    };
  }
  const supabase = await createClient();
  const { data } = await supabase.from("teacher_profiles").select("*").eq("id", teacherId).maybeSingle();
  return {
    bio: (data?.bio as string | null) ?? "",
    subject: (data?.subject as string | null) ?? "",
    experience_years: (data?.experience_years as number | null) ?? 0,
    payout_method: (data?.payout_method as string | null) ?? "",
    payout_details: (data?.payout_details as string | null) ?? "",
    is_approved: Boolean(data?.is_approved),
    commission_rate: Number(data?.commission_rate ?? 20),
  };
}

// ============================================================
//  الإدارة
// ============================================================

export async function getAdminOverview() {
  if (!isSupabaseConfigured()) {
    return {
      pendingOrders: demoAdminOrders.filter((o) => o.status === "pending").length,
      pendingCourses: demoAdminCourses.filter((c) => c.status === "pending_review").length,
      pendingTeachers: demoAdminTeachers.filter((t) => !t.is_approved).length,
      publishedCourses: demoAdminCourses.filter((c) => c.status === "published").length,
      totalOrders: demoAdminOrders.length,
      paidOrders: demoAdminOrders.filter((o) => o.status === "paid").length,
    };
  }
  const supabase = await createClient();
  const [orders, courses, teachers] = await Promise.all([
    supabase.from("orders").select("id, status"),
    supabase.from("courses").select("id, status"),
    supabase.from("teacher_profiles").select("id, is_approved"),
  ]);
  const o = (orders.data ?? []) as Array<{ status: string }>;
  const c = (courses.data ?? []) as Array<{ status: string }>;
  const t = (teachers.data ?? []) as Array<{ is_approved: boolean }>;
  return {
    pendingOrders: o.filter((x) => x.status === "pending").length,
    pendingCourses: c.filter((x) => x.status === "pending_review").length,
    pendingTeachers: t.filter((x) => !x.is_approved).length,
    publishedCourses: c.filter((x) => x.status === "published").length,
    totalOrders: o.length,
    paidOrders: o.filter((x) => x.status === "paid").length,
  };
}

export type AdminTeacherRow = {
  id: string;
  full_name: string;
  email: string | null;
  subject: string | null;
  bio: string | null;
  experience_years: number | null;
  commission_rate: number;
  is_approved: boolean;
  payout_method: string | null;
  payout_details: string | null;
};

export async function getAdminTeachers(): Promise<AdminTeacherRow[]> {
  if (!isSupabaseConfigured()) return demoAdminTeachers;
  const supabase = await createClient();
  const { data } = await supabase
    .from("teacher_profiles")
    .select("commission_rate, is_approved, subject, bio, experience_years, payout_method, payout_details, profiles!teacher_profiles_id_fkey(id, full_name, email)")
    .order("is_approved", { ascending: true });
  const rows = (data ?? []) as unknown as Array<{
    commission_rate: number;
    is_approved: boolean;
    subject: string | null;
    bio: string | null;
    experience_years: number | null;
    payout_method: string | null;
    payout_details: string | null;
    profiles: { id: string; full_name: string; email: string | null } | { id: string; full_name: string; email: string | null }[] | null;
  }>;
  return rows.flatMap((row) => {
    const p = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    if (!p) return [];
    return [
      {
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        subject: row.subject,
        bio: row.bio,
        experience_years: row.experience_years,
        commission_rate: Number(row.commission_rate),
        is_approved: row.is_approved,
        payout_method: row.payout_method,
        payout_details: row.payout_details,
      },
    ];
  });
}

export type AdminCourseRow = Course & {
  teacher_name: string | null;
  lessons_count: number;
  sections_count: number;
  empty_sections_count: number;
  missing_duration_count: number;
};

export async function getAdminCourses(): Promise<AdminCourseRow[]> {
  if (!isSupabaseConfigured()) return demoAdminCourses;
  const supabase = await createClient();
  const { data } = await supabase
    .from("courses")
    .select("*, teacher:profiles!courses_teacher_id_fkey(full_name)")
    .order("created_at", { ascending: false });
  const rows = (data ?? []) as unknown as Array<Course & { teacher: { full_name: string } | { full_name: string }[] | null }>;
  const ids = rows.map((r) => r.id);

  const sectionsByCourse = new Map<string, string[]>();
  const lessonsByCourse = new Map<string, Array<{ section_id: string; type: string; duration_seconds: number | null }>>();

  if (ids.length > 0) {
    const [{ data: secs }, { data: less }] = await Promise.all([
      supabase.from("sections").select("id, course_id").in("course_id", ids),
      supabase.from("lessons").select("course_id, section_id, type, duration_seconds").in("course_id", ids),
    ]);
    for (const s of (secs ?? []) as Array<{ id: string; course_id: string }>) {
      const list = sectionsByCourse.get(s.course_id) ?? [];
      list.push(s.id);
      sectionsByCourse.set(s.course_id, list);
    }
    for (const l of (less ?? []) as Array<{ course_id: string; section_id: string; type: string; duration_seconds: number | null }>) {
      const list = lessonsByCourse.get(l.course_id) ?? [];
      list.push({ section_id: l.section_id, type: l.type, duration_seconds: l.duration_seconds });
      lessonsByCourse.set(l.course_id, list);
    }
  }

  return rows.map((row) => {
    const t = Array.isArray(row.teacher) ? row.teacher[0] : row.teacher;
    const { teacher: _teacher, ...rest } = row;
    const secIds = sectionsByCourse.get(row.id) ?? [];
    const lessList = lessonsByCourse.get(row.id) ?? [];
    const populatedSecs = new Set(lessList.map((l) => l.section_id));
    const emptySections = secIds.filter((sid) => !populatedSecs.has(sid)).length;
    const missingDuration = lessList.filter((l) => l.type === "video" && !(l.duration_seconds && l.duration_seconds > 0)).length;

    return {
      ...rest,
      teacher_name: t?.full_name ?? null,
      lessons_count: lessList.length,
      sections_count: secIds.length,
      empty_sections_count: emptySections,
      missing_duration_count: missingDuration,
    };
  });
}

export async function getAdminOrders(): Promise<Array<OrderWithCourse & { receipt_signed_url?: string | null }>> {
  if (!isSupabaseConfigured()) return demoAdminOrders;
  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select("*, course:courses(id, title, slug, thumbnail_url), student:profiles!orders_student_id_fkey(id, full_name, email, phone)")
    .order("created_at", { ascending: false });
  const rows = (data as unknown as OrderWithCourse[] | null) ?? [];

  // روابط مؤقتة لعرض الإيصالات (bucket خاص)
  return Promise.all(
    rows.map(async (row) => {
      if (!row.receipt_url) return { ...row, receipt_signed_url: null };
      const { data: signed } = await supabase.storage.from("receipts").createSignedUrl(row.receipt_url, 60 * 30);
      return { ...row, receipt_signed_url: signed?.signedUrl ?? null };
    }),
  );
}

export async function getAdminPayouts(): Promise<{
  balances: Array<{ teacher_id: string; full_name: string; total_earned: number; total_paid_out: number; balance: number }>;
  payouts: Array<Payout & { teacher_name: string | null }>;
}> {
  if (!isSupabaseConfigured()) {
    return {
      balances: demoAdminTeachers
        .filter((t) => t.is_approved)
        .map((t) => ({ teacher_id: t.id, full_name: t.full_name, total_earned: 0, total_paid_out: 0, balance: 0 })),
      payouts: [],
    };
  }

  const supabase = await createClient();
  const [{ data: earnings }, { data: payouts }] = await Promise.all([
    supabase.from("teacher_earnings").select("teacher_id, total_earned, total_paid_out, balance"),
    supabase.from("payouts").select("*, teacher:profiles!payouts_teacher_id_fkey(full_name)").order("created_at", { ascending: false }),
  ]);

  const rows = (earnings ?? []) as Array<{ teacher_id: string; total_earned: number; total_paid_out: number; balance: number }>;
  const teacherIds = rows.map((r) => r.teacher_id);
  const nameMap = new Map<string, string>();
  if (teacherIds.length) {
    const { data: profiles } = await supabase.from("profiles").select("id, full_name").in("id", teacherIds);
    for (const p of profiles ?? []) nameMap.set(p.id as string, p.full_name as string);
  }

  const payoutRows = (payouts ?? []) as unknown as Array<Payout & { teacher: { full_name: string } | { full_name: string }[] | null }>;
  return {
    balances: rows.map((r) => ({
      teacher_id: r.teacher_id,
      full_name: nameMap.get(r.teacher_id) ?? "مدرس",
      total_earned: Number(r.total_earned),
      total_paid_out: Number(r.total_paid_out),
      balance: Number(r.balance),
    })),
    payouts: payoutRows.map((p) => {
      const t = Array.isArray(p.teacher) ? p.teacher[0] : p.teacher;
      const { teacher: _teacher, ...rest } = p;
      return { ...rest, teacher_name: t?.full_name ?? null };
    }),
  };
}

export async function getAdminCoupons(): Promise<Coupon[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("coupons").select("*").order("created_at", { ascending: false });
  return (data as Coupon[] | null) ?? [];
}

export async function getCategoriesForAdmin() {
  if (!isSupabaseConfigured()) return demoCategories;
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, name, slug, icon").order("sort_order");
  return (data as Array<{ id: number; name: string; slug: string; icon: string | null }> | null) ?? [];
}
