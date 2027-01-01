import { createClient } from "../supabase/server.ts";
import { isSupabaseConfigured } from "../supabase/config.ts";
import type { DiscussionRow } from "../utils/student-tools.ts";
import type { RecommendedCourseInput } from "../utils/student-analytics.ts";

export type LearningGoalRow = {
  id: string;
  course_id: string | null;
  title: string;
  target_date: string | null;
  weekly_lessons_target: number;
  status: "active" | "completed" | "paused";
  created_at: string;
};

export type LessonNoteRow = {
  id: string;
  course_id: string;
  lesson_id: string;
  content: string;
  video_timestamp_seconds: number | null;
  tag: string | null;
  created_at: string;
  updated_at: string;
};

export type GamificationProfileRow = {
  total_xp: number;
  level: number;
  current_streak: number;
  longest_streak: number;
  last_activity_date: string | null;
};

export type LeaderboardEntry = {
  student_id: string;
  display_name: string;
  total_xp: number;
  level: number;
  current_streak: number;
  rank: number;
};

function isMissingSchema(error: { message?: string } | null | undefined): boolean {
  const msg = (error?.message ?? "").toLowerCase();
  return (
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("could not find the table") ||
    msg.includes("could not find the function") ||
    msg.includes("relation")
  );
}

export async function getStudentGoals(
  tenantId: string,
  studentId: string,
): Promise<{ items: LearningGoalRow[]; schemaReady: boolean }> {
  if (!isSupabaseConfigured() || !studentId) return { items: [], schemaReady: false };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("student_learning_goals")
      .select("id, course_id, title, target_date, weekly_lessons_target, status, created_at")
      .eq("tenant_id", tenantId)
      .eq("student_id", studentId)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) return { items: [], schemaReady: !isMissingSchema(error) };
    return { items: (data as LearningGoalRow[] | null) ?? [], schemaReady: true };
  } catch {
    return { items: [], schemaReady: false };
  }
}

export async function getStudentNotesCount(tenantId: string, studentId: string): Promise<number> {
  if (!isSupabaseConfigured() || !studentId) return 0;
  try {
    const supabase = await createClient();
    const { count, error } = await supabase
      .from("lesson_notes")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("student_id", studentId);
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export async function getLessonNotes(
  tenantId: string,
  studentId: string,
  courseId: string,
  lessonId: string,
): Promise<{ items: LessonNoteRow[]; schemaReady: boolean }> {
  if (!isSupabaseConfigured() || !studentId || !courseId || !lessonId) {
    return { items: [], schemaReady: false };
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("lesson_notes")
      .select(
        "id, course_id, lesson_id, content, video_timestamp_seconds, tag, created_at, updated_at",
      )
      .eq("tenant_id", tenantId)
      .eq("student_id", studentId)
      .eq("course_id", courseId)
      .eq("lesson_id", lessonId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) return { items: [], schemaReady: !isMissingSchema(error) };
    return { items: (data as LessonNoteRow[] | null) ?? [], schemaReady: true };
  } catch {
    return { items: [], schemaReady: false };
  }
}

export async function getLessonDiscussions(
  tenantId: string,
  courseId: string,
  lessonId: string,
): Promise<{ items: DiscussionRow[]; schemaReady: boolean }> {
  if (!isSupabaseConfigured() || !courseId || !lessonId) {
    return { items: [], schemaReady: false };
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("lesson_discussions")
      .select(
        "id, parent_id, author_id, body, is_pinned, is_resolved, is_hidden, created_at, author:profiles(full_name, role)",
      )
      .eq("tenant_id", tenantId)
      .eq("course_id", courseId)
      .eq("lesson_id", lessonId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) return { items: [], schemaReady: !isMissingSchema(error) };

    type RawRow = {
      id: string;
      parent_id: string | null;
      author_id: string;
      body: string;
      is_pinned: boolean;
      is_resolved: boolean;
      is_hidden: boolean;
      created_at: string;
      author?:
        | { full_name?: string | null; role?: string | null }
        | Array<{ full_name?: string | null; role?: string | null }>
        | null;
    };

    const items: DiscussionRow[] = ((data as RawRow[] | null) ?? []).map((row) => {
      const a = Array.isArray(row.author) ? row.author[0] : row.author;
      return {
        id: row.id,
        parent_id: row.parent_id,
        author_id: row.author_id,
        author_name: a?.full_name?.trim() || "مستخدم",
        author_role: a?.role ?? "student",
        body: row.body,
        is_pinned: Boolean(row.is_pinned),
        is_resolved: Boolean(row.is_resolved),
        is_hidden: Boolean(row.is_hidden),
        created_at: row.created_at,
      };
    });
    return { items, schemaReady: true };
  } catch {
    return { items: [], schemaReady: false };
  }
}

export async function getStudentGamification(
  tenantId: string,
  studentId: string,
): Promise<{
  profile: GamificationProfileRow | null;
  leaderboard: LeaderboardEntry[];
  schemaReady: boolean;
}> {
  if (!isSupabaseConfigured() || !studentId) {
    return { profile: null, leaderboard: [], schemaReady: false };
  }
  try {
    const supabase = await createClient();
    const [profileRes, boardRes] = await Promise.all([
      supabase
        .from("gamification_profiles")
        .select("total_xp, level, current_streak, longest_streak, last_activity_date")
        .eq("tenant_id", tenantId)
        .eq("student_id", studentId)
        .maybeSingle(),
      supabase.rpc("get_tenant_leaderboard", { p_limit: 10 }),
    ]);

    if (profileRes.error && isMissingSchema(profileRes.error)) {
      return { profile: null, leaderboard: [], schemaReady: false };
    }
    return {
      profile: (profileRes.data as GamificationProfileRow | null) ?? null,
      leaderboard: Array.isArray(boardRes.data) ? (boardRes.data as LeaderboardEntry[]) : [],
      schemaReady: true,
    };
  } catch {
    return { profile: null, leaderboard: [], schemaReady: false };
  }
}

export async function getRecommendedCatalog(
  tenantId: string,
  limit = 20,
): Promise<RecommendedCourseInput[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("courses")
      .select("id, slug, title, category_id, price")
      .eq("tenant_id", tenantId)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(Math.max(1, Math.min(50, limit)));
    if (error || !data) return [];
    return data.map((c) => ({
      id: String(c.id),
      slug: String(c.slug),
      title: String(c.title),
      categoryId:
        c.category_id !== null && c.category_id !== undefined ? String(c.category_id) : null,
      price: Number(c.price ?? 0),
    }));
  } catch {
    return [];
  }
}
