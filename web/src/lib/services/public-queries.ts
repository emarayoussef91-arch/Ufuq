import { unstable_cache } from "next/cache";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "../supabase/config.ts";
import { resolvePublicTenantId } from "../utils/tenant.ts";
import { demoCategories, demoCourses, demoTeachers } from "../demo/demo-data.ts";
import type {
  Category,
  Course,
  CourseCardData,
  CourseTeacher,
  Profile,
  TeacherProfile,
} from "../types/index.ts";

export const PUBLIC_CACHE_REVALIDATE_SECONDS = 60;

function first<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

type RawTeacher = Pick<Profile, "id" | "full_name" | "avatar_url"> & {
  teacher_profiles?:
    | Pick<TeacherProfile, "subject" | "bio" | "experience_years">
    | Pick<TeacherProfile, "subject" | "bio" | "experience_years">[]
    | null;
};

function mapTeacher(raw: RawTeacher | RawTeacher[] | null | undefined): CourseTeacher | null {
  const p = first(raw);
  if (!p) return null;
  const tp = first(p.teacher_profiles);
  return {
    id: p.id,
    full_name: p.full_name,
    avatar_url: p.avatar_url ?? null,
    subject: tp?.subject ?? null,
    bio: tp?.bio ?? null,
    experience_years: tp?.experience_years ?? null,
  };
}

const COURSE_SELECT =
  "*, category:categories(id,name,slug,icon), teacher:profiles!courses_teacher_id_fkey(id, full_name, avatar_url, teacher_profiles(subject, bio, experience_years))";

export type PublicTeacherItem = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  subject: string | null;
  bio: string | null;
  experience_years: number | null;
  courses_count: number;
};

/**
 * Stateless anon client for public cached reads.
 * Does not read request cookies or headers so it is safe inside unstable_cache
 * and resolves the same tenant as anon RLS (server-configured public tenant).
 */
function createPublicAnonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createSupabaseClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function loadCategories(tenantId: string): Promise<Category[]> {
  if (!isSupabaseConfigured()) return demoCategories;
  const supabase = createPublicAnonClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("categories")
    .select("id,name,slug,icon,sort_order")
    .eq("tenant_id", tenantId)
    .order("sort_order");
  return (data as Category[]) ?? [];
}

async function loadPublishedCourses(tenantId: string): Promise<CourseCardData[]> {
  if (!isSupabaseConfigured()) {
    return demoCourses.filter((c) => c.status === "published");
  }
  const supabase = createPublicAnonClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("courses")
    .select(COURSE_SELECT)
    .eq("tenant_id", tenantId)
    .eq("status", "published")
    .order("published_at", { ascending: false });
  if (error || !data) return [];

  const ids = data.map((r) => r.id as string);
  const stats = new Map<string, { count: number; minutes: number }>();
  if (ids.length) {
    const { data: outlines } = await supabase
      .from("lesson_outline")
      .select("course_id, duration_seconds")
      .in("course_id", ids);
    for (const row of outlines ?? []) {
      const key = row.course_id as string;
      const cur = stats.get(key) ?? { count: 0, minutes: 0 };
      cur.count += 1;
      cur.minutes += Math.round(((row.duration_seconds as number | null) ?? 0) / 60);
      stats.set(key, cur);
    }
  }

  return data.map((row) => {
    const r = row as unknown as Course & {
      category: Category | Category[] | null;
      teacher: RawTeacher | RawTeacher[] | null;
    };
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

async function loadTeachers(tenantId: string): Promise<PublicTeacherItem[]> {
  if (!isSupabaseConfigured()) {
    return demoTeachers.map(
      ({ id, full_name, avatar_url, subject, bio, experience_years, courses_count }) => ({
        id,
        full_name,
        avatar_url: avatar_url ?? null,
        subject,
        bio,
        experience_years,
        courses_count,
      }),
    );
  }
  const supabase = createPublicAnonClient();
  if (!supabase) return [];

  const { data: published } = await supabase
    .from("courses")
    .select("teacher_id")
    .eq("tenant_id", tenantId)
    .eq("status", "published");
  const counts = new Map<string, number>();
  for (const row of published ?? []) {
    const id = row.teacher_id as string;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  // Prefer the safe SECURITY DEFINER RPC (lists approved teachers only with public fields).
  const { data: rpcData, error: rpcError } = await supabase.rpc("get_public_teachers_directory");
  if (!rpcError && Array.isArray(rpcData)) {
    return (
      rpcData as Array<{
        id: string;
        full_name: string;
        avatar_url: string | null;
        subject: string | null;
        bio: string | null;
        experience_years: number | null;
        is_approved?: boolean | null;
      }>
    )
      .filter((row) => row.is_approved === true)
      .map((row) => ({
        id: row.id,
        full_name: row.full_name,
        avatar_url: row.avatar_url ?? null,
        subject: row.subject ?? null,
        bio: row.bio ?? null,
        experience_years: row.experience_years ?? null,
        courses_count: counts.get(row.id) ?? 0,
      }));
  }

  // Fallback for databases where patch_public_courses_and_teachers.sql has not been run yet.
  const { data, error } = await supabase
    .from("teacher_profiles")
    .select(
      "subject, bio, experience_years, profiles!teacher_profiles_id_fkey(id, full_name, avatar_url)",
    )
    .eq("tenant_id", tenantId)
    .eq("is_approved", true);
  if (error || !data) return [];

  const result: PublicTeacherItem[] = [];
  for (const row of data as unknown as Array<{
    subject: string | null;
    bio: string | null;
    experience_years: number | null;
    profiles:
      | { id: string; full_name: string; avatar_url?: string | null }
      | { id: string; full_name: string; avatar_url?: string | null }[]
      | null;
  }>) {
    const p = first(row.profiles);
    if (!p) continue;
    result.push({
      id: p.id,
      full_name: p.full_name,
      avatar_url: p.avatar_url ?? null,
      subject: row.subject,
      bio: row.bio,
      experience_years: row.experience_years,
      courses_count: counts.get(p.id) ?? 0,
    });
  }
  return result;
}

function cachedForTenant<T>(name: string, tenantId: string, loader: () => Promise<T>): Promise<T> {
  return unstable_cache(loader, [`public:${name}`, `tenant:${tenantId}`], {
    revalidate: PUBLIC_CACHE_REVALIDATE_SECONDS,
    tags: [`public-${name}-${tenantId}`],
  })();
}

/** Public categories, cached 60s per tenant. */
export async function getPublicCategories(): Promise<Category[]> {
  const tenantId = resolvePublicTenantId();
  return cachedForTenant("categories", tenantId, () => loadCategories(tenantId));
}

/** All published courses for the tenant, cached 60s per tenant. */
export async function getPublicPublishedCourses(): Promise<CourseCardData[]> {
  const tenantId = resolvePublicTenantId();
  return cachedForTenant("courses", tenantId, () => loadPublishedCourses(tenantId));
}

/** Approved teachers for the tenant, cached 60s per tenant. */
export async function getPublicTeachers(): Promise<PublicTeacherItem[]> {
  const tenantId = resolvePublicTenantId();
  return cachedForTenant("teachers", tenantId, () => loadTeachers(tenantId));
}
