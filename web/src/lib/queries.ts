import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { demoCategories, demoCourses, demoCourseDetails, demoTeachers } from "@/lib/demo-data";
import type {
  Category,
  Course,
  CourseCardData,
  CourseDetail,
  CourseQuizSummary,
  CourseTeacher,
  Lesson,
  LessonOutline,
  LiveSessionPublic,
  Profile,
  Section,
  SectionWithLessons,
  TeacherProfile,
} from "@/lib/types";

function first<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

type RawTeacher = Pick<Profile, "id" | "full_name"> & {
  teacher_profiles?: Pick<TeacherProfile, "subject" | "bio" | "experience_years"> | Pick<TeacherProfile, "subject" | "bio" | "experience_years">[] | null;
};

function mapTeacher(raw: RawTeacher | RawTeacher[] | null | undefined): CourseTeacher | null {
  const p = first(raw);
  if (!p) return null;
  const tp = first(p.teacher_profiles);
  return {
    id: p.id,
    full_name: p.full_name,
    subject: tp?.subject ?? null,
    bio: tp?.bio ?? null,
    experience_years: tp?.experience_years ?? null,
  };
}

const COURSE_SELECT =
  "*, category:categories(id,name,slug,icon), teacher:profiles!courses_teacher_id_fkey(id, full_name, teacher_profiles(subject, bio, experience_years))";

export type DemoTeacherItem = {
  id: string;
  full_name: string;
  subject: string | null;
  bio: string | null;
  experience_years: number | null;
  courses_count: number;
};

export async function getCategories(): Promise<Category[]> {
  if (!isSupabaseConfigured()) return demoCategories;
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id,name,slug,icon,sort_order").order("sort_order");
  return (data as Category[]) ?? [];
}

export async function getPublishedCourses(opts?: {
  q?: string;
  categorySlug?: string;
  teacherId?: string;
}): Promise<CourseCardData[]> {
  const q = opts?.q?.trim() ?? "";

  if (!isSupabaseConfigured()) {
    const categories = demoCategories;
    let list = demoCourses.filter((c) => c.status === "published");
    if (opts?.categorySlug) {
      const cat = categories.find((c) => c.slug === opts.categorySlug);
      list = list.filter((c) => c.category_id === cat?.id);
    }
    if (opts?.teacherId) list = list.filter((c) => c.teacher_id === opts.teacherId);
    if (q) {
      const needle = q.toLowerCase();
      list = list.filter((c) => c.title.toLowerCase().includes(needle) || (c.description ?? "").toLowerCase().includes(needle));
    }
    return list;
  }

  const supabase = await createClient();

  let categoryId: number | null = null;
  if (opts?.categorySlug) {
    const { data: cat } = await supabase.from("categories").select("id").eq("slug", opts.categorySlug).maybeSingle();
    if (!cat) return [];
    categoryId = cat.id;
  }

  let query = supabase.from("courses").select(COURSE_SELECT).eq("status", "published").order("published_at", { ascending: false });
  if (categoryId) query = query.eq("category_id", categoryId);
  if (opts?.teacherId) query = query.eq("teacher_id", opts.teacherId);
  if (q) {
    const safe = q.replace(/[,()%]/g, " ").trim();
    if (safe) query = query.or(`title.ilike.%${safe}%,description.ilike.%${safe}%`);
  }

  const { data, error } = await query;
  if (error || !data) return [];

  const ids = data.map((r) => r.id as string);
  const stats = new Map<string, { count: number; minutes: number }>();
  if (ids.length) {
    const { data: outlines } = await supabase.from("lesson_outline").select("course_id, duration_seconds").in("course_id", ids);
    for (const row of outlines ?? []) {
      const key = row.course_id as string;
      const cur = stats.get(key) ?? { count: 0, minutes: 0 };
      cur.count += 1;
      cur.minutes += Math.round(((row.duration_seconds as number | null) ?? 0) / 60);
      stats.set(key, cur);
    }
  }

  return data.map((row) => {
    const r = row as unknown as Course & { category: Category | Category[] | null; teacher: RawTeacher | RawTeacher[] | null };
    const st = stats.get(r.id) ?? { count: 0, minutes: 0 };
    return {
      ...r,
      teacher: mapTeacher(r.teacher),
      category: first(r.category),
      lessons_count: st.count,
      total_minutes: st.minutes,
    };
  });
}

export async function getCourseBySlug(slug: string): Promise<CourseDetail | null> {
  if (!isSupabaseConfigured()) {
    return demoCourseDetails.find((c) => c.slug === slug) ?? null;
  }

  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("courses")
    .select(COURSE_SELECT)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (error || !row) return null;

  const r = row as unknown as Course & { category: Category | Category[] | null; teacher: RawTeacher | RawTeacher[] | null };

  const [{ data: sections }, { data: lessons }] = await Promise.all([
    supabase.from("sections").select("id, course_id, title, position").eq("course_id", r.id).order("position"),
    supabase
      .from("lesson_outline")
      .select("id, course_id, section_id, title, type, duration_seconds, is_free_preview, position")
      .eq("course_id", r.id)
      .order("position"),
  ]);

  const outline = (lessons as LessonOutline[] | null) ?? [];
  const built: SectionWithLessons[] = ((sections as Section[] | null) ?? []).map((sec) => ({
    ...sec,
    lessons: outline.filter((l) => l.section_id === sec.id),
  }));

  return {
    ...r,
    teacher: mapTeacher(r.teacher),
    category: first(r.category),
    sections: built,
    lessons_count: outline.length,
    total_minutes: Math.round(outline.reduce((sum, l) => sum + (l.duration_seconds ?? 0), 0) / 60),
  };
}

export async function getTeachers(): Promise<DemoTeacherItem[]> {
  if (!isSupabaseConfigured()) {
    return demoTeachers.map(({ id, full_name, subject, bio, experience_years, courses_count }) => ({
      id, full_name, subject, bio, experience_years, courses_count,
    }));
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("teacher_profiles")
    .select("subject, bio, experience_years, profiles!teacher_profiles_id_fkey(id, full_name)")
    .eq("is_approved", true);
  if (error || !data) return [];

  const { data: published } = await supabase.from("courses").select("teacher_id").eq("status", "published");
  const counts = new Map<string, number>();
  for (const row of published ?? []) {
    const id = row.teacher_id as string;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const result: DemoTeacherItem[] = [];
  for (const row of data as unknown as Array<{ subject: string | null; bio: string | null; experience_years: number | null; profiles: { id: string; full_name: string } | { id: string; full_name: string }[] | null }>) {
    const p = first(row.profiles);
    if (!p) continue;
    result.push({
      id: p.id,
      full_name: p.full_name,
      subject: row.subject,
      bio: row.bio,
      experience_years: row.experience_years,
      courses_count: counts.get(p.id) ?? 0,
    });
  }
  return result;
}

export async function getTeacherById(id: string): Promise<{ teacher: DemoTeacherItem; courses: CourseCardData[] } | null> {
  if (!isSupabaseConfigured()) {
    const t = demoTeachers.find((x) => x.id === id);
    if (!t) return null;
    const courses = demoCourses.filter((c) => c.teacher_id === id);
    return {
      teacher: { id: t.id, full_name: t.full_name, subject: t.subject, bio: t.bio, experience_years: t.experience_years, courses_count: courses.length },
      courses,
    };
  }

  const supabase = await createClient();
  const { data: tp } = await supabase
    .from("teacher_profiles")
    .select("subject, bio, experience_years, is_approved, profiles!teacher_profiles_id_fkey(id, full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!tp || !tp.is_approved) return null;
  const p = first(tp.profiles as unknown as { id: string; full_name: string } | { id: string; full_name: string }[] | null);
  if (!p) return null;

  const courses = await getPublishedCourses({ teacherId: id });
  return {
    teacher: { id: p.id, full_name: p.full_name, subject: tp.subject, bio: tp.bio, experience_years: tp.experience_years, courses_count: courses.length },
    courses,
  };
}

export type LearnLessonProgress = {
  lesson_id: string;
  last_viewed_at: string | null;
  completed_at: string | null;
};

export type LearnData =
  | {
      status: "ok";
      course: Course;
      teacherName: string;
      sections: Array<Section & { lessons: Lesson[] }>;
      quizzes: CourseQuizSummary[];
      /** تقدّم الطالب الحالي في دروس الكورس */
      progress: LearnLessonProgress[];
      /** جلسات البث المباشر القادمة/الجارية (من غير رابط الزوم) */
      liveSessions: LiveSessionPublic[];
    }
  | { status: "forbidden" }
  | { status: "notfound" };

export async function getLearnData(courseId: string): Promise<LearnData> {
  if (!isSupabaseConfigured()) {
    const demo = demoCourseDetails.find((c) => c.id === courseId);
    if (!demo) return { status: "notfound" };
    return {
      status: "ok",
      course: demo,
      teacherName: demo.teacher?.full_name ?? "",
      sections: demo.sections.map((s) => ({
        id: s.id,
        course_id: s.course_id,
        title: s.title,
        position: s.position,
        lessons: s.lessons.map((l) => ({ ...l, video_url: null, content_url: null, text_content: "محتوى تجريبي — اربط Supabase لعرض الدروس الحقيقية." })),
      })),
      quizzes: [],
      progress: [],
      liveSessions: [],
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: "forbidden" };

  const { data: courseRow } = await supabase
    .from("courses")
    .select("*, teacher:profiles!courses_teacher_id_fkey(id, full_name)")
    .eq("id", courseId)
    .maybeSingle();
  if (!courseRow) return { status: "notfound" };

  const course = courseRow as unknown as Course & { teacher: { id: string; full_name: string } | { id: string; full_name: string }[] | null };
  const teacher = first(course.teacher);

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = (profile?.role ?? "student") as string;

  let allowed = role === "admin" || course.teacher_id === user.id;
  if (!allowed) {
    const { data: enr } = await supabase
      .from("enrollments")
      .select("id")
      .eq("course_id", courseId)
      .eq("student_id", user.id)
      .maybeSingle();
    allowed = !!enr;
  }
  if (!allowed) return { status: "forbidden" };

  const [{ data: sections }, { data: lessons }, { data: progressRows }, { data: liveRows }] = await Promise.all([
    supabase.from("sections").select("id, course_id, title, position").eq("course_id", courseId).order("position"),
    supabase.from("lessons").select("*").eq("course_id", courseId).order("position"),
    supabase
      .from("lesson_progress")
      .select("lesson_id, last_viewed_at, completed_at")
      .eq("student_id", user.id)
      .eq("course_id", courseId),
    supabase
      .from("live_sessions")
      .select("id, course_id, title, start_at, end_at")
      .eq("course_id", courseId)
      .gt("end_at", new Date().toISOString())
      .order("start_at", { ascending: true })
      .limit(10),
  ]);

  const allLessons = (lessons as Lesson[] | null) ?? [];

  // ملفات PDF المرفوعة على bucket خاص (course-files) -> روابط مؤقتة موقّعة
  const withSignedPdfs = await Promise.all(
    allLessons.map(async (l) => {
      if (l.type === "pdf" && l.content_url && !/^https?:\/\//i.test(l.content_url)) {
        const { data: signed } = await supabase.storage.from("course-files").createSignedUrl(l.content_url, 60 * 60 * 4);
        return { ...l, content_url: signed?.signedUrl ?? null };
      }
      return l;
    }),
  );

  const built = ((sections as Section[] | null) ?? []).map((sec) => ({
    ...sec,
    lessons: withSignedPdfs.filter((l) => l.section_id === sec.id),
  }));

  const { data: quizData } = await supabase.rpc("get_course_quizzes_for_student", { p_course_id: courseId });
  const quizzes = (Array.isArray(quizData) ? quizData : []) as CourseQuizSummary[];

  const progress = ((progressRows as LearnLessonProgress[] | null) ?? []).map((p) => ({
    lesson_id: p.lesson_id,
    last_viewed_at: p.last_viewed_at,
    completed_at: p.completed_at,
  }));

  // ملاحظة: الجدول ممكن يكون لسه مش متعمل (patch_live_sessions.sql) — بنتجاهل الخطأ ونرجّع قائمة فاضية
  const liveSessions = (liveRows as LiveSessionPublic[] | null) ?? [];

  return {
    status: "ok",
    course,
    teacherName: teacher?.full_name ?? "",
    sections: built,
    quizzes,
    progress,
    liveSessions,
  };
}
