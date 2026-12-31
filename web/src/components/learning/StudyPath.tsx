"use client";

import { useEffect, useRef } from "react";
import type { Lesson } from "@/lib/types";

type Props = {
  lessons: Lesson[];
  completedMap: Record<string, string>;
  activeLessonId: string | null;
  onSelect: (lessonId: string) => void;
  /** Default true inside CoursePlayer (already gated by server + RLS). */
  canOpen?: boolean;
};

/**
 * طريق المذاكرة: يعرض دروس الكورس كمحطات متصلة.
 * - المحطات المكتملة منوّرة باللون الأخضر مع علامة ✓
 * - المحطة الحالية مميّزة بإطار أزرق/بنفسجي ويتم عمل scroll تلقائي لها
 * موبايل أولاً وRTL بدون أي مكتبات خارجية.
 */
export default function StudyPath({
  lessons,
  completedMap,
  activeLessonId,
  onSelect,
  canOpen = true,
}: Props) {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!activeLessonId || !activeRef.current) return;
    activeRef.current.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [activeLessonId]);

  if (lessons.length === 0) return null;

  const completedCount = lessons.filter((l) => Boolean(completedMap[l.id])).length;
  const percent = Math.round((completedCount / lessons.length) * 100);

  return (
    <section
      aria-label="طريق المذاكرة"
      dir="rtl"
      className="rounded-uf-xl border border-uf-border bg-uf-surface p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-black text-uf-ink">طريق المذاكرة</h2>
          <span className="rounded-full bg-uf-brand-soft px-2.5 py-0.5 text-[11px] font-extrabold text-uf-brand-ink">
            {completedCount} / {lessons.length} • {percent}%
          </span>
        </div>
        <div
          className="h-2 w-28 overflow-hidden rounded-full bg-uf-surface-muted sm:w-40"
          aria-hidden="true"
        >
          <div
            className="h-full rounded-full bg-gradient-to-l from-[#21b8a6] to-uf-teal transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <ol className="flex items-start gap-0 overflow-x-auto pb-2 pt-1">
        {lessons.map((lesson, idx) => {
          const isDone = Boolean(completedMap[lesson.id]);
          const isActive = lesson.id === activeLessonId;
          const prevDone = idx > 0 && Boolean(completedMap[lessons[idx - 1].id]);

          return (
            <li key={lesson.id} className="flex shrink-0 items-start">
              {idx > 0 && (
                <span
                  aria-hidden="true"
                  className={`mt-4 h-1 w-6 rounded-full sm:w-10 transition-colors ${
                    prevDone && isDone
                      ? "bg-[#21b8a6] shadow-[0_0_8px_rgba(33,184,166,0.55)]"
                      : prevDone
                        ? "bg-gradient-to-l from-uf-teal to-uf-border"
                        : "bg-uf-surface-muted"
                  }`}
                />
              )}
              <button
                ref={isActive ? activeRef : null}
                type="button"
                disabled={!canOpen}
                onClick={() => {
                  if (canOpen) onSelect(lesson.id);
                }}
                title={canOpen ? lesson.title : "غير متاح — اشترك في الكورس لفتح الدرس"}
                aria-current={isActive ? "step" : undefined}
                className={`group flex w-20 flex-col items-center gap-1.5 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:w-24 ${
                  canOpen ? "cursor-pointer" : "cursor-not-allowed opacity-70"
                }`}
              >
                <span
                  className={`grid h-9 w-9 place-items-center rounded-full text-xs font-black transition-all ${
                    isDone
                      ? "bg-[#21b8a6] text-[#07201d] shadow-[0_0_12px_rgba(33,184,166,0.6)] ring-4 ring-[#21b8a6]/20"
                      : isActive
                        ? "bg-uf-brand text-white ring-4 ring-brand/20"
                        : "border-2 border-uf-border bg-uf-surface-muted text-uf-ink-3 group-hover:border-uf-brand group-hover:text-uf-brand-ink"
                  }`}
                >
                  {isDone ? "✓" : idx + 1}
                </span>
                <span
                  className={`line-clamp-2 w-full px-0.5 text-[11px] leading-4 ${
                    isActive
                      ? "font-extrabold text-uf-brand-ink"
                      : isDone
                        ? "font-bold text-[#149384] dark:text-[#3dd5c3]"
                        : "font-semibold text-uf-ink-2"
                  }`}
                >
                  {lesson.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
