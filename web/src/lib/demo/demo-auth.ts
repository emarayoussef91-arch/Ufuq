import type { Profile } from "../types/index.ts";

/** كوكي الوضع التجريبي (لما Supabase مش متظبط) */
export const DEMO_COOKIE = "ufuq_demo_role";

export type DemoRole = "student" | "teacher" | "admin";

export const DEMO_USERS: Record<DemoRole, { userId: string; email: string; profile: Profile }> = {
  student: {
    userId: "dddddddd-dddd-dddd-dddd-dddddddddd01",
    email: "student@ufuq.demo",
    profile: {
      id: "dddddddd-dddd-dddd-dddd-dddddddddd01",
      full_name: "يوسف محمد",
      email: "student@ufuq.demo",
      phone: "01000000000",
      role: "student",
      avatar_url: null,
    },
  },
  teacher: {
    userId: "11111111-1111-1111-1111-111111111111",
    email: "teacher@ufuq.demo",
    profile: {
      id: "11111111-1111-1111-1111-111111111111",
      full_name: "أحمد محمود",
      email: "teacher@ufuq.demo",
      phone: "01000000001",
      role: "teacher",
      avatar_url: null,
    },
  },
  admin: {
    userId: "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1",
    email: "admin@ufuq.demo",
    profile: {
      id: "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1",
      full_name: "إدارة أُفُق",
      email: "admin@ufuq.demo",
      phone: null,
      role: "admin",
      avatar_url: null,
    },
  },
};

export function roleHome(role?: string | null): string {
  return role === "admin" ? "/admin" : role === "teacher" ? "/teacher" : "/dashboard";
}

/** هل القيمة دي دور تجريبي صالح؟ */
export function isDemoRole(value: string | null | undefined): value is DemoRole {
  return value === "student" || value === "teacher" || value === "admin";
}
