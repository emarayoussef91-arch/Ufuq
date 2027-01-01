// Pure, zero-I/O Gamification rules, badges, level, streak & anti-abuse helpers.

export type GamificationEventType =
  | "lesson_complete"
  | "quiz_attempt"
  | "quiz_pass"
  | "assignment_submit"
  | "note_created"
  | "discussion_post"
  | "goal_completed";

export const XP_RULES: Record<GamificationEventType, number> = {
  lesson_complete: 20,
  quiz_attempt: 15,
  quiz_pass: 50,
  assignment_submit: 30,
  note_created: 5,
  discussion_post: 5,
  goal_completed: 40,
};

/** Daily caps for user-generated actions to prevent XP farming. */
export const DAILY_XP_CAPS: Partial<Record<GamificationEventType, number>> = {
  note_created: 5,
  discussion_post: 5,
};

export function canAwardDailyXp(eventType: GamificationEventType, countToday: number): boolean {
  const cap = DAILY_XP_CAPS[eventType];
  if (cap === undefined) return true;
  return Number.isFinite(countToday) && countToday < cap;
}

/**
 * Computes level from total XP using quadratic progression:
 * Level 1: 0–49, Level 2: 50–199, Level 3: 200–449, etc.
 */
export function computeLevel(totalXp: number): {
  level: number;
  currentLevelMinXp: number;
  nextLevelMinXp: number;
  progressPercent: number;
} {
  const xp = Math.max(0, Math.floor(Number.isFinite(totalXp) ? totalXp : 0));
  const level = Math.max(1, Math.floor(Math.sqrt(xp / 50)) + 1);
  const currentLevelMinXp = 50 * (level - 1) * (level - 1);
  const nextLevelMinXp = 50 * level * level;
  const span = Math.max(1, nextLevelMinXp - currentLevelMinXp);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round(((xp - currentLevelMinXp) / span) * 100)),
  );
  return { level, currentLevelMinXp, nextLevelMinXp, progressPercent };
}

/**
 * Computes updated daily streak using ISO date strings (YYYY-MM-DD).
 */
export function computeStreakUpdate(input: {
  lastActivityDate: string | null;
  currentStreak: number;
  longestStreak: number;
  todayIso: string;
}): { currentStreak: number; longestStreak: number; lastActivityDate: string } {
  const today = input.todayIso.slice(0, 10);
  if (!input.lastActivityDate) {
    return {
      currentStreak: 1,
      longestStreak: Math.max(1, input.longestStreak),
      lastActivityDate: today,
    };
  }
  const last = input.lastActivityDate.slice(0, 10);
  if (last === today) {
    const current = Math.max(1, input.currentStreak);
    return {
      currentStreak: current,
      longestStreak: Math.max(input.longestStreak, current),
      lastActivityDate: today,
    };
  }
  const lastTime = Date.parse(`${last}T00:00:00Z`);
  const todayTime = Date.parse(`${today}T00:00:00Z`);
  const diffDays = Math.round((todayTime - lastTime) / (24 * 60 * 60 * 1000));
  if (diffDays === 1) {
    const next = Math.max(1, input.currentStreak) + 1;
    return {
      currentStreak: next,
      longestStreak: Math.max(input.longestStreak, next),
      lastActivityDate: today,
    };
  }
  if (diffDays < 0) {
    return {
      currentStreak: input.currentStreak,
      longestStreak: input.longestStreak,
      lastActivityDate: last,
    };
  }
  return {
    currentStreak: 1,
    longestStreak: Math.max(input.longestStreak, 1),
    lastActivityDate: today,
  };
}

export type BadgeItem = {
  id: string;
  icon: string;
  title: string;
  description: string;
  earned: boolean;
};

export function computeBadges(stats: {
  totalXp: number;
  lessonsCompleted: number;
  quizzesPassed: number;
  currentStreak: number;
  longestStreak: number;
  notesCount: number;
  completedCourses: number;
}): BadgeItem[] {
  return [
    {
      id: "first_lesson",
      icon: "🚀",
      title: "أول خطوة",
      description: "أكمل أول درس لك على المنصة",
      earned: stats.lessonsCompleted >= 1,
    },
    {
      id: "five_lessons",
      icon: "📘",
      title: "متعلم مثابر",
      description: "أكمل 5 دروس بنجاح",
      earned: stats.lessonsCompleted >= 5,
    },
    {
      id: "first_quiz_pass",
      icon: "🎯",
      title: "نجاح في الامتحان",
      description: "اجتز أول امتحان بدرجة نجاح",
      earned: stats.quizzesPassed >= 1,
    },
    {
      id: "streak_7",
      icon: "🔥",
      title: "سلسلة 7 أيام",
      description: "تعلّم لمدة 7 أيام متتالية",
      earned: stats.longestStreak >= 7 || stats.currentStreak >= 7,
    },
    {
      id: "note_taker",
      icon: "📝",
      title: "مدوّن ذكي",
      description: "أضف 3 ملاحظات أو أكثر أثناء المذاكرة",
      earned: stats.notesCount >= 3,
    },
    {
      id: "course_finisher",
      icon: "🏆",
      title: "منجز الكورس",
      description: "أكمل كورسًا واحدًا بنسبة 100%",
      earned: stats.completedCourses >= 1,
    },
  ];
}
