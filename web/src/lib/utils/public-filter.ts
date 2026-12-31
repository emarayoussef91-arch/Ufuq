import type { Category, CourseCardData } from "../types/index.ts";

export type PublicCourseFilter = {
  q?: string;
  categorySlug?: string;
};

/**
 * Pure in-memory filtering over the tenant-scoped published course catalog.
 * Mirrors the old database-side filtering so all filter/search combinations
 * can share one cached public data entry per tenant.
 */
export function filterPublicCourses(
  courses: CourseCardData[],
  categories: Category[],
  opts?: PublicCourseFilter,
): CourseCardData[] {
  const q = opts?.q?.trim().toLowerCase() ?? "";
  const categorySlug = opts?.categorySlug?.trim() ?? "";
  let list = courses;

  if (categorySlug) {
    const category = categories.find((c) => c.slug === categorySlug);
    if (!category) return [];
    list = list.filter((c) => c.category_id === category.id);
  }

  if (q) {
    list = list.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.description ?? "").toLowerCase().includes(q),
    );
  }

  return list;
}
