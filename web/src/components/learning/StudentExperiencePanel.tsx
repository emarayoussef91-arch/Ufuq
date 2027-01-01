"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import type {
  RecommendedCourseInput,
  StudentAnalyticsSummary,
} from "@/lib/utils/student-analytics";
import type { BadgeItem } from "@/lib/utils/gamification";
import { computeLevel } from "@/lib/utils/gamification";
import type {
  GamificationProfileRow,
  LeaderboardEntry,
  LearningGoalRow,
} from "@/lib/services/student-experience";
import {
  createLearningGoalAction,
  deleteLearningGoalAction,
  updateLearningGoalStatusAction,
} from "@/app/actions/student-experience";
import { formatPrice } from "@/lib/utils/format";

type Props = {
  analytics: StudentAnalyticsSummary;
  recommendations: RecommendedCourseInput[];
  initialGoals: LearningGoalRow[];
  goalsSchemaReady: boolean;
  gamification: GamificationProfileRow | null;
  leaderboard: LeaderboardEntry[];
  gamificationSchemaReady: boolean;
  badges: BadgeItem[];
  currentUserId: string;
  isDemo: boolean;
};

type TabKey = "path" | "analytics" | "gamification";

export default function StudentExperiencePanel({
  analytics,
  recommendations,
  initialGoals,
  goalsSchemaReady,
  gamification,
  leaderboard,
  gamificationSchemaReady,
  badges,
  currentUserId,
  isDemo,
}: Props) {
  const [tab, setTab] = useState<TabKey>("path");
  const [goals, setGoals] = useState<LearningGoalRow[]>(initialGoals);
  const [title, setTitle] = useState("");
  const [weeklyTarget, setWeeklyTarget] = useState(3);
  const [targetDate, setTargetDate] = useState("");
  const [goalError, setGoalError] = useState("");
  const [isPending, startTransition] = useTransition();

  const totalXp = gamification?.total_xp ?? 0;
  const levelInfo = computeLevel(totalXp);
  const streak = gamification?.current_streak ?? 0;
  const earnedBadgesCount = badges.filter((b) => b.earned).length;

  function handleAddGoal(e: React.FormEvent) {
    e.preventDefault();
    setGoalError("");
    startTransition(async () => {
      const res = await createLearningGoalAction({
        title,
        weeklyLessonsTarget: weeklyTarget,
        targetDate: targetDate || null,
      });
      if (!res.ok || !res.data) {
        setGoalError(res.error ?? "تعذر حفظ الهدف");
        return;
      }
      setGoals((prev) => [
        {
          id: res.data!.id,
          course_id: null,
          title: title.trim(),
          weekly_lessons_target: weeklyTarget,
          target_date: targetDate || null,
          status: "active",
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      setTitle("");
      setTargetDate("");
    });
  }

  function handleToggleGoal(goal: LearningGoalRow) {
    const nextStatus = goal.status === "completed" ? "active" : "completed";
    setGoalError("");
    startTransition(async () => {
      const res = await updateLearningGoalStatusAction(goal.id, nextStatus);
      if (!res.ok) {
        setGoalError(res.error ?? "تعذر تحديث الهدف");
        return;
      }
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? { ...g, status: nextStatus } : g)));
    });
  }

  function handleDeleteGoal(goalId: string) {
    setGoalError("");
    startTransition(async () => {
      const res = await deleteLearningGoalAction(goalId);
      if (!res.ok) {
        setGoalError(res.error ?? "تعذر حذف الهدف");
        return;
      }
      setGoals((prev) => prev.filter((g) => g.id !== goalId));
    });
  }

  return (
    <section
      aria-label="أدوات التعلم الذكية"
      className="mb-8 rounded-uf-2xl border border-uf-border bg-uf-surface p-5 shadow-uf-xs sm:p-6"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-uf-ink">✨ رحلتك التعليمية الذكية</h2>
          <p className="mt-0.5 text-xs font-medium text-uf-ink-3">
            مسار مخصص، أهداف تعلم، تحليلات أدائك، ونقاط الإنجاز في مكان واحد.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 rounded-full bg-uf-surface-muted p-1">
          {[
            { id: "path" as const, label: "🧭 مساري وأهدافي" },
            { id: "analytics" as const, label: "📊 التحليلات" },
            { id: "gamification" as const, label: `🏆 الإنجازات (${totalXp} XP)` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                tab === item.id
                  ? "bg-uf-brand text-white shadow-uf-xs"
                  : "text-uf-ink-2 hover:text-uf-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- TAB 1: Personalized Learning Path & Goals ---------- */}
      {tab === "path" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Personalized Sequence */}
          <div>
            <h3 className="mb-3 text-sm font-extrabold text-uf-ink">الترتيب المقترح لمذاكرتك</h3>
            {analytics.learningSequence.length === 0 ? (
              <div className="rounded-uf-xl border border-dashed border-uf-border-strong p-5 text-center text-xs font-medium text-uf-ink-3">
                اشترك في أول كورس ليك وسيظهر لك مسار مذاكرة مرتب تلقائيًا.
              </div>
            ) : (
              <ol className="space-y-2.5">
                {analytics.learningSequence.slice(0, 5).map((step, idx) => (
                  <li
                    key={step.courseId}
                    className="flex items-center justify-between gap-3 rounded-uf-xl border border-uf-border bg-uf-canvas px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-black ${
                          step.priority === 1
                            ? "bg-uf-danger-soft text-uf-danger"
                            : step.priority === 2
                              ? "bg-uf-brand-soft text-uf-brand-ink"
                              : step.priority === 4
                                ? "bg-uf-teal-soft text-uf-teal-ink"
                                : "bg-uf-surface-muted text-uf-ink-2"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="line-clamp-1 text-xs font-extrabold text-uf-ink">
                          {step.title}
                        </div>
                        <div className="mt-0.5 line-clamp-1 text-[11px] font-medium text-uf-ink-3">
                          {step.reason} • {step.progressPercent}%
                        </div>
                      </div>
                    </div>
                    <Link
                      href={`/learn/${step.courseId}`}
                      className="shrink-0 rounded-full bg-uf-brand-soft px-3 py-1 text-[11px] font-extrabold text-uf-brand-ink hover:bg-uf-brand hover:text-white"
                    >
                      {step.actionLabel}
                    </Link>
                  </li>
                ))}
              </ol>
            )}

            {recommendations.length > 0 && (
              <div className="mt-5">
                <h3 className="mb-2.5 text-sm font-extrabold text-uf-ink">كورسات مقترحة لك</h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {recommendations.map((c) => (
                    <Link
                      key={c.id}
                      href={`/courses/${c.slug}`}
                      className="rounded-uf-xl border border-uf-border bg-uf-canvas p-3 transition hover:border-uf-brand/40"
                    >
                      <div className="line-clamp-1 text-xs font-extrabold text-uf-ink">
                        {c.title}
                      </div>
                      <div className="mt-1 text-[11px] font-bold text-uf-brand-ink">
                        {c.price > 0 ? formatPrice(c.price) : "مجاني"} ←
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Learning Goals */}
          <div>
            <h3 className="mb-3 text-sm font-extrabold text-uf-ink">أهدافي التعليمية</h3>
            {!goalsSchemaReady || isDemo ? (
              <div className="rounded-uf-xl border border-dashed border-uf-border-strong p-5 text-xs leading-6 text-uf-ink-3">
                {isDemo
                  ? "الأهداف التعليمية القابلة للحفظ تتفعل بعد ربط Supabase."
                  : "لتفعيل حفظ الأهداف، طبّق ملف الترحيل patch_student_experience.sql على قاعدة البيانات."}
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleAddGoal}
                  className="mb-4 space-y-2.5 rounded-uf-xl border border-uf-border bg-uf-canvas p-3.5"
                >
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: إنهاء الوحدة الثانية من الفيزياء هذا الأسبوع"
                    className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2 text-xs font-semibold text-uf-ink placeholder:text-uf-ink-3 focus:border-uf-brand focus:outline-none"
                    maxLength={160}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-uf-ink-2">
                      دروس/أسبوع:
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={weeklyTarget}
                        onChange={(e) => setWeeklyTarget(Number(e.target.value) || 1)}
                        className="w-16 rounded-lg border border-uf-border bg-uf-surface px-2 py-1 text-xs font-bold text-uf-ink"
                      />
                    </label>
                    <input
                      type="date"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      className="rounded-lg border border-uf-border bg-uf-surface px-2 py-1 text-[11px] font-bold text-uf-ink"
                    />
                    <button
                      type="submit"
                      disabled={isPending}
                      className="ms-auto rounded-full bg-uf-brand px-4 py-1.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover disabled:opacity-60"
                    >
                      + إضافة هدف
                    </button>
                  </div>
                  {goalError && <p className="text-[11px] font-bold text-uf-danger">{goalError}</p>}
                </form>

                {goals.length === 0 ? (
                  <p className="text-center text-xs font-medium text-uf-ink-3">
                    لسه مأضفتش أهداف — اكتب أول هدف ليك فوق.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {goals.map((g) => (
                      <li
                        key={g.id}
                        className="flex items-center justify-between gap-2 rounded-uf-xl border border-uf-border bg-uf-canvas px-3.5 py-2.5"
                      >
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleGoal(g)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-start"
                        >
                          <span
                            className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] font-black ${
                              g.status === "completed"
                                ? "border-uf-teal bg-uf-teal text-white"
                                : "border-uf-border-strong text-transparent"
                            }`}
                          >
                            ✓
                          </span>
                          <span className="min-w-0">
                            <span
                              className={`block truncate text-xs font-bold ${
                                g.status === "completed"
                                  ? "text-uf-ink-3 line-through"
                                  : "text-uf-ink"
                              }`}
                            >
                              {g.title}
                            </span>
                            <span className="block text-[10px] font-semibold text-uf-ink-3">
                              {g.weekly_lessons_target} دروس أسبوعيًا
                              {g.target_date ? ` • حتى ${g.target_date}` : ""}
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDeleteGoal(g.id)}
                          aria-label="حذف الهدف"
                          className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold text-uf-ink-3 hover:bg-uf-danger-soft hover:text-uf-danger"
                        >
                          حذف
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ---------- TAB 2: Student Analytics ---------- */}
      {tab === "analytics" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                label: "نسبة الإنجاز الكلية",
                value: `${analytics.overallCompletionPercent}%`,
                hint: `${analytics.totalLessonsCompleted} من ${analytics.totalLessons} درس`,
              },
              {
                label: "متوسط الامتحانات",
                value: analytics.avgQuizPercent !== null ? `${analytics.avgQuizPercent}%` : "—",
                hint: `${analytics.releasedExamsCount} نتيجة معتمدة`,
              },
              {
                label: "نسبة النجاح",
                value: analytics.quizPassRate !== null ? `${analytics.quizPassRate}%` : "—",
                hint: `${analytics.passedExamsCount} امتحان ناجح`,
              },
              {
                label: "تسليم الواجبات",
                value: `${analytics.assignmentsSubmitted}/${analytics.assignmentsTotal}`,
                hint: "واجب مُسلّم من الإجمالي",
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-uf-xl border border-uf-border bg-uf-canvas p-3.5"
              >
                <div className="text-[11px] font-bold text-uf-ink-3">{card.label}</div>
                <div className="mt-1.5 text-xl font-extrabold text-uf-ink">{card.value}</div>
                <div className="mt-1 text-[10px] font-semibold text-uf-ink-3">{card.hint}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-uf-xl border border-uf-teal/30 bg-uf-teal-soft/50 p-4">
              <h3 className="text-xs font-extrabold text-uf-teal-ink">💪 نقاط قوتك</h3>
              {analytics.strengths.length === 0 ? (
                <p className="mt-2 text-xs text-uf-ink-3">
                  أكمل دروسًا وامتحانات أكثر لتظهر نقاط قوتك تلقائيًا.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {analytics.strengths.map((s) => (
                    <li key={s.label} className="text-xs">
                      <div className="font-extrabold text-uf-ink">{s.label}</div>
                      <div className="text-[11px] font-medium text-uf-ink-2">{s.detail}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-uf-xl border border-uf-warning/30 bg-uf-warning-soft/50 p-4">
              <h3 className="text-xs font-extrabold text-uf-warning">🎯 نقاط تحتاج تركيز</h3>
              {analytics.weaknesses.length === 0 ? (
                <p className="mt-2 text-xs text-uf-ink-3">
                  أداء ممتاز — لا توجد نقاط ضعف واضحة حاليًا.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {analytics.weaknesses.map((w) => (
                    <li key={w.label} className="text-xs">
                      <div className="font-extrabold text-uf-ink">{w.label}</div>
                      <div className="text-[11px] font-medium text-uf-ink-2">{w.detail}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---------- TAB 3: Gamification & Leaderboard ---------- */}
      {tab === "gamification" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="rounded-uf-xl border border-uf-border bg-uf-canvas p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-uf-ink-3">المستوى الحالي</div>
                  <div className="mt-0.5 text-2xl font-black text-uf-ink">
                    المستوى {levelInfo.level}
                  </div>
                </div>
                <div className="text-end">
                  <div className="text-lg font-black text-uf-brand-ink">{totalXp} XP</div>
                  <div className="text-[11px] font-bold text-uf-warning">🔥 سلسلة {streak} يوم</div>
                </div>
              </div>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-uf-surface-muted">
                <div
                  className="h-full rounded-full bg-[linear-gradient(90deg,#17a99a,#246afd)]"
                  style={{ width: `${levelInfo.progressPercent}%` }}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] font-bold text-uf-ink-3">
                <span>{levelInfo.currentLevelMinXp} XP</span>
                <span>التالي: {levelInfo.nextLevelMinXp} XP</span>
              </div>
            </div>

            <div>
              <h3 className="mb-2.5 text-sm font-extrabold text-uf-ink">
                الأوسمة ({earnedBadgesCount}/{badges.length})
              </h3>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {badges.map((b) => (
                  <div
                    key={b.id}
                    className={`rounded-uf-xl border p-3 text-center ${
                      b.earned
                        ? "border-uf-gold/50 bg-uf-gold-soft/40"
                        : "border-uf-border bg-uf-canvas opacity-55"
                    }`}
                  >
                    <div className="text-2xl" aria-hidden="true">
                      {b.icon}
                    </div>
                    <div className="mt-1 text-xs font-extrabold text-uf-ink">{b.title}</div>
                    <div className="mt-0.5 text-[10px] font-medium text-uf-ink-3">
                      {b.description}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-extrabold text-uf-ink">🏅 لوحة المتصدرين</h3>
            {!gamificationSchemaReady || isDemo ? (
              <div className="rounded-uf-xl border border-dashed border-uf-border-strong p-5 text-xs leading-6 text-uf-ink-3">
                {isDemo
                  ? "لوحة المتصدرين ونقاط XP الحقيقية تتفعل بعد ربط Supabase."
                  : "لتفعيل XP ولوحة المتصدرين، طبّق ملف الترحيل patch_student_experience.sql."}
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="rounded-uf-xl border border-dashed border-uf-border-strong p-5 text-center text-xs text-uf-ink-3">
                لا توجد بيانات متصدرين بعد — أكمل درسًا لتكون الأول!
              </div>
            ) : (
              <ol className="space-y-2">
                {leaderboard.map((row) => {
                  const isMe = row.student_id === currentUserId;
                  return (
                    <li
                      key={row.student_id}
                      className={`flex items-center justify-between gap-3 rounded-uf-xl border px-4 py-2.5 ${
                        isMe
                          ? "border-uf-brand/40 bg-uf-brand-soft"
                          : "border-uf-border bg-uf-canvas"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-uf-surface text-xs font-black text-uf-ink">
                          {row.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-uf-ink">
                            {row.display_name} {isMe ? "(أنت)" : ""}
                          </div>
                          <div className="text-[10px] font-semibold text-uf-ink-3">
                            المستوى {row.level} • 🔥 {row.current_streak} يوم
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-black text-uf-brand-ink">
                        {row.total_xp} XP
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
