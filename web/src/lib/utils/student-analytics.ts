// Pure, zero-I/O Student Analytics & Personalized Learning Path logic.

export type AnalyticsCourseInput = {
  courseId: string;
  title: string;
  categoryId?: string | null;
  completedLessons: number;
  totalLessons: number;
  lastAccessedAt?: string | null;
};

export type AnalyticsExamInput = {
  quizId: string;
  courseId: string;
  courseTitle: string;
  status: "not_attempted" | "pending_review" | "released";
  percent: number | null;
  passed: boolean | null;
};

export type AnalyticsAssignmentInput = {
  assignmentId: string;
  courseId: string;
  courseTitle: string;
  status: "not_submitted" | "submitted" | "graded";
  grade: number | null;
  maxGrade: number;
  dueAt?: string | null;
};

export type RecommendedCourseInput = {
  id: string;
  slug: string;
  title: string;
  categoryId: string | null;
  price: number;
  studentsCount?: number;
};

export type LearningPathStep = {
  courseId: string;
  title: string;
  reason: string;
  priority: 1 | 2 | 3 | 4;
  progressPercent: number;
  actionLabel: string;
};

export type StudentAnalyticsSummary = {
  totalCourses: number;
  totalLessonsCompleted: number;
  totalLessons: number;
  overallCompletionPercent: number;
  releasedExamsCount: number;
  passedExamsCount: number;
  avgQuizPercent: number | null;
  quizPassRate: number | null;
  assignmentsSubmitted: number;
  assignmentsTotal: number;
  strengths: Array<{ label: string; detail: string; score: number }>;
  weaknesses: Array<{ label: string; detail: string; score: number }>;
  learningSequence: LearningPathStep[];
};

export function computeStudentAnalytics(input: {
  courses: AnalyticsCourseInput[];
  exams: AnalyticsExamInput[];
  assignments: AnalyticsAssignmentInput[];
}): StudentAnalyticsSummary {
  const { courses, exams, assignments } = input;

  let totalLessonsCompleted = 0;
  let totalLessons = 0;
  for (const c of courses) {
    totalLessonsCompleted += Math.max(0, c.completedLessons);
    totalLessons += Math.max(0, c.totalLessons);
  }
  const overallCompletionPercent =
    totalLessons > 0 ? Math.round((totalLessonsCompleted / totalLessons) * 100) : 0;

  const releasedExams = exams.filter((e) => e.status === "released" && e.percent !== null);
  const passedExams = releasedExams.filter((e) => e.passed === true);
  const avgQuizPercent =
    releasedExams.length > 0
      ? Math.round(
          releasedExams.reduce((sum, e) => sum + Number(e.percent ?? 0), 0) / releasedExams.length,
        )
      : null;
  const quizPassRate =
    releasedExams.length > 0 ? Math.round((passedExams.length / releasedExams.length) * 100) : null;

  const assignmentsSubmitted = assignments.filter((a) => a.status !== "not_submitted").length;

  // Group quiz performance by course for strengths/weaknesses
  const courseScores = new Map<string, { title: string; scores: number[] }>();
  for (const e of releasedExams) {
    const bucket = courseScores.get(e.courseId) ?? { title: e.courseTitle, scores: [] };
    bucket.scores.push(Number(e.percent ?? 0));
    courseScores.set(e.courseId, bucket);
  }

  const strengths: Array<{ label: string; detail: string; score: number }> = [];
  const weaknesses: Array<{ label: string; detail: string; score: number }> = [];

  for (const [, info] of courseScores) {
    const avg = Math.round(info.scores.reduce((s, n) => s + n, 0) / info.scores.length);
    if (avg >= 75) {
      strengths.push({
        label: info.title,
        detail: `متوسط الامتحانات ${avg}% (${info.scores.length} امتحان)`,
        score: avg,
      });
    } else if (avg < 60) {
      weaknesses.push({
        label: info.title,
        detail: `متوسط الامتحانات ${avg}% — يُنصح بمراجعة الدروس وإعادة التدريب`,
        score: avg,
      });
    }
  }

  // Also flag courses with high lesson completion as strengths if not already listed
  for (const c of courses) {
    const pct = c.totalLessons > 0 ? Math.round((c.completedLessons / c.totalLessons) * 100) : 0;
    if (pct >= 80 && !strengths.some((s) => s.label === c.title)) {
      strengths.push({
        label: c.title,
        detail: `أتممت ${pct}% من الدروس`,
        score: pct,
      });
    }
    if (
      pct > 0 &&
      pct < 30 &&
      c.totalLessons >= 3 &&
      !weaknesses.some((w) => w.label === c.title)
    ) {
      weaknesses.push({
        label: c.title,
        detail: `التقدم ${pct}% فقط — خصّص وقتًا أسبوعيًا للاستمرار`,
        score: pct,
      });
    }
  }

  strengths.sort((a, b) => b.score - a.score);
  weaknesses.sort((a, b) => a.score - b.score);

  // Personalized learning sequence:
  // 1) In-progress courses needing attention (weak quiz avg)
  // 2) Active in-progress courses
  // 3) Not-started enrolled courses
  // 4) Completed courses (for revision)
  const weakTitles = new Set(weaknesses.map((w) => w.label));
  const learningSequence: LearningPathStep[] = courses
    .map((c): LearningPathStep => {
      const pct = c.totalLessons > 0 ? Math.round((c.completedLessons / c.totalLessons) * 100) : 0;
      if (pct < 100 && weakTitles.has(c.title)) {
        return {
          courseId: c.courseId,
          title: c.title,
          reason: "أولوية عالية — نتائجك هنا تحتاج مراجعة سريعة",
          priority: 1,
          progressPercent: pct,
          actionLabel: "راجع الكورس الآن",
        };
      }
      if (pct > 0 && pct < 100) {
        return {
          courseId: c.courseId,
          title: c.title,
          reason: "أكمل من حيث توقفت للحفاظ على استمراريتك",
          priority: 2,
          progressPercent: pct,
          actionLabel: "أكمل التعلم",
        };
      }
      if (pct === 0) {
        return {
          courseId: c.courseId,
          title: c.title,
          reason: "كورس لم تبدأه بعد — ابدأ بالدرس الأول",
          priority: 3,
          progressPercent: 0,
          actionLabel: "ابدأ الآن",
        };
      }
      return {
        courseId: c.courseId,
        title: c.title,
        reason: "مكتمل — يمكنك مراجعته أو التحضير للشهادة",
        priority: 4,
        progressPercent: 100,
        actionLabel: "مراجعة سريعة",
      };
    })
    .sort((a, b) => a.priority - b.priority || b.progressPercent - a.progressPercent);

  return {
    totalCourses: courses.length,
    totalLessonsCompleted,
    totalLessons,
    overallCompletionPercent,
    releasedExamsCount: releasedExams.length,
    passedExamsCount: passedExams.length,
    avgQuizPercent,
    quizPassRate,
    assignmentsSubmitted,
    assignmentsTotal: assignments.length,
    strengths: strengths.slice(0, 4),
    weaknesses: weaknesses.slice(0, 4),
    learningSequence,
  };
}

/**
 * Recommends published, not-yet-enrolled courses matching the student's active categories first,
 * then falling back to popular courses.
 */
export function recommendCourses(input: {
  enrolledCourseIds: string[];
  preferredCategoryIds: string[];
  catalog: RecommendedCourseInput[];
  limit?: number;
}): RecommendedCourseInput[] {
  const enrolled = new Set(input.enrolledCourseIds);
  const preferred = new Set(input.preferredCategoryIds.filter(Boolean));
  const max = Math.max(1, Math.min(12, input.limit ?? 4));

  return input.catalog
    .filter((c) => !enrolled.has(c.id))
    .sort((a, b) => {
      const aMatch = a.categoryId && preferred.has(a.categoryId) ? 1 : 0;
      const bMatch = b.categoryId && preferred.has(b.categoryId) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return (b.studentsCount ?? 0) - (a.studentsCount ?? 0);
    })
    .slice(0, max);
}
