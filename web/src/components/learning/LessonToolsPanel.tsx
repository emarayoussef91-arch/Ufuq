"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  createDiscussionAction,
  createLessonNoteAction,
  deleteDiscussionAction,
  deleteLessonNoteAction,
  fetchLessonDiscussionsAction,
  fetchLessonNotesAction,
  toggleDiscussionModerationAction,
  updateLessonNoteAction,
} from "@/app/actions/student-experience";
import type { LessonNoteRow } from "@/lib/services/student-experience";
import {
  filterNotes,
  formatVideoTimestamp,
  groupDiscussionThreads,
  type DiscussionRow,
} from "@/lib/utils/student-tools";
import { formatCairoDateTime } from "@/lib/utils/format";

type Props = {
  courseId: string;
  lessonId: string;
  canModerate: boolean;
  currentUserId?: string;
};

type ToolTab = "notes" | "discussions";

export default function LessonToolsPanel({
  courseId,
  lessonId,
  canModerate,
  currentUserId = "",
}: Props) {
  const [tab, setTab] = useState<ToolTab>("notes");
  const [isPending, startTransition] = useTransition();

  // Notes state
  const [notes, setNotes] = useState<LessonNoteRow[]>([]);
  const [notesReady, setNotesReady] = useState(true);
  const [noteContent, setNoteContent] = useState("");
  const [noteTimestamp, setNoteTimestamp] = useState("");
  const [noteTag, setNoteTag] = useState("");
  const [noteSearch, setNoteSearch] = useState("");
  const [activeTagFilter, setActiveTagFilter] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteError, setNoteError] = useState("");

  // Discussions state
  const [discussions, setDiscussions] = useState<DiscussionRow[]>([]);
  const [discReady, setDiscReady] = useState(true);
  const [questionBody, setQuestionBody] = useState("");
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [discError, setDiscError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void fetchLessonNotesAction(courseId, lessonId).then((res) => {
      if (cancelled || !res.ok || !res.data) return;
      setNotes(res.data.items);
      setNotesReady(res.data.schemaReady);
    });
    void fetchLessonDiscussionsAction(courseId, lessonId).then((res) => {
      if (cancelled || !res.ok || !res.data) return;
      setDiscussions(res.data.items);
      setDiscReady(res.data.schemaReady);
    });
    return () => {
      cancelled = true;
    };
  }, [courseId, lessonId]);

  const uniqueTags = useMemo(
    () => Array.from(new Set(notes.map((n) => n.tag).filter((t): t is string => Boolean(t)))),
    [notes],
  );
  const filteredNotes = useMemo(
    () => filterNotes(notes, noteSearch, activeTagFilter),
    [notes, noteSearch, activeTagFilter],
  );
  const threads = useMemo(
    () =>
      groupDiscussionThreads(discussions, {
        includeHidden: canModerate,
        viewerId: currentUserId,
      }),
    [discussions, canModerate, currentUserId],
  );

  function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    setNoteError("");
    startTransition(async () => {
      if (editingNoteId) {
        const res = await updateLessonNoteAction({
          noteId: editingNoteId,
          content: noteContent,
          tag: noteTag,
          timestampRaw: noteTimestamp,
        });
        if (!res.ok || !res.data) {
          setNoteError(res.error ?? "تعذر تعديل الملاحظة");
          return;
        }
        setNotes((prev) => prev.map((n) => (n.id === editingNoteId ? res.data! : n)));
        setEditingNoteId(null);
      } else {
        const res = await createLessonNoteAction({
          courseId,
          lessonId,
          content: noteContent,
          tag: noteTag,
          timestampRaw: noteTimestamp,
        });
        if (!res.ok || !res.data) {
          setNoteError(res.error ?? "تعذر حفظ الملاحظة");
          return;
        }
        setNotes((prev) => [res.data!, ...prev]);
      }
      setNoteContent("");
      setNoteTimestamp("");
      setNoteTag("");
    });
  }

  function startEditNote(note: LessonNoteRow) {
    setEditingNoteId(note.id);
    setNoteContent(note.content);
    setNoteTag(note.tag ?? "");
    setNoteTimestamp(formatVideoTimestamp(note.video_timestamp_seconds));
    setNoteError("");
  }

  function handleDeleteNote(noteId: string) {
    setNoteError("");
    startTransition(async () => {
      const res = await deleteLessonNoteAction(noteId);
      if (!res.ok) {
        setNoteError(res.error ?? "تعذر حذف الملاحظة");
        return;
      }
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      if (editingNoteId === noteId) {
        setEditingNoteId(null);
        setNoteContent("");
        setNoteTimestamp("");
        setNoteTag("");
      }
    });
  }

  function handlePostQuestion(e: React.FormEvent) {
    e.preventDefault();
    setDiscError("");
    startTransition(async () => {
      const res = await createDiscussionAction({ courseId, lessonId, body: questionBody });
      if (!res.ok || !res.data) {
        setDiscError(res.error ?? "تعذر نشر السؤال");
        return;
      }
      setDiscussions((prev) => [res.data!, ...prev]);
      setQuestionBody("");
    });
  }

  function handlePostReply(parentId: string) {
    setDiscError("");
    startTransition(async () => {
      const res = await createDiscussionAction({
        courseId,
        lessonId,
        body: replyBody,
        parentId,
      });
      if (!res.ok || !res.data) {
        setDiscError(res.error ?? "تعذر نشر الرد");
        return;
      }
      setDiscussions((prev) => [...prev, res.data!]);
      setReplyBody("");
      setReplyingTo(null);
    });
  }

  function handleModerate(
    discussionId: string,
    field: "is_pinned" | "is_resolved" | "is_hidden",
    value: boolean,
  ) {
    setDiscError("");
    startTransition(async () => {
      const res = await toggleDiscussionModerationAction({ courseId, discussionId, field, value });
      if (!res.ok) {
        setDiscError(res.error ?? "تعذر تحديث حالة المشاركة");
        return;
      }
      setDiscussions((prev) =>
        prev.map((d) => (d.id === discussionId ? { ...d, [field]: value } : d)),
      );
    });
  }

  function handleDeleteDiscussion(discussionId: string) {
    setDiscError("");
    startTransition(async () => {
      const res = await deleteDiscussionAction(courseId, discussionId);
      if (!res.ok) {
        setDiscError(res.error ?? "تعذر حذف المشاركة");
        return;
      }
      setDiscussions((prev) =>
        prev.filter((d) => d.id !== discussionId && d.parent_id !== discussionId),
      );
    });
  }

  return (
    <section
      aria-label="أدوات الدرس"
      className="rounded-uf-xl border border-uf-border bg-uf-surface p-4"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-uf-border pb-3">
        <div className="flex gap-1.5 rounded-full bg-uf-surface-muted p-1">
          <button
            type="button"
            onClick={() => setTab("notes")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
              tab === "notes" ? "bg-uf-brand text-white" : "text-uf-ink-2 hover:text-uf-ink"
            }`}
          >
            📝 ملاحظاتي الذكية ({notes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("discussions")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
              tab === "discussions" ? "bg-uf-brand text-white" : "text-uf-ink-2 hover:text-uf-ink"
            }`}
          >
            💬 الأسئلة والنقاش ({threads.length})
          </button>
        </div>
      </div>

      {/* ---------- Smart Notes ---------- */}
      {tab === "notes" && (
        <div className="space-y-4">
          {!notesReady ? (
            <p className="rounded-xl border border-dashed border-uf-border-strong p-4 text-xs text-uf-ink-3">
              الملاحظات الذكية تتفعل بعد ربط Supabase وتطبيق ملف الترحيل
              patch_student_experience.sql.
            </p>
          ) : (
            <>
              <form onSubmit={handleSaveNote} className="space-y-2.5 rounded-xl bg-uf-canvas p-3">
                <textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  rows={2}
                  maxLength={4000}
                  placeholder="اكتب ملاحظة مرتبطة بهذا الدرس..."
                  className="w-full rounded-xl border border-uf-border bg-uf-surface p-2.5 text-xs font-medium text-uf-ink placeholder:text-uf-ink-3 focus:border-uf-brand focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={noteTimestamp}
                    onChange={(e) => setNoteTimestamp(e.target.value)}
                    placeholder="وقت الفيديو (مثلاً 02:30)"
                    className="w-40 rounded-lg border border-uf-border bg-uf-surface px-2.5 py-1.5 text-[11px] font-bold text-uf-ink"
                  />
                  <input
                    type="text"
                    value={noteTag}
                    onChange={(e) => setNoteTag(e.target.value)}
                    placeholder="وسم (مثلاً: مهم)"
                    maxLength={40}
                    className="w-32 rounded-lg border border-uf-border bg-uf-surface px-2.5 py-1.5 text-[11px] font-bold text-uf-ink"
                  />
                  <div className="ms-auto flex items-center gap-2">
                    {editingNoteId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(null);
                          setNoteContent("");
                          setNoteTag("");
                          setNoteTimestamp("");
                        }}
                        className="rounded-full border border-uf-border px-3 py-1.5 text-[11px] font-bold text-uf-ink-2"
                      >
                        إلغاء
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={isPending}
                      className="rounded-full bg-uf-brand px-4 py-1.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover disabled:opacity-60"
                    >
                      {editingNoteId ? "حفظ التعديل" : "+ حفظ الملاحظة"}
                    </button>
                  </div>
                </div>
                {noteError && <p className="text-[11px] font-bold text-uf-danger">{noteError}</p>}
              </form>

              {notes.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={noteSearch}
                    onChange={(e) => setNoteSearch(e.target.value)}
                    placeholder="ابحث في ملاحظاتك..."
                    className="min-w-[180px] flex-1 rounded-xl border border-uf-border bg-uf-canvas px-3 py-1.5 text-xs text-uf-ink"
                  />
                  {uniqueTags.length > 0 && (
                    <select
                      value={activeTagFilter}
                      onChange={(e) => setActiveTagFilter(e.target.value)}
                      className="rounded-xl border border-uf-border bg-uf-canvas px-2.5 py-1.5 text-xs font-bold text-uf-ink"
                    >
                      <option value="">كل الوسوم</option>
                      {uniqueTags.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {filteredNotes.length === 0 ? (
                <p className="text-center text-xs text-uf-ink-3">
                  {notes.length === 0
                    ? "لا توجد ملاحظات على هذا الدرس بعد."
                    : "لا توجد ملاحظات مطابقة للبحث."}
                </p>
              ) : (
                <ul className="space-y-2">
                  {filteredNotes.map((n) => (
                    <li
                      key={n.id}
                      className="rounded-xl border border-uf-border bg-uf-canvas p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {n.video_timestamp_seconds !== null && (
                            <span className="rounded-full bg-uf-brand-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-brand-ink">
                              ⏱ {formatVideoTimestamp(n.video_timestamp_seconds)}
                            </span>
                          )}
                          {n.tag && (
                            <span className="rounded-full bg-uf-teal-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-teal-ink">
                              #{n.tag}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => startEditNote(n)}
                            className="text-uf-brand-ink hover:underline"
                          >
                            تعديل
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNote(n.id)}
                            className="text-uf-danger hover:underline"
                          >
                            حذف
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap leading-6 text-uf-ink">{n.content}</p>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}

      {/* ---------- Lesson Discussions ---------- */}
      {tab === "discussions" && (
        <div className="space-y-4">
          {!discReady ? (
            <p className="rounded-xl border border-dashed border-uf-border-strong p-4 text-xs text-uf-ink-3">
              نظام الأسئلة والنقاش يتفعل بعد ربط Supabase وتطبيق ملف الترحيل
              patch_student_experience.sql.
            </p>
          ) : (
            <>
              <form onSubmit={handlePostQuestion} className="space-y-2 rounded-xl bg-uf-canvas p-3">
                <textarea
                  value={questionBody}
                  onChange={(e) => setQuestionBody(e.target.value)}
                  rows={2}
                  maxLength={2500}
                  placeholder="اسأل سؤالك عن هذا الدرس وسيرد عليك المدرس أو الزملاء..."
                  className="w-full rounded-xl border border-uf-border bg-uf-surface p-2.5 text-xs font-medium text-uf-ink placeholder:text-uf-ink-3 focus:border-uf-brand focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  {discError ? (
                    <span className="text-[11px] font-bold text-uf-danger">{discError}</span>
                  ) : (
                    <span />
                  )}
                  <button
                    type="submit"
                    disabled={isPending}
                    className="rounded-full bg-uf-brand px-4 py-1.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover disabled:opacity-60"
                  >
                    نشر السؤال
                  </button>
                </div>
              </form>

              {threads.length === 0 ? (
                <p className="text-center text-xs text-uf-ink-3">
                  لا توجد أسئلة على هذا الدرس بعد — كن أول من يسأل!
                </p>
              ) : (
                <ul className="space-y-3">
                  {threads.map((t) => (
                    <li
                      key={t.id}
                      className={`rounded-xl border p-3.5 text-xs ${
                        t.is_hidden
                          ? "border-uf-danger/40 bg-uf-danger-soft/30 opacity-80"
                          : t.is_pinned
                            ? "border-uf-gold/50 bg-uf-gold-soft/20"
                            : "border-uf-border bg-uf-canvas"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold text-uf-ink">{t.author_name}</span>
                          {t.author_role === "teacher" && (
                            <span className="rounded-full bg-uf-brand-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-brand-ink">
                              المدرس
                            </span>
                          )}
                          {t.is_pinned && (
                            <span className="rounded-full bg-uf-gold-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-gold-ink">
                              📌 مثبّت
                            </span>
                          )}
                          {t.is_resolved && (
                            <span className="rounded-full bg-uf-teal-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-teal-ink">
                              ✅ محلول
                            </span>
                          )}
                          <span className="text-[10px] text-uf-ink-3">
                            {formatCairoDateTime(t.created_at)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingTo(replyingTo === t.id ? null : t.id);
                              setReplyBody("");
                            }}
                            className="text-uf-brand-ink hover:underline"
                          >
                            رد
                          </button>
                          {canModerate && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleModerate(t.id, "is_pinned", !t.is_pinned)}
                                className="text-uf-ink-2 hover:underline"
                              >
                                {t.is_pinned ? "إلغاء التثبيت" : "تثبيت"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleModerate(t.id, "is_resolved", !t.is_resolved)}
                                className="text-uf-teal-ink hover:underline"
                              >
                                {t.is_resolved ? "إعادة فتح" : "تم الحل"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleModerate(t.id, "is_hidden", !t.is_hidden)}
                                className="text-uf-warning hover:underline"
                              >
                                {t.is_hidden ? "إظهار" : "إخفاء"}
                              </button>
                            </>
                          )}
                          {(canModerate || t.author_id === currentUserId) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteDiscussion(t.id)}
                              className="text-uf-danger hover:underline"
                            >
                              حذف
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="mt-2 whitespace-pre-wrap leading-6 text-uf-ink">{t.body}</p>

                      {t.replies.length > 0 && (
                        <ul className="mt-3 space-y-2 border-s-2 border-uf-border ps-3">
                          {t.replies.map((r) => (
                            <li key={r.id} className="rounded-lg bg-uf-surface p-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-extrabold text-uf-ink">
                                    {r.author_name}
                                  </span>
                                  {r.author_role === "teacher" && (
                                    <span className="rounded-full bg-uf-brand-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-brand-ink">
                                      المدرس
                                    </span>
                                  )}
                                  <span className="text-[10px] text-uf-ink-3">
                                    {formatCairoDateTime(r.created_at)}
                                  </span>
                                </div>
                                {(canModerate || r.author_id === currentUserId) && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteDiscussion(r.id)}
                                    className="text-[10px] font-bold text-uf-danger hover:underline"
                                  >
                                    حذف
                                  </button>
                                )}
                              </div>
                              <p className="mt-1 whitespace-pre-wrap leading-6 text-uf-ink-2">
                                {r.body}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}

                      {replyingTo === t.id && (
                        <div className="mt-3 flex gap-2">
                          <input
                            type="text"
                            value={replyBody}
                            onChange={(e) => setReplyBody(e.target.value)}
                            placeholder="اكتب ردك..."
                            maxLength={2500}
                            className="flex-1 rounded-xl border border-uf-border bg-uf-surface px-3 py-1.5 text-xs text-uf-ink"
                          />
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handlePostReply(t.id)}
                            className="rounded-full bg-uf-brand px-4 py-1.5 text-xs font-extrabold text-white"
                          >
                            إرسال
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
