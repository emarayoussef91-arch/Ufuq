"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type {
  CourseAssignmentSummary,
  CourseQuizSummary,
  Lesson,
  LiveSessionPublic,
  Section,
} from "@/lib/types";
import {
  formatCairoDateTime,
  formatDuration,
  formatNumber,
  lessonTypeLabels,
  toEmbedUrl,
} from "@/lib/utils/format";
import { markLessonProgressAction } from "@/app/actions/progress";
import LiveSessionsBanner from "@/components/courses/LiveSessionsBanner";
import StudyPath from "@/components/learning/StudyPath";
import LessonToolsPanel from "@/components/learning/LessonToolsPanel";

type ProgressItem = {
  lesson_id: string;
  completed_at: string | null;
  last_viewed_at: string | null;
};

type Props = {
  courseId: string;
  title: string;
  teacherName: string;
  sections: Array<Section & { lessons: Lesson[] }>;
  quizzes?: CourseQuizSummary[];
  assignments?: CourseAssignmentSummary[];
  initialProgress?: ProgressItem[];
  initialLessonId?: string | null;
  liveSessions?: LiveSessionPublic[];
  serverNow?: string;
  canJoinAnytime?: boolean;
  currentUserId?: string;
};

export default function CoursePlayer({
  courseId,
  title,
  teacherName,
  sections,
  quizzes = [],
  assignments = [],
  initialProgress = [],
  initialLessonId = null,
  liveSessions = [],
  serverNow,
  canJoinAnytime = false,
  currentUserId = "",
}: Props) {
  const flat = useMemo(() => sections.flatMap((s) => s.lessons), [sections]);
  const [activeId, setActiveId] = useState<string | null>(() => {
    if (initialLessonId && flat.some((l) => l.id === initialLessonId)) return initialLessonId;
    return flat[0]?.id ?? null;
  });
  const active = flat.find((l) => l.id === activeId) ?? flat[0] ?? null;

  // lesson_id → وقت الإكمال
  const [completed, setCompleted] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const p of initialProgress) {
      if (p.completed_at) map[p.lesson_id] = p.completed_at;
    }
    return map;
  });
  const [savingComplete, setSavingComplete] = useState(false);
  const [progressError, setProgressError] = useState("");
  const viewedRef = useRef<Set<string>>(new Set());

  // أول ما الطالب يفتح درس — نسجّل إنه شاهده
  useEffect(() => {
    if (!active) return;
    if (viewedRef.current.has(active.id)) return;
    viewedRef.current.add(active.id);
    void markLessonProgressAction({ courseId, lessonId: active.id, completed: false });
  }, [active, courseId]);

  async function markComplete(lessonId: string) {
    if (savingComplete || completed[lessonId]) return;
    setProgressError("");
    setSavingComplete(true);
    const res = await markLessonProgressAction({ courseId, lessonId, completed: true });
    setSavingComplete(false);
    if (!res.ok) {
      setProgressError(res.error ?? "تعذر حفظ تقدمك، حاول تاني");
      return;
    }
    setCompleted((prev) => ({ ...prev, [lessonId]: new Date().toISOString() }));
  }

  const indexInFlat = active ? flat.findIndex((l) => l.id === active.id) : -1;
  const prev = indexInFlat > 0 ? flat[indexInFlat - 1] : null;
  const next = indexInFlat >= 0 && indexInFlat < flat.length - 1 ? flat[indexInFlat + 1] : null;

  const completedCount = flat.filter((l) => Boolean(completed[l.id])).length;
  const percent = flat.length > 0 ? Math.round((completedCount / flat.length) * 100) : 0;
  const activeCompleted = active ? Boolean(completed[active.id]) : false;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link
            href="/dashboard"
            className="text-xs font-bold text-uf-ink-3 hover:text-uf-brand-ink"
          >
            ← رجوع لكورساتي
          </Link>
          <h1 className="mt-1 text-xl font-black text-uf-ink md:text-2xl">{title}</h1>
          {teacherName && (
            <p className="mt-0.5 text-xs font-bold text-uf-brand-ink">مع {teacherName}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-uf-surface-muted px-3 py-1 text-xs font-bold text-uf-ink-2">
            {flat.length} درس
          </span>
          <Link
            href={`/learn/${courseId}/progress`}
            className="rounded-xl border border-uf-brand/25 bg-uf-brand-soft px-3.5 py-2 text-xs font-extrabold text-uf-brand-ink transition hover:bg-uf-brand-soft"
          >
            📊 تقدمي ودرجاتي
          </Link>
        </div>
      </div>

      {liveSessions.length > 0 && serverNow && (
        <div className="mb-5">
          <LiveSessionsBanner
            sessions={liveSessions}
            serverNow={serverNow}
            canJoinAnytime={canJoinAnytime}
          />
        </div>
      )}

      {flat.length > 0 && (
        <div className="mb-5">
          <StudyPath
            lessons={flat}
            completedMap={completed}
            activeLessonId={active?.id ?? null}
            onSelect={(id) => setActiveId(id)}
          />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Player */}
        <div className="space-y-4 lg:col-span-2">
          <div className="overflow-hidden rounded-uf-xl border border-uf-border bg-uf-navy-950">
            {active ? (
              active.type === "video" ? (
                <VideoBox lesson={active} />
              ) : active.type === "pdf" ? (
                <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 p-8 text-center text-white">
                  <span className="text-5xl">📄</span>
                  <div>
                    <h3 className="text-lg font-extrabold">{active.title}</h3>
                    <p className="mt-1 text-sm text-uf-ink-3">ملف PDF مرفق مع الدرس</p>
                  </div>
                  {active.content_url ? (
                    <a
                      href={active.content_url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl bg-uf-gold px-6 py-2.5 text-sm font-extrabold text-uf-warning hover:bg-uf-gold/90"
                    >
                      فتح الملف / تحميله
                    </a>
                  ) : (
                    <p className="text-xs text-uf-ink-3">المدرس لسه مضافش رابط الملف.</p>
                  )}
                </div>
              ) : (
                <div className="min-h-[320px] bg-uf-surface p-6">
                  <h3 className="mb-3 text-lg font-black text-uf-ink">{active.title}</h3>
                  <div className="whitespace-pre-wrap text-sm leading-8 text-uf-ink-2">
                    {active.text_content || "المدرس لسه مضافش محتوى للدرس ده."}
                  </div>
                </div>
              )
            ) : (
              <div className="flex min-h-[320px] items-center justify-center p-8 text-sm text-uf-ink-3">
                الكورس لسه مفيهوش دروس.
              </div>
            )}
          </div>

          {active && (
            <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[11px] font-extrabold text-uf-brand-ink">
                    {lessonTypeLabels[active.type] ?? active.type}
                  </span>
                  <h2 className="truncate text-base font-extrabold text-uf-ink">{active.title}</h2>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    disabled={!prev}
                    onClick={() => prev && setActiveId(prev.id)}
                    className="rounded-xl border border-uf-border bg-uf-surface px-4 py-2 text-xs font-bold text-uf-ink-2 transition hover:border-uf-brand hover:text-uf-brand-ink disabled:opacity-40"
                  >
                    السابق
                  </button>
                  {activeCompleted ? (
                    <span className="rounded-xl bg-[#21b8a6]/15 px-4 py-2 text-xs font-extrabold text-[#149384] dark:text-[#3dd5c3]">
                      ✓ تم إكمال الدرس
                    </span>
                  ) : (
                    <button
                      onClick={() => void markComplete(active.id)}
                      disabled={savingComplete}
                      className="btn-accent rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-60"
                    >
                      {savingComplete ? "جاري الحفظ..." : "✓ تم إكمال الدرس"}
                    </button>
                  )}
                  <button
                    disabled={!next}
                    onClick={() => next && setActiveId(next.id)}
                    className="rounded-xl bg-uf-brand px-4 py-2 text-xs font-extrabold text-white hover:bg-uf-brand-hover disabled:opacity-40"
                  >
                    الدرس التالي
                  </button>
                </div>
              </div>
              {progressError && (
                <p className="mt-3 rounded-xl bg-uf-danger-soft px-3 py-2 text-xs font-semibold leading-6 text-uf-danger">
                  {progressError}
                </p>
              )}
            </div>
          )}

          {active && (
            <LessonToolsPanel
              courseId={courseId}
              lessonId={active.id}
              canModerate={canJoinAnytime}
              currentUserId={currentUserId}
            />
          )}
        </div>

        {/* Sidebar */}
        <aside className="space-y-4">
          <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-uf-ink">محتوى الكورس</h2>
              <span className="text-[11px] font-extrabold text-uf-brand-ink">
                {completedCount} / {flat.length} مكتمل
              </span>
            </div>
            <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-uf-surface-muted">
              <div
                className="h-full rounded-full bg-gradient-to-l from-uf-brand to-uf-teal transition-all"
                style={{ width: `${percent}%` }}
              />
            </div>
            <div className="max-h-[70vh] space-y-3 overflow-y-auto pl-1">
              {sections.map((sec, si) => (
                <div key={sec.id}>
                  <div className="mb-1.5 flex items-center justify-between px-1 text-xs font-extrabold text-uf-ink-3">
                    <span>
                      <span className="ml-1 text-uf-brand-ink">
                        {String(si + 1).padStart(2, "0")}
                      </span>{" "}
                      {sec.title}
                    </span>
                    <span>{sec.lessons.length} دروس</span>
                  </div>
                  <ul className="space-y-1">
                    {sec.lessons.map((l) => {
                      const isActive = active?.id === l.id;
                      const isDone = Boolean(completed[l.id]);
                      return (
                        <li key={l.id}>
                          <button
                            onClick={() => setActiveId(l.id)}
                            className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-right text-sm transition ${
                              isActive
                                ? "bg-uf-brand-soft font-extrabold text-uf-brand-ink"
                                : "font-semibold text-uf-ink-2 hover:bg-uf-surface-muted"
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <span>
                                {isDone
                                  ? "✅"
                                  : l.type === "video"
                                    ? "▶️"
                                    : l.type === "pdf"
                                      ? "📄"
                                      : "📝"}
                              </span>
                              <span className="truncate">{l.title}</span>
                            </span>
                            <span className="shrink-0 text-[10px] font-bold text-uf-ink-3">
                              {l.duration_seconds ? formatDuration(l.duration_seconds) : ""}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          {assignments.length > 0 && (
            <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-4">
              <h2 className="mb-1 text-sm font-black text-uf-ink">📋 الواجبات والتاسكات</h2>
              <p className="mb-3 text-[11px] font-semibold text-uf-ink-3">
                سلّم الواجب كتابة أو ارفع صورة/PDF، والمدرس يصححه ويكتب تقييمه.
              </p>
              <ul className="space-y-2">
                {assignments.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/learn/${courseId}/assignments/${a.id}`}
                      className="block rounded-xl border border-uf-border p-3 transition hover:border-uf-brand hover:bg-uf-brand-soft/40"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-extrabold text-uf-ink">{a.title}</span>
                        {a.submission_status === "reviewed" ? (
                          <span className="shrink-0 rounded-md bg-uf-teal-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-teal-ink">
                            ✓ متصحح
                          </span>
                        ) : a.submission_status === "pending" ? (
                          <span className="shrink-0 rounded-md bg-uf-warning-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-warning">
                            مستني التصحيح ⏳
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-md bg-uf-brand-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-brand-ink">
                            جديد
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-uf-ink-3">
                        {a.due_at && <span>آخر موعد: {formatCairoDateTime(a.due_at)}</span>}
                        <span>• الدرجة من {formatNumber(a.max_grade)}</span>
                        {a.submission_status === "reviewed" && a.grade !== null && (
                          <>
                            <span>•</span>
                            <span className="text-uf-teal-ink">
                              درجتك {formatNumber(a.grade)} / {formatNumber(a.max_grade)}
                            </span>
                          </>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {quizzes.length > 0 && (
            <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-4">
              <h2 className="mb-1 text-sm font-black text-uf-ink">📝 الامتحانات والكويزات</h2>
              <p className="mb-3 text-[11px] font-semibold text-uf-ink-3">
                اختبر مستواك بعد ما تخلص الدروس.
              </p>
              <ul className="space-y-2">
                {quizzes.map((q) => {
                  const attempts = Number(q.attempts_count ?? 0);
                  const pendingReview = Boolean(q.pending_review);
                  const best =
                    q.best_percent !== null && q.best_percent !== undefined
                      ? Math.round(Number(q.best_percent))
                      : null;
                  return (
                    <li key={q.id}>
                      <Link
                        href={`/learn/${courseId}/quiz/${q.id}`}
                        className="block rounded-xl border border-uf-border p-3 transition hover:border-uf-brand hover:bg-uf-brand-soft/40"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-extrabold text-uf-ink">{q.title}</span>
                          {q.passed ? (
                            <span className="shrink-0 rounded-md bg-uf-teal-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-teal-ink">
                              ناجح ✓
                            </span>
                          ) : pendingReview ? (
                            <span className="shrink-0 rounded-md bg-uf-warning-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-warning">
                              مستني المراجعة ⏳
                            </span>
                          ) : attempts > 0 ? (
                            <span className="shrink-0 rounded-md bg-uf-surface-muted px-2 py-0.5 text-[10px] font-extrabold text-uf-ink-2">
                              تم التسليم
                            </span>
                          ) : (
                            <span className="shrink-0 rounded-md bg-uf-brand-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-brand-ink">
                              جديد
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-uf-ink-3">
                          <span>{Number(q.questions_count ?? 0)} سؤال</span>
                          <span>•</span>
                          <span>النجاح {q.pass_percent}%</span>
                          {q.time_limit_minutes ? (
                            <>
                              <span>•</span>
                              <span>{q.time_limit_minutes} دقيقة</span>
                            </>
                          ) : null}
                          {best !== null && (
                            <>
                              <span>•</span>
                              <span className={q.passed ? "text-uf-teal-ink" : "text-uf-ink-3"}>
                                نتيجتك {best}%
                              </span>
                            </>
                          )}
                          {pendingReview && (
                            <>
                              <span>•</span>
                              <span className="text-uf-warning">
                                النتيجة تظهر بعد مراجعة المدرس
                              </span>
                            </>
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <div className="rounded-uf-xl border border-uf-border bg-uf-surface-muted p-4 text-xs font-semibold leading-6 text-uf-ink-3">
            💡 تقدر ترجع لأي درس في أي وقت من القائمة. <span className="hidden">{courseId}</span>
          </div>
        </aside>
      </div>
    </div>
  );
}

function VideoBox({ lesson }: { lesson: Lesson }) {
  const url = lesson.video_url;
  const embed = url ? toEmbedUrl(url) : null;

  if (!url) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 p-8 text-center text-uf-ink-3">
        <span className="text-5xl">🎬</span>
        <p className="text-sm font-bold">فيديو الدرس مش متاح حاليًا</p>
        <p className="text-xs text-uf-ink-3">لو انت صاحب الكورس أضف رابط الفيديو من لوحة المدرس.</p>
      </div>
    );
  }
  if (embed) {
    return (
      <div className="aspect-video w-full">
        <iframe
          src={embed}
          title={lesson.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="h-full w-full"
        />
      </div>
    );
  }
  return (
    <div className="aspect-video w-full bg-black">
      <video src={url} controls controlsList="nodownload" className="h-full w-full" />
    </div>
  );
}
