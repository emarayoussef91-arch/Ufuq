// Pure, zero-I/O Teacher Analytics helpers.

export type TeacherCourseStatInput = {
  courseId: string;
  title: string;
  status: string;
  enrollments: number;
  revenue: number;
  avgCompletionPercent: number;
  avgQuizPercent: number | null;
  lessonsCount: number;
};

export type TeacherAnalyticsOverview = {
  totalEnrollments: number;
  totalRevenue: number;
  avgCompletionPercent: number;
  avgQuizPercent: number | null;
  publishedCount: number;
  draftCount: number;
  topCourses: TeacherCourseStatInput[];
  needsAttentionCourses: TeacherCourseStatInput[];
};

export function computeTeacherAnalytics(
  courses: TeacherCourseStatInput[],
): TeacherAnalyticsOverview {
  const totalEnrollments = courses.reduce((s, c) => s + Math.max(0, c.enrollments), 0);
  const totalRevenue =
    Math.round(courses.reduce((s, c) => s + Math.max(0, c.revenue), 0) * 100) / 100;
  const active = courses.filter((c) => c.enrollments > 0);
  const avgCompletionPercent =
    active.length > 0
      ? Math.round(active.reduce((s, c) => s + c.avgCompletionPercent, 0) / active.length)
      : 0;

  const withQuizzes = courses.filter((c) => c.avgQuizPercent !== null);
  const avgQuizPercent =
    withQuizzes.length > 0
      ? Math.round(
          withQuizzes.reduce((s, c) => s + Number(c.avgQuizPercent ?? 0), 0) / withQuizzes.length,
        )
      : null;

  const publishedCount = courses.filter((c) => c.status === "published").length;
  const draftCount = courses.filter((c) => c.status === "draft" || c.status === "rejected").length;

  const topCourses = [...courses]
    .sort((a, b) => b.revenue - a.revenue || b.enrollments - a.enrollments)
    .slice(0, 5);

  const needsAttentionCourses = courses
    .filter(
      (c) =>
        (c.enrollments > 0 && c.avgCompletionPercent < 35) ||
        (c.avgQuizPercent !== null && c.avgQuizPercent < 60),
    )
    .slice(0, 5);

  return {
    totalEnrollments,
    totalRevenue,
    avgCompletionPercent,
    avgQuizPercent,
    publishedCount,
    draftCount,
    topCourses,
    needsAttentionCourses,
  };
}

/**
 * Pure reorder helper for drag-and-drop arrays.
 */
export function moveItemByIndex<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return items;
  }
  const next = items.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}
