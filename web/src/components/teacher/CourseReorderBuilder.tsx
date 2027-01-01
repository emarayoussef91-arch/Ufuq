"use client";

import { useState, useTransition } from "react";
import { moveItemByIndex } from "@/lib/utils/teacher-analytics";
import { reorderLessonsAction, reorderSectionsAction } from "@/app/actions/teacher-enhancements";

export type ReorderSectionItem = {
  id: string;
  title: string;
  lessons: Array<{ id: string; title: string; type: string }>;
};

export default function CourseReorderBuilder({
  courseId,
  initialSections,
}: {
  courseId: string;
  initialSections: ReorderSectionItem[];
}) {
  const [sections, setSections] = useState<ReorderSectionItem[]>(initialSections);
  const [dragSectionIdx, setDragSectionIdx] = useState<number | null>(null);
  const [dragLesson, setDragLesson] = useState<{ sectionIdx: number; lessonIdx: number } | null>(
    null,
  );
  const [statusMsg, setStatusMsg] = useState("");
  const [isPending, startTransition] = useTransition();

  function persistSections(next: ReorderSectionItem[]) {
    setSections(next);
    setStatusMsg("");
    startTransition(async () => {
      const res = await reorderSectionsAction(
        courseId,
        next.map((s) => s.id),
      );
      setStatusMsg(res.ok ? "تم حفظ ترتيب الأقسام ✅" : (res.error ?? "تعذر الحفظ"));
    });
  }

  function persistLessons(sectionIdx: number, nextLessons: ReorderSectionItem["lessons"]) {
    const next = sections.map((s, idx) =>
      idx === sectionIdx ? { ...s, lessons: nextLessons } : s,
    );
    setSections(next);
    setStatusMsg("");
    const section = next[sectionIdx];
    startTransition(async () => {
      const res = await reorderLessonsAction(
        courseId,
        section.id,
        nextLessons.map((l) => l.id),
      );
      setStatusMsg(res.ok ? "تم حفظ ترتيب الدروس ✅" : (res.error ?? "تعذر الحفظ"));
    });
  }

  if (sections.length === 0) return null;

  return (
    <section
      aria-label="إعادة ترتيب الكورس بالسحب والإفلات"
      className="rounded-uf-xl border border-uf-border bg-uf-surface p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-uf-ink">
            ↕️ ترتيب الأقسام والدروس (سحب وإفلات)
          </h3>
          <p className="text-[11px] font-medium text-uf-ink-3">
            اسحب الأقسام أو الدروس لإعادة الترتيب أو استخدم أزرار الأسهم.
          </p>
        </div>
        {statusMsg && (
          <span className="rounded-full bg-uf-teal-soft px-3 py-1 text-[11px] font-bold text-uf-teal-ink">
            {statusMsg}
          </span>
        )}
      </div>

      <ol className="space-y-3">
        {sections.map((section, sIdx) => (
          <li
            key={section.id}
            draggable
            onDragStart={() => setDragSectionIdx(sIdx)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragSectionIdx === null || dragSectionIdx === sIdx) return;
              const next = moveItemByIndex(sections, dragSectionIdx, sIdx);
              setDragSectionIdx(null);
              persistSections(next);
            }}
            className="rounded-xl border border-uf-border bg-uf-canvas p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="cursor-grab text-uf-ink-3" aria-hidden="true">
                  ⋮⋮
                </span>
                <span className="text-xs font-extrabold text-uf-ink">
                  {sIdx + 1}. {section.title}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={isPending || sIdx === 0}
                  onClick={() => persistSections(moveItemByIndex(sections, sIdx, sIdx - 1))}
                  className="rounded-lg border border-uf-border px-2 py-0.5 text-[11px] font-bold disabled:opacity-40"
                  aria-label="تحريك القسم للأعلى"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={isPending || sIdx === sections.length - 1}
                  onClick={() => persistSections(moveItemByIndex(sections, sIdx, sIdx + 1))}
                  className="rounded-lg border border-uf-border px-2 py-0.5 text-[11px] font-bold disabled:opacity-40"
                  aria-label="تحريك القسم للأسفل"
                >
                  ↓
                </button>
              </div>
            </div>

            {section.lessons.length > 0 && (
              <ol className="mt-2.5 space-y-1.5 ps-5">
                {section.lessons.map((lesson, lIdx) => (
                  <li
                    key={lesson.id}
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setDragLesson({ sectionIdx: sIdx, lessonIdx: lIdx });
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.stopPropagation();
                      if (
                        !dragLesson ||
                        dragLesson.sectionIdx !== sIdx ||
                        dragLesson.lessonIdx === lIdx
                      ) {
                        return;
                      }
                      const nextLessons = moveItemByIndex(
                        section.lessons,
                        dragLesson.lessonIdx,
                        lIdx,
                      );
                      setDragLesson(null);
                      persistLessons(sIdx, nextLessons);
                    }}
                    className="flex items-center justify-between gap-2 rounded-lg border border-uf-border bg-uf-surface px-3 py-1.5 text-[11px]"
                  >
                    <span className="truncate font-semibold text-uf-ink-2">
                      ⋮⋮ {lIdx + 1}. {lesson.title}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={isPending || lIdx === 0}
                        onClick={() =>
                          persistLessons(sIdx, moveItemByIndex(section.lessons, lIdx, lIdx - 1))
                        }
                        className="rounded border border-uf-border px-1.5 py-0.5 text-[10px] disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={isPending || lIdx === section.lessons.length - 1}
                        onClick={() =>
                          persistLessons(sIdx, moveItemByIndex(section.lessons, lIdx, lIdx + 1))
                        }
                        className="rounded border border-uf-border px-1.5 py-0.5 text-[10px] disabled:opacity-40"
                      >
                        ↓
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
